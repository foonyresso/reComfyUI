"""Files reComfyUI downloads on request: what can be got (catalog.json), what is on the disk, and the log.

Only the addresses written in catalog.json are ever fetched, each checked against its SHA-256.
"""
import asyncio
import datetime
import hashlib
import json
import os
import shutil
import uuid

import aiohttp
from aiohttp import web

import folder_paths

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TAGS = os.path.join(ROOT, "tags")
RUNTIME = os.path.join(ROOT, "desktop", "runtime")  # Electron, downloaded by desktop/launch.py
LOG = os.path.join(folder_paths.get_user_directory(), "reComfyUI", "downloads.json")

with open(os.path.join(HERE, "catalog.json"), encoding="utf-8") as f:
    CATALOG = {item["id"]: item for item in json.load(f)}



def target_of(item):
    """Where a catalog item goes: a folder of this extension ("folder"), or a ComfyUI model folder ("comfy")."""
    if item.get("comfy"):
        if item["comfy"] not in folder_paths.folder_names_and_paths:
            return None
        found = folder_paths.get_full_path(item["comfy"], item["file"])
        return found or os.path.join(folder_paths.get_folder_paths(item["comfy"])[0], item["file"])
    return os.path.join(ROOT, item["folder"], item["file"])


def key_of(item):
    return f"{item.get('comfy') or item['folder']}/{item['file']}"


running = {}  # id -> {"done": bytes, "task": asyncio.Task}
failed = {}  # id -> "network", "damaged" or "disk"


def read_log():
    try:
        with open(LOG, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return []


def note(action, key, url=None):
    entry = {"time": datetime.datetime.now().isoformat(timespec="seconds"), "action": action, "file": key, "url": url}
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    entries = (read_log() + [entry])[-200:]
    with open(LOG, "w", encoding="utf-8") as f:
        json.dump(entries, f, indent=1)


def size_of(path):
    if os.path.isfile(path):
        return os.path.getsize(path)
    return sum(os.lstat(os.path.join(folder, name)).st_size for folder, _, names in os.walk(path) for name in names)


def names_in(folder):
    try:
        return sorted(os.listdir(folder))
    except OSError:
        return []


def installed():
    """What can be deleted: {key: path}. A key is all a page may send back, never a path."""
    found = {f"tags/{n}": os.path.join(TAGS, n) for n in names_in(TAGS)
             if n.lower().endswith(".csv") and os.path.isfile(os.path.join(TAGS, n))}
    found.update({f"window/{n}": os.path.join(RUNTIME, n) for n in names_in(RUNTIME)
                  if not n.startswith(("download-", "delete-")) and os.path.isdir(os.path.join(RUNTIME, n))})
    for item in CATALOG.values():  # model files: only the ones the catalog names, never the user's other models
        path = item.get("comfy") and target_of(item)
        if path and os.path.isfile(path):
            found[key_of(item)] = path
    return found


def state():
    log = read_log()
    last = {e["file"]: e for e in log if e["action"] == "downloaded"}
    files = []
    for key, path in installed().items():
        entry = last.get(key)
        url = entry and entry["url"]
        if key.startswith("window/"):
            url = "https://github.com/electron/electron/releases"
        time = entry["time"] if entry else \
            datetime.datetime.fromtimestamp(os.path.getmtime(path)).isoformat(timespec="seconds")
        files.append({"key": key, "path": path, "size": size_of(path), "url": url, "time": time,
                      "downloaded": bool(entry) or key.startswith("window/")})
    catalog = []
    for item in CATALOG.values():
        path = target_of(item)
        catalog.append({**item, "folder": item.get("comfy") or item["folder"], "present": bool(path) and os.path.isfile(path),
                        "done": running[item["id"]]["done"] if item["id"] in running else None,
                        "error": failed.get(item["id"])})
    return {"catalog": catalog, "files": files, "log": log[::-1]}


async def fetch(item):
    target = target_of(item)
    folder = os.path.dirname(target)
    part = target + ".part"
    try:
        os.makedirs(folder, exist_ok=True)
        digest = hashlib.sha256()
        timeout = aiohttp.ClientTimeout(total=None, sock_connect=30, sock_read=60)
        async with aiohttp.ClientSession(trust_env=True, timeout=timeout) as session:
            async with session.get(item["url"]) as response:
                response.raise_for_status()
                with open(part, "wb") as f:
                    async for chunk in response.content.iter_chunked(1 << 16):
                        f.write(chunk)
                        digest.update(chunk)
                        running[item["id"]]["done"] += len(chunk)
        if digest.hexdigest() != item["sha256"]:
            failed[item["id"]] = "damaged"
            return
        os.replace(part, target)
        note("downloaded", key_of(item), item["url"])
    except (aiohttp.ClientError, asyncio.TimeoutError):
        failed[item["id"]] = "network"
    except OSError:
        failed[item["id"]] = "disk"
    finally:
        if os.path.exists(part):
            os.remove(part)
        del running[item["id"]]


def delete(key):
    path = installed()[key]
    if key.startswith("window/"):
        # Renaming first fails as a whole while the window runs from there, instead of deleting half of it.
        aside = os.path.join(RUNTIME, f"delete-{uuid.uuid4().hex}")
        os.rename(path, aside)
        shutil.rmtree(aside, ignore_errors=True)
    else:
        os.remove(path)
    note("deleted", key)


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/downloads")
    async def downloads_state(request):
        require_own_page(request)
        return web.json_response(state(), headers={"Cache-Control": "no-store"})

    @routes.post("/recomfy/api/downloads")
    async def downloads_start(request):
        require_own_page(request)
        item = CATALOG.get((await request.json()).get("id"))
        if not item:
            raise web.HTTPNotFound()
        if not target_of(item):
            raise web.HTTPConflict()  # the model folder is not known until ComfyUI is restarted
        if item["id"] not in running:
            failed.pop(item["id"], None)
            running[item["id"]] = {"done": 0}
            running[item["id"]]["task"] = asyncio.create_task(fetch(item))
        return web.json_response({"ok": True})

    @routes.post("/recomfy/api/downloads/delete")
    async def downloads_delete(request):
        require_own_page(request)
        key = (await request.json()).get("key")
        if key not in installed():
            raise web.HTTPNotFound()
        if key.startswith("window/") and "reComfyUIWindow" in request.headers.get("User-Agent", ""):
            return web.json_response({"error": "in_use"}, status=409)
        try:
            delete(key)
        except OSError:
            return web.json_response({"error": "in_use"}, status=409)
        return web.json_response({"ok": True})
