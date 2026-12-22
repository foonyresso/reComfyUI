"""The port the friend's program connects to. It is a small server beside ComfyUI's: encrypted, every request needs the
key from the archive (but for the bare address, which only says that the connection works), and only the addresses
listed in open() exist. What is not there (ComfyUI's other addresses, other extensions, deleting, the user's settings
and key, updates) answers 404.

It runs in a thread of its own, so it still answers, and can restart ComfyUI, when ComfyUI's own server is stuck.
"""
import asyncio
import hashlib
import hmac
import json
import re
import ssl
import threading

import aiohttp
from aiohttp import web

from comfy.cli_args import args

from ..saving import places
from . import certificate, config, rules, uploads
from .jobs import MOST_WAITING, Belongings, Hearing
from .restart import restart

OWN = {"X-reComfyUI": "1"}
# Addresses of the extension that go through as they are, with the only parameters each may have.
READ = {"files": (), "wildcards": (), "tags": (), "models": (), "models/preview": ("kind", "name", "width"),
        "models/covers": (), "civitai/hash": ("kind", "name"), "civitai/info": ("kind", "name", "local"),
        "civitai/gallery": ("version",), "stats": ()}


# What a browser sees at the bare address: the user checks the router with a phone, and an empty answer looks broken.
WORKS = """<!DOCTYPE html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>OK</title><body style="font:20px system-ui;text-align:center;padding:20vh 1em"><h1>Зв'язок працює</h1>
<p>Connection works</p></body></html>"""


def comfy_address():
    host = args.listen.split(",")[0]
    host = "127.0.0.1" if host in ("0.0.0.0", "::", "") else f"[{host}]" if ":" in host else host
    return f"{'https' if args.tls_keyfile and args.tls_certfile else 'http'}://{host}:{args.port}"


def error(message, status=400):
    """In the shape of ComfyUI's own answers, which the page shows."""
    return web.json_response({"error": {"message": message}, "node_errors": {}}, status=status)


@web.middleware
async def only_with_key(request, handler):
    if request.method == "GET" and request.path == "/":
        return web.Response(text=WORKS, content_type="text/html", headers={"Cache-Control": "no-store"})
    given = request.headers.get("Authorization", "").encode("utf-8", "surrogateescape")
    right = f"Bearer {config.read()['key']}".encode()
    # Compared as digests: neither the length nor the time of the comparison says anything about the key.
    if not hmac.compare_digest(hashlib.sha256(given).digest(), hashlib.sha256(right).digest()):
        return web.Response(status=401)
    try:
        response = await handler(request)
    except (aiohttp.ClientError, asyncio.TimeoutError):
        return error("ComfyUI does not answer", 502)
    if not response.prepared:
        response.headers.setdefault("Cache-Control", "no-store")
        response.headers["X-Content-Type-Options"] = "nosniff"
    return response


async def body_of(request):
    try:
        body = await request.json()
    except ValueError:
        body = None
    if not isinstance(body, dict):
        raise web.HTTPBadRequest()
    return body


class Door:
    def __init__(self, page_file):
        self.page_file = page_file
        self.belongings = Belongings()
        self.loop = self.runner = self.session = None
        self.error = ""  # "port": taken, "cryptography": the package is missing, else the text of the error

    @property
    def is_open(self):
        return self.runner is not None

    async def open(self):
        if not self.loop:
            self.loop = asyncio.new_event_loop()
            threading.Thread(target=self.loop.run_forever, name="reComfyUI door", daemon=True).start()
        await asyncio.wrap_future(asyncio.run_coroutine_threadsafe(self._open(), self.loop))

    async def close(self):
        if self.loop:
            await asyncio.wrap_future(asyncio.run_coroutine_threadsafe(self._close(), self.loop))

    async def _open(self):
        self.error = ""
        app = web.Application(middlewares=[only_with_key], client_max_size=uploads.MOST)
        api = "/recomfy/api/"
        app.add_routes([
            *(web.get(api + name, self.read) for name in READ),
            web.get(api + "tags/{name}", self.tag_file),
            web.get(api + "downloads", self.downloads), web.post(api + "downloads", self.download),
            web.post(api + "models/covers", self.covers),
            web.post(api + "tagger", self.tagger),
            web.post(api + "time", self.time),
            web.post(api + "trim", self.trim), web.post("/free", self.free),
            web.post(api + "restart", self.restart),
            web.get("/recomfy/{path:(?!api/).*}", self.page),
            web.get("/object_info/{node}", self.lists),
            web.post("/prompt", self.prompt), web.get("/queue", self.queue), web.post("/queue", self.unqueue),
            web.get("/history/{id}", self.history), web.post("/interrupt", self.interrupt),
            web.get("/view", self.view), web.post("/upload/image", self.upload), web.get("/ws", self.listen),
        ])
        runner = web.AppRunner(app, access_log=None, shutdown_timeout=2)
        try:
            config.write()  # makes the key on the first run
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.minimum_version = ssl.TLSVersion.TLSv1_2
            context.load_cert_chain(*certificate.ensure())
            await runner.setup()
            port = config.read()["port"]
            await web.TCPSite(runner, "0.0.0.0", port, ssl_context=context).start()
        except Exception as problem:
            await runner.cleanup()
            self.error = "cryptography" if isinstance(problem, ImportError) else "port" if isinstance(problem, OSError) else str(problem)
            print(f"[reComfyUI] The friend's port did not open: {problem}")
            return
        # ssl=False: ComfyUI's own certificate, if it has one, is not made for this address of the same computer
        self.session = aiohttp.ClientSession(comfy_address(), connector=aiohttp.TCPConnector(ssl=False),
                                             timeout=aiohttp.ClientTimeout(total=600, sock_connect=10))
        self.runner = runner
        print(f"[reComfyUI] Open for the friend's program on port {port}")

    async def _close(self):
        if self.runner:
            await self.session.close()  # first: it ends the websockets that hold the server
            await self.runner.cleanup()
        self.runner = self.session = None
        self.error = ""

    async def ask(self, method, path, **options):
        """A request to ComfyUI on this computer: (status, JSON)."""
        async with self.session.request(method, path, headers=OWN, **options) as response:
            return response.status, await response.json(content_type=None) if response.content_type == "application/json" else None

    async def through(self, method, path, **options):
        """The answer of ComfyUI as it is."""
        async with self.session.request(method, path, headers=OWN, **options) as response:
            data = await response.read()
            return web.Response(status=response.status, body=data, content_type=response.content_type, charset=response.charset)

    # The page

    async def page(self, request):
        path = self.page_file(request.match_info["path"])
        if not path:
            raise web.HTTPNotFound()
        if not path.endswith("index.html"):
            return web.FileResponse(path)
        with open(path, encoding="utf-8") as f:  # web/css/guest.css leaves out what the friend does not have
            return web.Response(text=f.read().replace("<html", "<html data-guest", 1), content_type="text/html")

    async def read(self, request):
        name = request.path.removeprefix("/recomfy/api/")
        return await self.through("GET", request.path, params={k: request.query[k] for k in READ[name] if k in request.query})

    async def tag_file(self, request):
        name = request.match_info["name"]
        if not re.fullmatch(r"[\w.() -]{1,200}", name) or ".." in name:
            raise web.HTTPNotFound()
        return await self.through("GET", f"/recomfy/api/tags/{name}")

    async def lists(self, request):
        node = request.match_info["node"]
        if node not in rules.LISTS:
            raise web.HTTPNotFound()
        return await self.through("GET", f"/object_info/{node}")

    # Files that are missing, covers, memory, restart

    async def downloads(self, request):
        status, found = await self.ask("GET", "/recomfy/api/downloads")
        if status != 200:
            raise web.HTTPForbidden()
        # Without the paths of this computer and without the log: the friend only needs to know what is missing.
        return web.json_response({"catalog": found["catalog"], "files": [{"key": f["key"]} for f in found["files"]], "log": []})

    async def download(self, request):
        id = (await body_of(request)).get("id")
        if not isinstance(id, str) or id.startswith("tagger-"):  # the tagger's models are over a gigabyte: the user's choice
            raise web.HTTPForbidden()
        return await self.through("POST", "/recomfy/api/downloads", json={"id": id})  # only names from downloads/catalog.json

    async def covers(self, request):
        return await self.through("POST", "/recomfy/api/models/covers", json={"mode": (await body_of(request)).get("mode")})

    async def tagger(self, request):
        return await self.through("POST", "/recomfy/api/tagger", params={"model": request.query.get("model", "")}, data=await request.read())

    async def idle(self):
        _, found = await self.ask("GET", "/queue")
        return not found["queue_running"] and not found["queue_pending"]

    async def free(self, request):
        body = await body_of(request)
        if not await self.idle():
            return error("The queue is not empty", 409)
        return await self.through("POST", "/free", json={k: body.get(k) is True for k in ("unload_models", "free_memory")})

    async def trim(self, request):
        if not await self.idle():
            return error("The queue is not empty", 409)
        return await self.through("POST", "/recomfy/api/trim")

    async def restart(self, request):
        self.loop.call_later(0.5, restart)  # after the answer has left
        return web.json_response({"ok": True})

    # Generation

    async def prompt(self, request):
        body = await body_of(request)
        client = str(body.get("client_id", ""))
        if not re.fullmatch(r"[0-9a-f]{32}", client):
            raise web.HTTPBadRequest()
        try:
            graph, keep = rules.check(body.get("prompt"))
        except rules.Refused as refused:
            return error(f"Not allowed here: {refused}")
        _, found = await self.ask("GET", "/queue")
        if len(self.belongings.queue(found)["queue_pending"]) >= MOST_WAITING:
            return error("Too many pictures are waiting", 429)
        extra = body.get("extra_data")
        typed = extra.get("extra_pnginfo", {}) if isinstance(extra, dict) else {}
        typed = typed.get("recomfy") if isinstance(typed, dict) else None  # the prompt as typed, written into the picture
        status, answer = await self.ask("POST", "/prompt", json={
            "client_id": f"guest-{client}", "prompt": graph,
            "extra_data": {"extra_pnginfo": {"recomfy": typed}} if len(json.dumps(typed)) < 100_000 else {}})
        if status != 200:
            errors = {node: {"errors": [{k: str(e.get(k, "")) for k in ("message", "details")} for e in problem.get("errors", [])]}
                      for node, problem in ((answer or {}).get("node_errors") or {}).items()}
            return web.json_response({"error": {"message": (answer or {}).get("error", {}).get("message", "")}, "node_errors": errors}, status=400)
        self.belongings.add_job(answer["prompt_id"], keep)
        return web.json_response({"prompt_id": answer["prompt_id"]})

    async def queue(self, request):
        return web.json_response(self.belongings.queue((await self.ask("GET", "/queue"))[1]))

    async def unqueue(self, request):
        ids = (await body_of(request)).get("delete")
        ids = [id for id in ids if isinstance(id, str) and id in self.belongings.jobs] if isinstance(ids, list) else []
        if ids:
            await self.ask("POST", "/queue", json={"delete": ids})
        return web.json_response({"ok": True})

    async def interrupt(self, request):
        # Always with the id: without one ComfyUI would stop whatever is running.
        id = self.job_of((await body_of(request)).get("prompt_id"))
        await self.ask("POST", "/interrupt", json={"prompt_id": id})
        return web.json_response({"ok": True})

    def job_of(self, id):
        if not isinstance(id, str) or id not in self.belongings.jobs:
            raise web.HTTPNotFound()
        return id

    async def history(self, request):
        id = request.match_info["id"]
        if id not in self.belongings.jobs:
            return web.json_response({})  # as ComfyUI answers for a job it does not know
        _, found = await self.ask("GET", f"/history/{id}")
        return web.json_response({id: self.belongings.history(id, found[id])} if id in found else {})

    async def time(self, request):
        return await self.through("POST", "/recomfy/api/time", json={"id": self.job_of((await body_of(request)).get("id"))})

    async def view(self, request):
        place = request.query.get("subfolder", ""), request.query.get("filename", "")
        path = place in self.belongings.pictures and places.locate({"type": "temp", "subfolder": place[0], "filename": place[1]})
        if not path:
            raise web.HTTPNotFound()
        return web.FileResponse(path)

    async def upload(self, request):
        if not request.content_type.startswith("multipart/"):
            raise web.HTTPBadRequest()
        answer = await uploads.receive(request, self.belongings)
        if not answer:
            raise web.HTTPBadRequest()
        return web.json_response(answer)

    async def listen(self, request):
        client = request.query.get("clientId", "")
        if not re.fullmatch(r"[0-9a-f]{32}", client):
            raise web.HTTPBadRequest()
        hearing = Hearing(self.belongings)
        async with self.session.ws_connect(f"/ws?clientId=guest-{client}", max_msg_size=0) as comfy:
            friend = web.WebSocketResponse(heartbeat=30, max_msg_size=1024)
            await friend.prepare(request)

            async def pass_on():
                async for message in comfy:
                    if message.type == aiohttp.WSMsgType.BINARY and hearing.binary(message.data):
                        await friend.send_bytes(message.data)
                    elif message.type == aiohttp.WSMsgType.TEXT and (heard := hearing.text(json.loads(message.data))):
                        await friend.send_json(heard)
                await friend.close()

            passing = asyncio.create_task(pass_on())
            try:
                async for _ in friend:  # the page has nothing to say; this ends when it leaves
                    pass
            finally:
                passing.cancel()
                await asyncio.gather(passing, return_exceptions=True)
        return friend
