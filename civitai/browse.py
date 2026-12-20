"""Models tab, Civitai browser: searches Civitai's models for the page. Nothing is saved here (see download.py)."""
import re
from urllib.parse import urlencode

import aiohttp
import asyncio
from aiohttp import web

from . import NO_CACHE, ask, shape_image

# What the page may ask for; anything else is dropped before Civitai is asked.
TYPES = {"Checkpoint", "LORA", "LoCon", "DoRA", "TextualInversion", "VAE", "Controlnet", "Upscaler"}
SORTS = {"Most Downloaded", "Highest Rated", "Newest", "Most Liked", "Most Discussed"}
PERIODS = {"AllTime", "Year", "Month", "Week", "Day"}


def shape_version(version):
    file = next((f for f in version.get("files", []) if f.get("primary")), (version.get("files") or [{}])[0])
    return {
        "id": version.get("id"), "name": version.get("name"), "baseModel": version.get("baseModel"),
        "sizeKB": file.get("sizeKB"), "file": file.get("name"), "format": (file.get("metadata") or {}).get("format"),
        "images": [shape_image(i) for i in version.get("images", []) if i.get("url")][:6],
    }


def shape_model(model):
    stats = model.get("stats") or {}
    return {
        "id": model.get("id"), "name": model.get("name"), "type": model.get("type"), "nsfw": bool(model.get("nsfw")),
        "author": (model.get("creator") or {}).get("username"), "tags": (model.get("tags") or [])[:12],
        "description": model.get("description") or "", "downloads": stats.get("downloadCount"), "likes": stats.get("thumbsUpCount"),
        "versions": [shape_version(v) for v in model.get("modelVersions", [])],
    }


def search_path(query):
    """The Civitai address for the page's filters. Only known values go through."""
    params = [("limit", "24"), ("nsfw", "true" if query.get("nsfw") == "1" else "false")]
    if query.get("query", "").strip():
        params.append(("query", query["query"].strip()[:100]))
    types = [x for x in query.get("types", "").split(",") if x in TYPES]
    params += [("types", x) for x in types]
    if query.get("sort") in SORTS:
        params.append(("sort", query["sort"]))
    if query.get("period") in PERIODS:
        params.append(("period", query["period"]))
    params += [("baseModels", x) for x in query.get("base", "").split(",") if x and len(x) < 40]
    if query.get("cursor"):
        params.append(("cursor", query["cursor"][:200]))
    return "models?" + urlencode(params)


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/civitai/search")
    async def search(request):
        """{"items": [...], "next": cursor or null}, or {"error": "key" | "network"}."""
        require_own_page(request)
        try:
            async with aiohttp.ClientSession() as session:
                answer = await ask(session, search_path(request.query))
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            return web.json_response({"error": "network"}, headers=NO_CACHE)
        if answer == "key":
            return web.json_response({"error": "key"}, headers=NO_CACHE)
        answer = answer or {}
        return web.json_response({
            "items": [shape_model(m) for m in answer.get("items", [])],
            "next": (answer.get("metadata") or {}).get("nextCursor"),
        }, headers=NO_CACHE)

    @routes.get("/recomfy/api/civitai/model-by-hash")
    async def model_by_hash(request):
        """The Civitai model that a file belongs to, found by the short hash a picture carries (as `search` shapes it, with
        that file's version first): {"found": true, "model": {...}}, {"found": false}, or {"error": "key" | "network"}."""
        require_own_page(request)
        digest = request.query.get("hash", "").strip().lower()
        if not re.fullmatch(r"[0-9a-f]{8,64}", digest):
            raise web.HTTPBadRequest()
        try:
            async with aiohttp.ClientSession() as session:
                version = await ask(session, f"model-versions/by-hash/{digest[:10] if len(digest) < 64 else digest}")
                model = await ask(session, f"models/{version['modelId']}") if isinstance(version, dict) else None
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            return web.json_response({"error": "network"}, headers=NO_CACHE)
        if version == "key" or model == "key":
            return web.json_response({"error": "key"}, headers=NO_CACHE)
        if not isinstance(model, dict):
            return web.json_response({"found": False}, headers=NO_CACHE)
        shaped = shape_model(model)
        shaped["versions"].sort(key=lambda v: v["id"] != version["id"])  # the picture's own version is the one shown
        return web.json_response({"found": True, "model": shaped}, headers=NO_CACHE)
