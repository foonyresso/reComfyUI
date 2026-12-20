"""Shows a picture of ComfyUI's folders in the file manager of the computer, with the file selected.

Only the name that ComfyUI itself gives to /view (type, subfolder, filename) is taken, and the file must lie inside
that folder, so the page cannot point this at any other place.
"""
import os
import subprocess
import sys

from aiohttp import web

import folder_paths


def file_of(data):
    root = folder_paths.get_directory_by_type(str(data.get("type", "output")))
    if not root:
        return None
    root = os.path.realpath(root)
    path = os.path.realpath(os.path.join(root, str(data.get("subfolder", "")), str(data["filename"])))
    return path if path.startswith(root + os.sep) and os.path.isfile(path) else None


def show(path):
    if sys.platform == "win32":
        subprocess.Popen(["explorer", "/select,", path])
    elif sys.platform == "darwin":
        subprocess.Popen(["open", "-R", path])
    else:  # no common way to select a file: the folder is opened
        subprocess.Popen(["xdg-open", os.path.dirname(path)])


def setup(routes, require_own_page):
    @routes.post("/recomfy/api/reveal")
    async def reveal(request):
        require_own_page(request)
        path = file_of(await request.json())
        if not path:
            raise web.HTTPNotFound()
        show(path)
        return web.json_response({"ok": True})
