"""reComfyUI: a simple page on top of ComfyUI, http://127.0.0.1:<port>/recomfy/

Python only serves the files from web/ straight from disk. Everything else
(look, behaviour, building the workflow) lives in web/, so edits there
show up without restarting ComfyUI.
"""
import asyncio
import json
import os
import subprocess
import sys

from aiohttp import web

import folder_paths
from comfy.cli_args import args
from server import PromptServer

from . import civitai, downloads, guest, ideas, metadata, reveal, saving, sysstats, tagger, updates

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.realpath(os.path.join(HERE, "web"))
TAGS = os.path.join(HERE, "tags")
NO_CACHE = {"Cache-Control": "no-store"}
PREFERENCES = os.path.join(folder_paths.get_user_directory(), "reComfyUI.json")
# Text files with one option per line, used as __name__ in prompts. In the user folder, so updates keep them.
WILDCARDS = os.path.join(folder_paths.get_user_directory(), "reComfyUI", "wildcards")
# What the page remembers (settings, prompt, last image), see web/js/state.js.
STATE = os.path.join(folder_paths.get_user_directory(), "reComfyUI-state.json")
# Opens the window; the window itself waits until ComfyUI answers.
LAUNCH = [sys.executable, os.path.join(HERE, "desktop", "launch.py"), f"--comfy-url=http://127.0.0.1:{args.port}"]

routes = PromptServer.instance.routes


async def _quiet_reset_noise(app):
    """On Windows asyncio logs a harmless ConnectionResetError each time a browser drops a connection. Hide only that one."""
    if sys.platform != "win32":
        return
    loop = asyncio.get_running_loop()
    previous = loop.get_exception_handler()

    def handler(loop, context):
        error = context.get("exception")
        if isinstance(error, ConnectionResetError) and "_call_connection_lost" in str(context.get("message", "")):
            return
        if previous:
            previous(loop, context)
        else:
            loop.default_exception_handler(context)

    loop.set_exception_handler(handler)


PromptServer.instance.app.on_startup.append(_quiet_reset_noise)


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


def require_own_page(request):
    # Other sites cannot send this header without permission, so they cannot call these.
    if not on_this_computer(request) or request.headers.get("X-reComfyUI") != "1":
        raise web.HTTPForbidden()


def autostart():
    try:
        with open(PREFERENCES, encoding="utf-8") as f:
            return json.load(f)["autostart"]
    except (OSError, ValueError, KeyError):
        return True


@routes.get("/recomfy/api/autostart")
async def autostart_read(request):
    if not on_this_computer(request):
        raise web.HTTPForbidden()
    return web.json_response({"enabled": autostart()}, headers=NO_CACHE)


@routes.post("/recomfy/api/autostart")
async def autostart_write(request):
    require_own_page(request)
    enabled = bool((await request.json())["enabled"])
    os.makedirs(os.path.dirname(PREFERENCES), exist_ok=True)
    with open(PREFERENCES, "w", encoding="utf-8") as f:
        json.dump({"autostart": enabled}, f)
    return web.json_response({"enabled": enabled})


@routes.get("/recomfy/api/wildcards")
async def wildcards(request):
    """Every .txt file in the wildcards folder: {"style/colors": ["red", "blue"], ...}. Lines starting with # are notes."""
    os.makedirs(WILDCARDS, exist_ok=True)
    found = {}
    for folder, _, names in os.walk(WILDCARDS):
        for name in names:
            if not name.lower().endswith(".txt"):
                continue
            path = os.path.join(folder, name)
            key = os.path.relpath(path, WILDCARDS)[:-4].replace(os.sep, "/")
            try:
                with open(path, encoding="utf-8-sig") as f:
                    lines = [line.strip() for line in f]
            except (OSError, UnicodeDecodeError):
                continue
            found[key] = [line for line in lines if line and not line.startswith("#")]
    return web.json_response(found, headers=NO_CACHE)


@routes.get("/recomfy/api/state")
async def state_read(request):
    require_own_page(request)
    try:
        with open(STATE, encoding="utf-8") as f:
            state = json.load(f)
    except (OSError, ValueError):
        state = {"saved": 0, "values": {}}
    return web.json_response(state, headers=NO_CACHE)


@routes.post("/recomfy/api/state")
async def state_write(request):
    require_own_page(request)
    state = await request.json()
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    # Written aside first, so that switching the computer off cannot leave half a file.
    with open(STATE + ".tmp", "w", encoding="utf-8") as f:
        json.dump(state, f)
        f.flush()
        os.fsync(f.fileno())
    os.replace(STATE + ".tmp", STATE)
    return web.json_response({"ok": True})


@routes.get("/recomfy/api/desktop")
async def desktop_available(request):
    return web.json_response({"available": on_this_computer(request)}, headers=NO_CACHE)


@routes.post("/recomfy/api/desktop")
async def desktop_open(request):
    """Opens reComfyUI in its own window (the first time it downloads Electron)."""
    require_own_page(request)
    process = await asyncio.create_subprocess_exec(*LAUNCH)
    return web.json_response({"ok": await process.wait() == 0})


def tag_files():
    try:
        return sorted(n for n in os.listdir(TAGS) if n.lower().endswith(".csv") and os.path.isfile(os.path.join(TAGS, n)))
    except OSError:
        return []


@routes.get("/recomfy/api/tags")
async def tags_list(request):
    """Tag files (a1111-sd-webui-tagcomplete CSV format) from the tags folder next to this file."""
    return web.json_response(tag_files(), headers=NO_CACHE)


@routes.get("/recomfy/api/tags/{name}")
async def tags_file(request):
    name = request.match_info["name"]
    if name not in tag_files():  # only names from the list, never a path
        raise web.HTTPNotFound()
    return web.FileResponse(os.path.join(TAGS, name), headers=NO_CACHE)


civitai.setup(routes, require_own_page)
downloads.setup(routes, require_own_page)
ideas.setup(routes, require_own_page, civitai.key, on_this_computer)
metadata.setup(routes, require_own_page)
reveal.setup(routes, require_own_page)
saving.setup(routes, require_own_page)
sysstats.setup(routes, require_own_page)
tagger.setup(routes, require_own_page)
updates.setup(routes, require_own_page)


def page_file(name):
    """The path of a file of the page, or None when there is none or the name leads out of web/."""
    path = os.path.realpath(os.path.join(WEB, name or "index.html"))
    return path if path.startswith(WEB + os.sep) and os.path.isfile(path) else None


guest.setup(routes, require_own_page, page_file)


@routes.get("/recomfy/{path:.*}")
async def static(request):
    path = page_file(request.match_info["path"])
    if not path:
        raise web.HTTPNotFound()
    return web.FileResponse(path, headers=NO_CACHE)


print(f"[reComfyUI] http://127.0.0.1:{args.port}/recomfy/")

# A Linux server without a screen cannot show a window.
screen = sys.platform != "linux" or os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")
if screen and autostart() and not args.disable_auto_launch:
    subprocess.Popen(LAUNCH)

# ComfyUI loads the scripts in this folder into its own interface.
WEB_DIRECTORY = "./comfy"
from .nodes.save import ReComfySave
from .nodes.adetailer import ReComfyDetailer

NODE_CLASS_MAPPINGS = {"ReComfySave": ReComfySave, "ReComfyDetailer": ReComfyDetailer}
__all__ = ["NODE_CLASS_MAPPINGS", "WEB_DIRECTORY"]
