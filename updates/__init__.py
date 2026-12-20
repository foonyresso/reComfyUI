"""Updating reComfyUI: asks GitHub for the newest version and installs it.

A git checkout is updated with git (fast-forward only, so nothing of the user's is overwritten);
a copy without git gets the archive of the same repository. Only this fixed repository is ever fetched.
"""
import asyncio
import io
import os
import re
import shutil
import tempfile
import zipfile

import aiohttp
from aiohttp import web

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = "foonyresso/reComfyUI"
BRANCH = "main"
VERSION_URL = f"https://raw.githubusercontent.com/{REPO}/{BRANCH}/pyproject.toml"
ARCHIVE_URL = f"https://github.com/{REPO}/archive/refs/heads/{BRANCH}.zip"
KEEP = ("desktop/runtime/",)  # downloaded by the user's machine, not part of the archive
NO_CACHE = {"Cache-Control": "no-store"}
VERSION = re.compile(r'^version\s*=\s*"([^"]+)"', re.M)
busy = False


def read_version(text):
    found = VERSION.search(text)
    return found.group(1) if found else None


def local_version():
    try:
        with open(os.path.join(ROOT, "pyproject.toml"), encoding="utf-8") as f:
            return read_version(f.read())
    except OSError:
        return None


async def latest_version():
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as session:
            async with session.get(VERSION_URL) as response:
                return read_version(await response.text()) if response.status == 200 else None
    except (aiohttp.ClientError, asyncio.TimeoutError):
        return None


async def git(*arguments):
    try:
        process = await asyncio.create_subprocess_exec("git", "-C", ROOT, *arguments,
                                                       stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
        return await asyncio.wait_for(process.wait(), 120) == 0
    except (OSError, asyncio.TimeoutError):
        return False


async def update_with_git():
    return await git("fetch", "--quiet", "origin", BRANCH) and await git("merge", "--ff-only", "--quiet", "FETCH_HEAD")


def unpack(data):
    """Copies the files of the archive over this folder. Files that are not in the archive stay as they are."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for member in archive.infolist():
            name = member.filename.split("/", 1)[1] if "/" in member.filename else ""
            target = os.path.realpath(os.path.join(ROOT, name))
            if member.is_dir() or not name or not target.startswith(ROOT + os.sep) or name.startswith(KEEP):
                continue
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=os.path.dirname(target), delete=False) as part:
                part.write(archive.read(member))
            os.replace(part.name, target)  # a whole file or the old one, never half of it


async def update_with_archive():
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=120)) as session:
            async with session.get(ARCHIVE_URL) as response:
                if response.status != 200:
                    return False
                data = await response.read()
        await asyncio.get_running_loop().run_in_executor(None, unpack, data)
        return True
    except (aiohttp.ClientError, asyncio.TimeoutError, zipfile.BadZipFile, OSError):
        return False


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/update")
    async def update_state(request):
        """The installed version; with ?check=1 also the newest one on GitHub (null when it cannot be reached)."""
        require_own_page(request)
        found = {"version": local_version(), "git": os.path.isdir(os.path.join(ROOT, ".git"))}
        if request.query.get("check") == "1":
            found["latest"] = await latest_version()
        return web.json_response(found, headers=NO_CACHE)

    @routes.post("/recomfy/api/update")
    async def update_install(request):
        global busy
        require_own_page(request)
        if busy:
            return web.json_response({"ok": False, "error": "busy"}, status=409)
        busy = True
        try:
            if os.path.isdir(os.path.join(ROOT, ".git")) and shutil.which("git"):
                done = await update_with_git()  # never falls back to the archive: it could overwrite the user's own edits
            else:
                done = await update_with_archive()
        finally:
            busy = False
        return web.json_response({"ok": bool(done), "version": local_version()})
