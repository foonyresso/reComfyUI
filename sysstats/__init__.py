"""PC load for the line in the corner of the page: processor, memory and the video card's memory.

The video card's load comes from nvidia-smi when it exists. Only numbers, nothing is stored. psutil comes with ComfyUI; ComfyUI's own model_management knows the video memory.
"""
import asyncio
import shutil
import subprocess

from aiohttp import web

try:
    import psutil
except ImportError:  # the line then simply stays empty
    psutil = None

SMI = shutil.which("nvidia-smi")  # NVIDIA only; without it the load is simply not shown
NO_CACHE = {"Cache-Control": "no-store"}


def gpu():
    try:
        import comfy.model_management as mm
        device = mm.get_torch_device()
        if getattr(device, "type", "cpu") == "cpu":
            return None
        total = mm.get_total_memory(device)
        return {"used": total - mm.get_free_memory(device), "total": total}
    except Exception:
        return None


def gpu_load():
    """{"load": percent, "temp": degrees C} from one nvidia-smi call, or None. Either value may be missing."""
    if not SMI:
        return None
    try:
        out = subprocess.run([SMI, "--query-gpu=utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits", "-i", "0"],
                             capture_output=True, text=True, timeout=3).stdout
        found = {}
        for key, value in zip(("load", "temp"), out.strip().splitlines()[0].split(",")):
            try:
                found[key] = float(value)
            except ValueError:
                pass  # "[N/A]"
        return found or None
    except (OSError, IndexError, subprocess.SubprocessError):
        return None


def read():
    if psutil is None:
        return {}
    memory = psutil.virtual_memory()
    return {
        "cpu": psutil.cpu_percent(interval=None),
        "ram": {"used": memory.total - memory.available, "total": memory.total},
        "gpu": gpu(),
        "gpu_load": gpu_load(),
    }


def setup(routes):
    @routes.get("/recomfy/api/stats")
    async def stats(request):
        # nvidia-smi takes a moment, so it runs beside the server's loop
        return web.json_response(await asyncio.to_thread(read), headers=NO_CACHE)
