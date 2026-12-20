"""reComfyUI: a simple page on top of ComfyUI, http://127.0.0.1:<port>/recomfy/

Python only serves the files from web/ straight from disk. Everything else
(look, behaviour, building the workflow) lives in web/, so edits there
show up without restarting ComfyUI.
"""
import asyncio
import os
import sys

from aiohttp import web

from comfy.cli_args import args
from server import PromptServer

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.realpath(os.path.join(HERE, "web"))
NO_CACHE = {"Cache-Control": "no-store"}

routes = PromptServer.instance.routes


@routes.get("/recomfy")
async def redirect(request):
    raise web.HTTPFound(request.path + "/")


@routes.get("/recomfy/api/files")
async def files(request):
    """Modification times of the page's files; the page polls this to refresh itself."""
    found = {}
    for folder, _, names in os.walk(WEB):
        for name in names:
            path = os.path.join(folder, name)
            try:
                found[os.path.relpath(path, WEB).replace(os.sep, "/")] = os.stat(path).st_mtime_ns // 1_000_000
            except OSError:
                pass  # the editor is replacing the file right now
    return web.json_response(found, headers=NO_CACHE)


def on_this_computer(request):
    return request.remote in ("127.0.0.1", "::1")


@routes.get("/recomfy/api/desktop")
async def desktop_available(request):
    return web.json_response({"available": on_this_computer(request)}, headers=NO_CACHE)


@routes.post("/recomfy/api/desktop")
async def desktop_open(request):
    """Opens reComfyUI in its own window (the first time it downloads Electron)."""
    # Other sites cannot send this header without permission, so they cannot open the window.
    if not on_this_computer(request) or request.headers.get("X-reComfyUI") != "1":
        raise web.HTTPForbidden()
    process = await asyncio.create_subprocess_exec(
        sys.executable, os.path.join(HERE, "desktop", "launch.py"), f"--comfy-url=http://127.0.0.1:{args.port}")
    return web.json_response({"ok": await process.wait() == 0})


@routes.get("/recomfy/{path:.*}")
async def static(request):
    path = os.path.realpath(os.path.join(WEB, request.match_info["path"] or "index.html"))
    if not path.startswith(WEB + os.sep) or not os.path.isfile(path):
        raise web.HTTPNotFound()
    return web.FileResponse(path, headers=NO_CACHE)


print(f"[reComfyUI] http://127.0.0.1:{args.port}/recomfy/")

NODE_CLASS_MAPPINGS = {}
__all__ = ["NODE_CLASS_MAPPINGS"]
