"""reComfyUI's own notes inside the pictures it made. Other programs skip text chunks they do not know."""
import os
import struct
import zlib

from aiohttp import web

import folder_paths
from server import PromptServer

SIGNATURE = b"\x89PNG\r\n\x1a\n"
TIME = b"recomfy_time"  # seconds the generation took, as text: "28.5"


def stored(data, key):
    """The value of a tEXt chunk, or None."""
    at = len(SIGNATURE)
    while at + 8 <= len(data):
        length, kind = struct.unpack(">I4s", data[at:at + 8])
        if kind == b"tEXt":
            name, _, value = data[at + 8:at + 8 + length].partition(b"\0")
            if name == key:
                return value.decode("latin-1")
        at += 12 + length
    return None


def add(path, key, value):
    """Puts a tEXt chunk in front of the closing one, without touching the image. The first value stays."""
    with open(path, "rb") as f:
        data = f.read()
    end = data.rfind(b"IEND") - 4
    if not data.startswith(SIGNATURE) or end < 0:
        return None
    old = stored(data, key)
    if old is not None:
        return old
    body = b"tEXt" + key + b"\0" + value.encode("latin-1")
    chunk = struct.pack(">I", len(body) - 4) + body + struct.pack(">I", zlib.crc32(body))
    with open(path + ".tmp", "wb") as f:
        f.write(data[:end] + chunk + data[end:])
    os.replace(path + ".tmp", path)
    return value


def seconds_of(entry):
    """From the start of the run to its end, without the wait in the queue."""
    times = {event: info.get("timestamp") for event, info in entry.get("status", {}).get("messages", [])}
    start, end = times.get("execution_start"), times.get("execution_success")
    return None if start is None or end is None else (end - start) / 1000


def setup(routes, require_own_page):
    @routes.post("/recomfy/api/time")
    async def write_time(request):
        """Takes only a job id: the file and the time both come from ComfyUI's own history."""
        require_own_page(request)
        job = str((await request.json())["id"])
        entry = PromptServer.instance.prompt_queue.get_history(prompt_id=job).get(job)
        seconds = entry and seconds_of(entry)
        if seconds is None:
            raise web.HTTPNotFound()
        root = os.path.realpath(folder_paths.get_output_directory())
        written = None
        for output in entry.get("outputs", {}).values():
            for image in output.get("images", []):
                path = os.path.realpath(os.path.join(root, image.get("subfolder", ""), image["filename"]))
                if image.get("type") != "output" or not path.startswith(root + os.sep) or not path.lower().endswith(".png"):
                    continue
                try:
                    written = add(path, TIME, f"{seconds:.1f}") or written
                except OSError:
                    pass  # read-only or gone; the page still shows the time
        return web.json_response({"seconds": float(written) if written else seconds})
