"""Shows a picture of ComfyUI's folders in the file manager of the computer, with the file selected.

Only a picture's address is taken (see saving/places.py), and the file must lie inside its folder, so the page
cannot point this at any other place.
"""
import os
import subprocess
import sys

from aiohttp import web

from ..saving.places import locate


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
        path = locate(await request.json())
        if not path:
            raise web.HTTPNotFound()
        show(path)
        return web.json_response({"ok": True})
