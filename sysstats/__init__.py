"""PC load for the line in the corner of the page: processor, memory and the video card's memory.

Only numbers, nothing is stored. psutil comes with ComfyUI; ComfyUI's own model_management knows the video memory.
"""
from aiohttp import web

try:
    import psutil
except ImportError:  # the line then simply stays empty
    psutil = None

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


def read():
    if psutil is None:
        return {}
    memory = psutil.virtual_memory()
    return {
        "cpu": psutil.cpu_percent(interval=None),
        "ram": {"used": memory.total - memory.available, "total": memory.total},
        "gpu": gpu(),
    }


def setup(routes):
    @routes.get("/recomfy/api/stats")
    async def stats(request):
        return web.json_response(read(), headers=NO_CACHE)
