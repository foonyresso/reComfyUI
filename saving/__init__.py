"""The Save and "Save as" buttons, the folder settings, and serving pictures kept outside ComfyUI's folders."""
import asyncio
import filecmp
import json
import os
import shutil
import sys
import time

from aiohttp import web

from . import places

DIALOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dialog.py")
open_window = asyncio.Lock()  # one system window at a time


async def ask(*arguments):
    """Shows a system window on this computer. Returns the chosen path, "" when cancelled."""
    if open_window.locked():
        raise web.HTTPConflict()
    async with open_window:
        process = await asyncio.create_subprocess_exec(sys.executable, DIALOG, *arguments, stdout=asyncio.subprocess.PIPE)
        output, _ = await process.communicate()
    if process.returncode:
        raise web.HTTPNotImplemented()  # no window toolkit or no screen: the page downloads instead
    return json.loads(output)


def copy_in(path, folder):
    """Copies a picture into the folder of its day. Returns False when the same file is already there."""
    base = os.path.realpath(folder)
    parent = os.path.dirname(path)
    if base in (parent, os.path.dirname(parent)):
        return False
    day = os.path.join(base, time.strftime("%Y-%m-%d", time.localtime(os.path.getmtime(path))))
    os.makedirs(day, exist_ok=True)
    stem, extension = os.path.splitext(os.path.basename(path))
    target, number = os.path.join(day, stem + extension), 1
    while os.path.exists(target):
        if filecmp.cmp(path, target, shallow=False):
            return False
        target, number = os.path.join(day, f"{stem}_{number}{extension}"), number + 1
    shutil.copyfile(path, target)
    return True


def folders():
    return {"folders": {kind: places.chosen(kind) for kind in places.KINDS},
            "usual": {kind: places.usual(kind) for kind in places.KINDS}}


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/save/view")
    async def view(request):
        """Like ComfyUI's /view, for pictures in the chosen or the usual folders, which may lie outside its own."""
        path = places.locate(request.query) if request.query.get("place") else None
        if not path or not path.lower().endswith(places.PICTURES):
            raise web.HTTPNotFound()
        return web.FileResponse(path)

    @routes.get("/recomfy/api/save/folder")
    async def folder_read(request):
        require_own_page(request)
        return web.json_response(folders(), headers={"Cache-Control": "no-store"})

    @routes.post("/recomfy/api/save/folder")
    async def folder_write(request):
        """{"kind", "choose": title} opens the system's window; {"kind", "folder": path} sets it, "" goes back to the
        usual one."""
        require_own_page(request)
        data = await request.json()
        kind = data.get("kind")
        if kind not in places.KINDS:
            raise web.HTTPBadRequest()
        if "choose" in data:
            start = places.folder_of(kind)
            os.makedirs(start, exist_ok=True)
            folder = await ask("folder", start, str(data["choose"]))
            if not folder:
                return web.json_response(folders())
        else:
            folder = str(data["folder"]).strip().strip('"')
        if folder:
            folder = os.path.normpath(os.path.expanduser(folder))
            if not os.path.isabs(folder):
                raise web.HTTPBadRequest()
            try:
                os.makedirs(folder, exist_ok=True)
            except OSError:
                raise web.HTTPBadRequest()
        places.choose(kind, folder)
        return web.json_response(folders())

    @routes.post("/recomfy/api/save/file")
    async def save_file(request):
        """Saves a picture ComfyUI already has: into the folder of its kind, or with "ask" (the window's title)
        wherever the user says, starting there."""
        require_own_page(request)
        data = await request.json()
        path = places.locate(data.get("file", {}))
        kind = data.get("kind")
        if not path or kind not in places.KINDS or not path.lower().endswith(places.PICTURES):
            raise web.HTTPNotFound()
        folder = places.folder_of(kind)
        try:
            os.makedirs(folder, exist_ok=True)
            if not data.get("ask"):
                saved = copy_in(path, folder)
                return web.json_response({"folder": folder, "already": not saved})
            target = await ask("file", folder, str(data["ask"]), os.path.basename(path))
            if not target:
                return web.json_response({"cancelled": True})
            target = os.path.normpath(target)
            extension = os.path.splitext(path)[1]
            if not target.lower().endswith(extension.lower()):
                target += extension  # the file is copied as it is, so its name keeps its type
            if not (os.path.exists(target) and os.path.samefile(path, target)):
                shutil.copyfile(path, target)
        except OSError as error:
            return web.json_response({"error": str(error)}, status=500)
        return web.json_response({"folder": os.path.dirname(target)})
