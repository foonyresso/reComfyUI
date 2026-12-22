"""Lets a friend generate on this computer over the internet with a small program of their own (guest/client).

Off until the user switches it on in the settings. ComfyUI itself is never opened to the network: door.py listens on
a port of its own and lets through only what the friend's interface needs.
"""
import asyncio
import os
import re
import socket

from aiohttp import web

from server import PromptServer

from . import archive, config
from .door import Door

NO_CACHE = {"Cache-Control": "no-store"}
ADDRESS = re.compile(r"[A-Za-z0-9.-]{1,253}:[0-9]{1,5}")


def local_address():
    """The address of this computer in the home network, for the rule on the router. Nothing is sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
        except OSError:
            return ""


def setup(routes, require_own_page, page_file):
    door = Door(page_file)
    changing = asyncio.Lock()

    async def follow():
        """Opens or closes the port as the settings say."""
        await door.close()
        if config.read()["enabled"]:
            await door.open()

    async def at_start(app):
        async with changing:
            await follow()

    PromptServer.instance.app.on_startup.append(at_start)

    def answer():
        saved = config.read()
        return web.json_response({"enabled": saved["enabled"], "port": saved["port"], "address": saved["address"],
                                  "open": door.is_open, "error": door.error, "local": local_address()}, headers=NO_CACHE)

    @routes.get("/recomfy/api/guest")
    async def read(request):
        require_own_page(request)
        return answer()

    @routes.post("/recomfy/api/guest")
    async def write(request):
        require_own_page(request)
        body = await request.json()
        change = {}
        if "enabled" in body:
            change["enabled"] = body["enabled"] is True
        if "port" in body:
            if type(body["port"]) is not int or not 1024 <= body["port"] <= 65535:
                raise web.HTTPBadRequest()
            change["port"] = body["port"]
        if "address" in body:
            address = str(body["address"]).strip()
            if address and not (ADDRESS.fullmatch(address) and 0 < int(address.rsplit(":", 1)[1]) < 65536):
                raise web.HTTPBadRequest()
            change["address"] = address
        async with changing:
            config.write(**change)
            if "enabled" in change or "port" in change:
                await follow()
        return answer()

    @routes.post("/recomfy/api/guest/key")
    async def new_key(request):
        """Archives made before this stop working."""
        require_own_page(request)
        config.write(key=config.new_key())
        return answer()

    @routes.post("/recomfy/api/guest/archive")
    async def make_archive(request):
        require_own_page(request)
        if not config.read()["address"]:
            raise web.HTTPBadRequest()
        try:
            path = await asyncio.get_running_loop().run_in_executor(None, archive.make)
        except Exception as error:
            return web.json_response({"error": str(error)}, status=500)
        try:
            response = web.StreamResponse(headers={**NO_CACHE, "Content-Type": "application/zip"})
            response.content_length = os.path.getsize(path)
            await response.prepare(request)
            with open(path, "rb") as f:
                while chunk := f.read(1 << 20):
                    await response.write(chunk)
            await response.write_eof()
            return response
        finally:
            os.remove(path)  # the key is inside
