"""PC load for the line in the corner of the page: processor, memory and the video card's memory.

The video card's load comes from nvidia-smi when it exists. Only numbers, nothing is stored. psutil comes with ComfyUI; ComfyUI's own model_management knows the video memory.
"""
import asyncio
import ctypes
import gc
import sys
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


def trim_memory():
    """Collects Python garbage and hands freed memory back to the system (Windows working set, glibc heap)."""
    gc.collect()
    try:
        if sys.platform == "win32":
            ctypes.windll.psapi.EmptyWorkingSet(ctypes.windll.kernel32.GetCurrentProcess())
        elif sys.platform.startswith("linux"):
            ctypes.CDLL("libc.so.6").malloc_trim(0)
    except (OSError, AttributeError):
        pass  # not available here, the garbage collection above was still done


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


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/stats")
    async def stats(request):
        # nvidia-smi takes a moment, so it runs beside the server's loop
        return web.json_response(await asyncio.to_thread(read), headers=NO_CACHE)

    @routes.post("/recomfy/api/trim")
    async def trim(request):
        """Second half of "Free RAM": the page has already sent ComfyUI's /free; ComfyUI clears its caches when the queue
        is idle, so wait a moment, then collect garbage and trim this process."""
        require_own_page(request)
        await asyncio.sleep(1.5)
        await asyncio.to_thread(trim_memory)
        return web.json_response({"ok": True})
