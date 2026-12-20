"""Covers of the models: finds the models that have no picture, and fetches the pictures from Civitai.

A cover is a picture next to the model with the same name (the type may be anything, it is read from the content).
Fetched covers are written there too, so they are found the next time without asking anybody.
Models without a cover are listed in `missing.json` (in `reComfyUI/civitai/`), with the reason of the last failure.
"""
import asyncio
import os
import re
import time

import aiohttp
from aiohttp import web

import folder_paths

from . import (HOME, KINDS, SIDECAR, ask, folder_of, image_type, key, listed_path, listing, preview_of, read_json,
               sha256_of, write_json)

MISSING = os.path.join(HOME, "missing.json")
# Text encoders are big files that Civitai rarely knows, so they are left out.
COVER_KINDS = [k for k in KINDS if k != "text_encoders"]
EXTENSIONS = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}
MAX_BYTES = 20 * 1024 * 1024
state = {"running": False, "mode": None, "done": 0, "total": 0, "saved": 0, "current": None}


def scan():
    """Updates and returns the log of models without a cover: {"kind/name": {"kind", "name", "reason"}}."""
    old = read_json(MISSING, {})
    found = {}
    for kind, names in listing().items():
        if kind not in COVER_KINDS:
            continue
        for name in names:
            path = folder_paths.get_full_path(folder_of(kind), name)
            if path and not preview_of(path):
                found[f"{kind}/{name}"] = {"kind": kind, "name": name, "reason": old.get(f"{kind}/{name}", {}).get("reason")}
    if found != old:
        try:
            write_json(MISSING, found)
        except OSError:
            pass  # the log is a convenience; the list in memory is right
    return found


def cover_address(version):
    first = next((i for i in version.get("images", []) if i.get("type", "image") == "image" and i.get("url")), None)
    return re.sub(r"width=\d+|original=true", "width=1024", first["url"]) if first else None


async def fetch_cover(session, kind, name, replace):
    """Returns "saved", "same" or the reason it failed: "key", "unknown", "network", "nopicture", "disk"."""
    path = listed_path(kind, name)
    if not path:
        return "unknown"
    local = read_json(os.path.splitext(path)[0] + SIDECAR, None)
    digest = str(((local or {}).get("Hashes") or {}).get("SHA256") or "").lower()
    if not re.fullmatch(r"[0-9a-f]{64}", digest):
        digest = await asyncio.get_running_loop().run_in_executor(None, sha256_of, kind, name)
    if not digest:
        return "unknown"
    try:
        version = await ask(session, f"model-versions/by-hash/{digest}")
        if version == "key":
            return "key"
        if version is None:
            return "unknown"
        address = cover_address(version)
        if not address:
            return "nopicture"
        # The picture comes from Civitai's image server: the user's key is not sent there.
        async with session.get(address, timeout=aiohttp.ClientTimeout(total=90)) as response:
            response.raise_for_status()
            # read() of a stream returns only what has arrived so far, so read to the end in chunks
            data = bytearray()
            async for chunk in response.content.iter_chunked(1 << 16):
                data += chunk
                if len(data) > MAX_BYTES:
                    return "nopicture"
            data = bytes(data)
            if response.content_length is not None and len(data) != response.content_length:
                return "network"
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
        return "network"
    kind_of = image_type(data)
    if len(data) > MAX_BYTES or kind_of not in EXTENSIONS:
        return "nopicture"
    if not opens_whole(data):
        return "network"
    existing = preview_of(path)
    if existing:
        if not replace:
            return "same"
        with open(existing, "rb") as f:
            if f.read() == data:
                return "same"
        target = existing
    else:
        target = os.path.splitext(path)[0] + EXTENSIONS[kind_of]
    try:
        with open(target + ".tmp", "wb") as f:
            f.write(data)
        os.replace(target + ".tmp", target)
    except OSError:
        return "disk"
    return "saved"


def opens_whole(data):
    """A cut-off picture must never be saved as a cover. Without Pillow only the size check above protects."""
    try:
        from PIL import Image
        import io
        with Image.open(io.BytesIO(data)) as picture:
            picture.load()
    except ImportError:
        return True
    except Exception:
        return False
    return True


async def work(mode):
    missing = scan()
    targets = list(missing.values()) if mode == "missing" else [
        {"kind": k, "name": n} for k, names in listing().items() if k in COVER_KINDS for n in names]
    state.update(running=True, mode=mode, done=0, total=len(targets), saved=0, current=None)
    try:
        async with aiohttp.ClientSession() as session:
            for target in targets:
                state["current"] = target["name"]
                result = await fetch_cover(session, target["kind"], target["name"], replace=mode == "all")
                state["done"] += 1
                state["saved"] += result == "saved"
                entry = f"{target['kind']}/{target['name']}"
                if entry in missing and result in ("saved", "same"):
                    del missing[entry]
                elif entry in missing:
                    missing[entry]["reason"] = result
                if result == "key":
                    break  # every next answer would be the same: the key is needed
                await asyncio.sleep(0.3)  # not too fast for Civitai
    finally:
        state.update(running=False, current=None)
        try:
            write_json(MISSING, missing)  # keeps the reasons of this run
        except OSError:
            pass
        scan()  # then drops what has a cover now


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/models/covers")
    async def covers_state(request):
        require_own_page(request)
        missing = scan()
        reasons = {}
        for entry in missing.values():
            if entry.get("reason"):
                reasons[entry["reason"]] = reasons.get(entry["reason"], 0) + 1
        return web.json_response({**state, "missing": len(missing), "reasons": reasons}, headers={"Cache-Control": "no-store"})

    @routes.post("/recomfy/api/models/covers")
    async def covers_start(request):
        require_own_page(request)
        mode = (await request.json()).get("mode")
        if mode not in ("missing", "all"):
            raise web.HTTPBadRequest()
        if not state["running"]:
            asyncio.create_task(work(mode))
            state.update(running=True, mode=mode, done=0, total=0, saved=0)
        return web.json_response({"ok": True})
