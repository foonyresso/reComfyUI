"""The Tagger tab: a picture in, danbooru tags with their confidence out."""
import asyncio
import logging

from aiohttp import web

from . import engine

KEEP = 300  # seconds an unused model stays in memory (the big one takes over a gigabyte)

one_at_a_time = asyncio.Lock()
loaded = {}  # the id of the last used model -> engine.Tagger
forget = None


def tag(model, data):
    if model not in loaded:
        loaded.clear()
        loaded[model] = engine.Tagger(model)
    return loaded[model](data)


def setup(routes, require_own_page):
    @routes.post("/recomfy/api/tagger")
    async def tagger_run(request):
        global forget
        require_own_page(request)
        model = request.query.get("model")
        if model not in engine.MODELS:
            raise web.HTTPNotFound()
        data = await request.read()
        async with one_at_a_time:
            if forget:
                forget.cancel()
            try:
                tags = await asyncio.to_thread(tag, model, data)
            except engine.NoModel:
                return web.json_response({"error": "model"}, status=409)
            except engine.NoRuntime:
                return web.json_response({"error": "runtime"}, status=501)
            except engine.NoPicture:
                return web.json_response({"error": "picture"}, status=400)
            except Exception:
                logging.exception("[reComfyUI] the tagger failed")
                return web.json_response({"error": "failed"}, status=500)
            finally:
                forget = asyncio.get_running_loop().call_later(KEEP, loaded.clear)
        return web.json_response({"tags": tags})
