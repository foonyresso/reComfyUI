"""Models tab, Civitai browser: downloads one model version into the right ComfyUI model folder.

The folder comes from ComfyUI (`folder_paths`), chosen by the model's type, never from the page. Beside the file go the
preview picture (`<name>.preview.<ext>`) and `<name>.cm-info.json`, which the Models tab already reads. The file is
written as `.part` and checked against Civitai's SHA-256 before it gets its name.
"""
import asyncio
import hashlib
import os
import re

import aiohttp
from aiohttp import web

import folder_paths

from . import NO_CACHE, SIDECAR, ask, folder_of, forget_listing, key, write_json

# Civitai type -> the page's folder name (see KINDS).
FOLDER_OF_TYPE = {
    "Checkpoint": "checkpoints", "LORA": "loras", "LoCon": "loras", "DoRA": "loras", "TextualInversion": "embeddings",
    "VAE": "vae", "Controlnet": "controlnet", "Upscaler": "upscale_models",
}
EXTENSIONS = (".safetensors", ".ckpt", ".pt", ".pth", ".bin", ".sft", ".gguf")
HOSTS = ("civitai.com", "civitai.green")

jobs = {}  # version id -> {"done", "total", "name", "kind", "error", "finished", "task"}


def clean_name(name):
    name = re.sub(r"[^\w.\- ()\[\]]", "_", os.path.basename(name or "").strip())
    return name if name.lower().endswith(EXTENSIONS) and not name.startswith(".") else None


def host_ok(url):
    return bool(re.match(r"https://(?:[\w-]+\.)?(?:%s)/" % "|".join(re.escape(h) for h in HOSTS), url or ""))


def sidecar(version, model, file, preview_nsfw):
    """The same info file that Civitai Model Manager writes, so the Models tab reads it as it reads the others."""
    stats = version.get("stats") or {}
    return {
        "ModelId": version.get("modelId"), "VersionId": version.get("id"), "ModelName": model.get("name"), "VersionName": version.get("name"),
        "ModelType": model.get("type"), "BaseModel": version.get("baseModel"), "AuthorUsername": (model.get("creator") or {}).get("username"),
        "FileMetadata": file.get("metadata") or {}, "Stats": {"downloadCount": stats.get("downloadCount"), "thumbsUpCount": stats.get("thumbsUpCount")},
        "TrainedWords": version.get("trainedWords") or [], "Tags": model.get("tags") or [], "ModelDescription": model.get("description") or "",
        "Nsfw": bool(preview_nsfw), "Url": f"https://civitai.com/models/{version.get('modelId')}?modelVersionId={version.get('id')}",
    }


async def save_preview(session, version, base):
    """The first still picture of the version, next to the model. Returns its nsfw level (0 when there is none)."""
    for image in version.get("images", []):
        if image.get("type") == "video" or not host_ok(image.get("url", "")):
            continue
        try:
            async with session.get(image["url"], timeout=aiohttp.ClientTimeout(total=60)) as response:
                response.raise_for_status()
                data = await response.read()
        except (aiohttp.ClientError, asyncio.TimeoutError):
            continue
        extension = ".png" if data.startswith(b"\x89PNG") else ".webp" if data[8:12] == b"WEBP" else ".jpeg"
        with open(base + ".preview" + extension, "wb") as f:
            f.write(data)
        return image.get("nsfwLevel") or 0
    return 0


async def fetch(job, version, model, file, target):
    part = target + ".part"
    token = key()
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    expected = ((file.get("hashes") or {}).get("SHA256") or "").lower()
    try:
        digest = hashlib.sha256()
        timeout = aiohttp.ClientTimeout(total=None, sock_connect=30, sock_read=90)
        async with aiohttp.ClientSession(trust_env=True, timeout=timeout) as session:
            async with session.get(file["downloadUrl"], headers=headers) as response:
                if response.status in (401, 403):
                    job["error"] = "key"
                    return
                response.raise_for_status()
                job["total"] = response.content_length or int(file.get("sizeKB", 0) * 1024)
                with open(part, "wb") as f:
                    async for chunk in response.content.iter_chunked(1 << 18):
                        f.write(chunk)
                        digest.update(chunk)
                        job["done"] += len(chunk)
            if expected and digest.hexdigest() != expected:
                job["error"] = "damaged"
                return
            os.replace(part, target)
            base = os.path.splitext(target)[0]
            nsfw = await save_preview(session, version, base)
            write_json(base + SIDECAR, sidecar(version, model, file, nsfw >= 4))
        forget_listing()  # the next list of models includes the new file
        job["finished"] = True
    except asyncio.CancelledError:
        job["error"] = "cancelled"
    except (aiohttp.ClientError, asyncio.TimeoutError):
        job["error"] = "network"
    except OSError:
        job["error"] = "disk"
    finally:
        if os.path.exists(part):
            os.remove(part)
        job.pop("task", None)


def public(job):
    return {k: v for k, v in job.items() if k != "task"}


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/civitai/download")
    async def state(request):
        require_own_page(request)
        return web.json_response({str(k): public(v) for k, v in jobs.items()}, headers=NO_CACHE)

    @routes.post("/recomfy/api/civitai/download")
    async def start(request):
        """Body {"version": id}. Civitai is asked again for that version: the file, its address and its type come from there."""
        require_own_page(request)
        version_id = str((await request.json()).get("version", ""))
        if not version_id.isdigit():
            raise web.HTTPBadRequest()
        if not key():
            return web.json_response({"error": "key"}, headers=NO_CACHE)
        if version_id in jobs and "task" in jobs[version_id]:
            return web.json_response({"ok": True})
        try:
            async with aiohttp.ClientSession() as session:
                version = await ask(session, f"model-versions/{version_id}")
                model = await ask(session, f"models/{version['modelId']}") if isinstance(version, dict) else None
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, KeyError):
            return web.json_response({"error": "network"}, headers=NO_CACHE)
        if version == "key" or model == "key":
            return web.json_response({"error": "key"}, headers=NO_CACHE)
        if not isinstance(version, dict) or not isinstance(model, dict):
            raise web.HTTPNotFound()
        kind = FOLDER_OF_TYPE.get(model.get("type"))
        folder = folder_of(kind) if kind else None
        paths = folder_paths.get_folder_paths(folder) if folder else []
        files = [f for f in version.get("files", []) if f.get("type", "Model") == "Model" and host_ok(f.get("downloadUrl"))]
        file = next((f for f in files if f.get("primary")), files[0] if files else None)
        name = clean_name(file and file.get("name"))
        if not paths or not file or not name:
            return web.json_response({"error": "unsupported"}, headers=NO_CACHE)
        target = os.path.join(paths[0], name)
        if os.path.exists(target):
            return web.json_response({"error": "exists"}, headers=NO_CACHE)
        os.makedirs(paths[0], exist_ok=True)
        job = {"done": 0, "total": int(file.get("sizeKB", 0) * 1024), "name": model.get("name"), "version": version.get("name"),
               "kind": kind, "file": name, "error": None, "finished": False}
        jobs[version_id] = job
        job["task"] = asyncio.create_task(fetch(job, version, model, file, target))
        return web.json_response({"ok": True})

    @routes.post("/recomfy/api/civitai/download/cancel")
    async def cancel(request):
        require_own_page(request)
        job = jobs.get(str((await request.json()).get("version", "")))
        if job and "task" in job:
            job["task"].cancel()
        return web.json_response({"ok": True})
