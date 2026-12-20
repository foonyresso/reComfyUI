"""Models tab, Python side: the model files ComfyUI lists, and what Civitai says about each of them.

Civitai is asked by the SHA-256 of the file, so the answer fits the file whatever its name is. Answers are
remembered in `reComfyUI/civitai/` in ComfyUI's user folder. The user's Civitai key lives there too
(`key.txt`); the page can set and clear it, but never reads it back.
"""
import asyncio
import hashlib
import json
import os
import re
import threading
import time
from urllib.parse import quote

import aiohttp
from aiohttp import web

import folder_paths

API = "https://civitai.com/api/v1"
HOME = os.path.join(folder_paths.get_user_directory(), "reComfyUI", "civitai")
KEY = os.path.join(HOME, "key.txt")
HASHES = os.path.join(HOME, "hashes.json")
CACHE = os.path.join(HOME, "info")
THUMBS = os.path.join(HOME, "thumbs")
# Page names for the ComfyUI folders, and the older folder name each one may still go by.
KINDS = {
    "checkpoints": ["checkpoints"],
    "diffusion_models": ["diffusion_models", "unet"],
    "loras": ["loras"],
    "vae": ["vae"],
    "text_encoders": ["text_encoders", "clip"],
    "embeddings": ["embeddings"],
    "controlnet": ["controlnet"],
    "upscale_models": ["upscale_models"],
}
NO_CACHE = {"Cache-Control": "no-store"}


def folder_of(kind):
    for name in KINDS.get(kind, []):
        try:
            folder_paths.get_filename_list(name)
            return name
        except Exception:
            continue
    return None


_listing = {"time": 0.0, "value": {}}


def listing():
    """The model files ComfyUI knows. Remembered for a few seconds: every request asks for it, and looking
    through all the folders each time is slow on a big collection."""
    if time.time() - _listing["time"] < 5:
        return _listing["value"]
    found = {}
    for kind in KINDS:
        folder = folder_of(kind)
        if folder:
            found[kind] = sorted(folder_paths.get_filename_list(folder))
    _listing.update(time=time.time(), value=found)
    return found


def forget_listing():
    _listing["time"] = 0.0


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(path + ".tmp", path)


def key():
    try:
        with open(KEY, encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def sha256_of(kind, name):
    """Full SHA-256 of a model file, remembered per file (reading a big model takes a while)."""
    path = folder_paths.get_full_path(folder_of(kind) or "", name)
    if not path:
        return None
    stat = os.stat(path)
    remembered = f"{kind}/{name}/{stat.st_size}/{stat.st_mtime_ns}"
    known = read_json(HASHES, {})
    if remembered not in known:
        digest = hashlib.sha256()
        with open(path, "rb") as f:
            for block in iter(lambda: f.read(1 << 22), b""):
                digest.update(block)
        known[remembered] = digest.hexdigest()
        try:
            write_json(HASHES, known)
        except OSError:
            pass  # the hash is right, only not remembered
    return known[remembered]


async def ask(session, path):
    headers = {"Authorization": f"Bearer {key()}"} if key() else {}
    async with session.get(f"{API}/{path}", headers=headers, timeout=aiohttp.ClientTimeout(total=20)) as response:
        if response.status in (401, 403):
            return "key"
        if response.status == 404:
            return None
        response.raise_for_status()
        return await response.json()


def shape(version, model):
    """Only what the page shows, so that the page does not depend on the whole Civitai answer."""
    parent = version.get("model") or {}
    file = next((f for f in version.get("files", []) if f.get("primary")), (version.get("files") or [{}])[0])
    stats = version.get("stats") or {}
    return {
        "found": True,
        "modelId": version.get("modelId"),
        "versionId": version.get("id"),
        "name": parent.get("name") or (model or {}).get("name"),
        "version": version.get("name"),
        "type": parent.get("type"),
        "baseModel": version.get("baseModel"),
        "status": version.get("status"),
        "published": version.get("publishedAt"),
        "author": ((model or {}).get("creator") or {}).get("username"),
        "sizeKB": file.get("sizeKB"),
        "format": (file.get("metadata") or {}).get("format"),
        "downloads": stats.get("downloadCount"),
        "likes": stats.get("thumbsUpCount"),
        "words": version.get("trainedWords") or [],
        "tags": (model or {}).get("tags") or [],
        "description": (model or {}).get("description") or "",
        "license": {
            "credit": parent.get("allowNoCredit"),
            "commercial": parent.get("allowCommercialUse") or [],
            "derivatives": parent.get("allowDerivatives"),
            "different": parent.get("allowDifferentLicense"),
        },
        "images": [shape_image(i) for i in version.get("images", []) if i.get("url")],
    }


def picture_key(url):
    """The uuid in a Civitai picture address, which names the picture in every answer, size and file name."""
    found = re.search(r"/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/", url)
    return found.group(1) if found else url


def shape_image(i):
    """One Civitai picture: the address, the author and reactions (when Civitai sends them), and how it was made."""
    meta = i.get("meta") or {}
    resources = []
    for list_name in ("civitaiResources", "resources", "additionalResources"):
        for r in meta.get(list_name) or []:
            if isinstance(r, dict):
                resources.append({
                    "name": r.get("modelName") or r.get("name") or r.get("modelVersionName"), "version": r.get("modelVersionName"),
                    "type": r.get("type"), "weight": r.get("weight", r.get("strength")), "versionId": r.get("modelVersionId")})
    stats = i.get("stats") or {}
    return {
        "url": i.get("url"), "width": i.get("width"), "height": i.get("height"), "nsfw": i.get("nsfwLevel") or 0,
        "video": i.get("type") == "video", "id": i.get("id"), "user": i.get("username"), "created": i.get("createdAt"),
        "reactions": bool(i.get("stats")),
        "stats": {k: stats.get(k) for k in ("likeCount", "heartCount", "laughCount", "cryCount", "tippedAmountCount", "commentCount") if stats.get(k)},
        "resources": resources[:20],
        "meta": {k: v for k, v in meta.items() if isinstance(v, (str, int, float)) and not isinstance(v, bool) and len(str(v)) < 8000},
    }


PREVIEWS = (".preview.png", ".preview.jpeg", ".preview.jpg", ".preview.webp", ".png", ".jpeg", ".jpg", ".webp")
# Next to a model, tools like Civitai Model Manager leave `<name>.cm-info.json` and `<name>.preview.*`.
SIDECAR = ".cm-info.json"


def listed_path(kind, name):
    """The file of a model that ComfyUI lists, or None. Only listed names, never a path from the page."""
    if name not in listing().get(kind, []):
        return None
    return folder_paths.get_full_path(folder_of(kind), name)


def companions(path):
    """The files beside a model that belong to it: its info file and its pictures."""
    base = os.path.splitext(path)[0]
    return [f for f in [base + SIDECAR] + [base + ext for ext in PREVIEWS] if os.path.isfile(f)]


def inside_model_folders(kind, path):
    """True only for a file under one of ComfyUI's folders of this kind (extra_model_paths.yaml included)."""
    real = os.path.realpath(path)
    roots = [os.path.realpath(r) for r in folder_paths.get_folder_paths(folder_of(kind) or "")]
    return any(real.startswith(r + os.sep) for r in roots)


def preview_of(path):
    base = os.path.splitext(path)[0]
    return next((base + ext for ext in PREVIEWS if os.path.isfile(base + ext)), None)


def image_type(data):
    """The extension of a preview often lies (a PNG named .jpeg), so the type comes from the content."""
    if data.startswith(b"\x89PNG"):
        return "image/png"
    if data.startswith(b"\xff\xd8"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return "application/octet-stream"


thumbs_at_once = threading.Semaphore(3)


def thumbnail(path, width):
    """A small copy of a preview, made once and remembered: the originals are often megabytes each."""
    stat = os.stat(path)
    made = os.path.join(THUMBS, hashlib.sha1(f"{path}|{stat.st_mtime_ns}|{stat.st_size}|{width}".encode()).hexdigest() + ".webp")
    if not os.path.isfile(made):
        from PIL import Image  # ComfyUI itself needs Pillow
        with thumbs_at_once, Image.open(path) as image:
            image.draft("RGB", (width, width * 2))  # a JPEG is then decoded already small
            image = image.convert("RGB")
            image.thumbnail((width, width * 2))
            os.makedirs(THUMBS, exist_ok=True)
            image.save(made + ".tmp", "WEBP", quality=80)
            os.replace(made + ".tmp", made)
    return made


def from_sidecar(kind, name, path):
    """What the files next to the model already say, so Civitai need not be asked. None when there is nothing."""
    local = read_json(os.path.splitext(path)[0] + SIDECAR, None)
    preview = preview_of(path)
    if not isinstance(local, dict) and not preview:
        return None
    local = local if isinstance(local, dict) else {}
    stats = local.get("Stats") or {}
    meta = local.get("FileMetadata") or {}
    nsfw = 4 if local.get("Nsfw") else 0
    model_id = local.get("ModelId")
    return {
        "found": True, "local": True, "partial": not local,
        "modelId": model_id, "versionId": local.get("VersionId"),
        "name": local.get("ModelName"), "version": local.get("VersionName"), "type": local.get("ModelType"),
        "baseModel": local.get("BaseModel"), "author": local.get("AuthorUsername"),
        "sizeKB": os.path.getsize(path) / 1024, "format": meta.get("format"),
        "downloads": stats.get("downloadCount"), "likes": stats.get("thumbsUpCount"),
        "words": local.get("TrainedWords") or [], "tags": local.get("Tags") or [],
        "description": local.get("ModelDescription") or "", "license": None,
        "images": [{"url": f"api/models/preview?kind={kind}&name={quote(name)}", "nsfw": nsfw, "video": False, "meta": {}}] if preview else [],
    }


async def online_info(kind, name):
    """What Civitai says about the file (found by its hash), as a dict; the hash is read once and remembered."""
    digest = await asyncio.get_running_loop().run_in_executor(None, sha256_of, kind, name)
    if not digest:
        return {"found": False}
    cached = os.path.join(CACHE, digest + ".json")
    answer = read_json(cached, None)
    if answer is not None:
        return answer
    try:
        async with aiohttp.ClientSession() as session:
            version = await ask(session, f"model-versions/by-hash/{digest}")
            if version == "key":
                return {"error": "key"}
            if version is None:
                answer = {"found": False}
            else:
                model = await ask(session, f"models/{version.get('modelId')}")
                answer = shape(version, None if model == "key" else model)
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
        return {"error": "network"}
    write_json(cached, answer)
    return answer


def setup(routes, require_own_page):
    covers.setup(routes, require_own_page)
    browse.setup(routes, require_own_page)
    download.setup(routes, require_own_page)

    @routes.post("/recomfy/api/models/delete")
    async def delete(request):
        """Deletes a model file from the disk, with its info file and pictures. Only files ComfyUI lists."""
        require_own_page(request)
        body = await request.json()
        kind, name = str(body.get("kind", "")), str(body.get("name", ""))
        path = listed_path(kind, name)
        if not path or not inside_model_folders(kind, path):
            raise web.HTTPNotFound()
        removed = []
        try:
            for file in [path] + companions(path):
                os.remove(file)
                removed.append(os.path.basename(file))
        except OSError:
            return web.json_response({"error": "in_use", "removed": removed}, status=409)
        _listing["time"] = 0  # the list of models has changed
        return web.json_response({"ok": True, "removed": removed})

    @routes.get("/recomfy/api/models/preview")
    async def preview(request):
        path = listed_path(request.query.get("kind", ""), request.query.get("name", ""))
        found = preview_of(path) if path else None
        if not found:
            raise web.HTTPNotFound()
        try:
            width = int(request.query.get("width", 0))
            width = min(2000, max(32, width)) if width else 0  # no width: the original
        except ValueError:
            width = 0
        if width:
            try:
                found = await asyncio.get_running_loop().run_in_executor(None, thumbnail, found, width)
            except Exception:
                pass  # not readable as a picture or no Pillow: the original goes out
        with open(found, "rb") as f:
            data = f.read()
        return web.Response(body=data, content_type=image_type(data), headers={"Cache-Control": "max-age=3600"})

    @routes.get("/recomfy/api/models")
    async def models_list(request):
        return web.json_response(listing(), headers=NO_CACHE)

    @routes.get("/recomfy/api/civitai/hash")
    async def hash_of(request):
        """Reads a model file once for its SHA-256 (the card shows this step), so that the next answer is quick."""
        kind, name = request.query.get("kind", ""), request.query.get("name", "")
        if not listed_path(kind, name):
            raise web.HTTPNotFound()
        digest = await asyncio.get_running_loop().run_in_executor(None, sha256_of, kind, name)
        return web.json_response({"ok": bool(digest)}, headers=NO_CACHE)

    @routes.get("/recomfy/api/civitai/byhash")
    async def by_hash(request):
        """Where a model that is not on this computer lives on Civitai, found by the short hash a picture carries:
        {"found": true, "modelId", "versionId"} or {"found": false}."""
        digest = request.query.get("hash", "").strip().lower()
        if not re.fullmatch(r"[0-9a-f]{8,64}", digest):
            raise web.HTTPBadRequest()
        try:
            async with aiohttp.ClientSession() as session:
                version = await ask(session, f"model-versions/by-hash/{digest[:10] if len(digest) < 64 else digest}")
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            return web.json_response({"found": False, "error": "network"}, headers=NO_CACHE)
        if not isinstance(version, dict):
            return web.json_response({"found": False}, headers=NO_CACHE)
        return web.json_response({"found": True, "modelId": version.get("modelId"), "versionId": version.get("id")}, headers=NO_CACHE)

    @routes.get("/recomfy/api/civitai/gallery")
    async def gallery(request):
        """The pictures of a model version: {"versionImages": the ones its author put on the model, in his order,
        "images": the ones people made with it, by reactions}. Either may be missing, with "error" saying why."""
        version = request.query.get("version", "")
        if not version.isdigit():
            raise web.HTTPBadRequest()
        cached = os.path.join(CACHE, f"pictures2-{version}.json")
        if os.path.isfile(cached) and time.time() - os.path.getmtime(cached) < 86400:
            return web.json_response(read_json(cached, {}), headers=NO_CACHE)
        result = {"versionImages": [], "images": []}
        try:
            async with aiohttp.ClientSession() as session:
                own = await ask(session, f"model-versions/{version}")
                if isinstance(own, dict):
                    result["versionImages"] = [shape_image(i) for i in own.get("images", []) if i.get("url")]
                others = await ask(session, f"images?modelVersionId={version}&limit=100&sort=Most%20Reactions&period=AllTime&nsfw=X&withMeta=true")
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
            return web.json_response({"error": "network"}, headers=NO_CACHE)
        if own == "key" or others == "key":
            result["error"] = "key"
        elif isinstance(others, dict):
            result["images"] = [shape_image(i) for i in others.get("items", []) if i.get("url")]
            # The model's own pictures carry no author or reactions; the same pictures are among all the version's pictures.
            known = {picture_key(i["url"]): i for i in result["images"]}
            for own_image in result["versionImages"]:
                same = known.get(picture_key(own_image["url"]))
                if same:
                    own_image.update({k: same[k] for k in ("id", "user", "created", "stats", "reactions") if k in same})
        if not result.get("error"):
            write_json(cached, result)
        return web.json_response(result, headers=NO_CACHE)

    @routes.get("/recomfy/api/civitai/key")
    async def key_state(request):
        require_own_page(request)
        return web.json_response({"set": bool(key())}, headers=NO_CACHE)

    @routes.post("/recomfy/api/civitai/key")
    async def key_write(request):
        require_own_page(request)
        value = str((await request.json()).get("key", "")).strip()
        if value:
            os.makedirs(HOME, exist_ok=True)
            with open(KEY, "w", encoding="utf-8") as f:
                f.write(value)
            try:
                os.chmod(KEY, 0o600)
            except OSError:
                pass
        elif os.path.exists(KEY):
            os.remove(KEY)
        return web.json_response({"set": bool(value)})

    @routes.get("/recomfy/api/civitai/info")
    async def info(request):
        """What Civitai knows about one model file: {"found": false}, {"error": "key"|"network"} or the details."""
        kind, name = request.query.get("kind", ""), request.query.get("name", "")
        path = listed_path(kind, name)  # only files ComfyUI lists, never a path
        if not path:
            raise web.HTTPNotFound()
        local = from_sidecar(kind, name, path)
        asked_local = bool(request.query.get("local"))
        # A model with its info file is answered from the disk. With only a picture beside it (or nothing), the card goes on
        # to Civitai; a tile (local=1) never does: hashing a big file or asking the network waits for the card.
        if local and (asked_local or not local["partial"]):
            return web.json_response(local, headers=NO_CACHE)
        if asked_local:
            return web.json_response({"found": False, "local": True}, headers=NO_CACHE)
        answer = await online_info(kind, name)
        if local and (answer.get("error") or not answer.get("found")):
            answer = local  # Civitai could not help: the picture beside the model is still something
        return web.json_response(answer, headers=NO_CACHE)


from . import browse, covers, download  # noqa: E402  (it uses the helpers above)
