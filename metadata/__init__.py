"""reComfyUI's own notes inside the pictures it made (PNG text chunk, JPEG and WebP EXIF ImageDescription). Other programs skip what they do not know."""
import io
import os
import struct
import zlib

from aiohttp import web
from PIL import Image

from server import PromptServer

from ..saving.places import locate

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


def exif_with_time(old, seconds):
    """EXIF bytes (as in a file, with or without the "Exif" marker) plus the time in ImageDescription."""
    exif = Image.Exif()
    exif.load(old)
    exif[0x010E] = f"recomfy_time:{seconds}"
    return exif.tobytes()


def add_jpeg(path, seconds):
    """Replaces the EXIF segment of a JPEG; the picture is not decoded or encoded again."""
    with open(path, "rb") as f:
        data = f.read()
    at = 2
    while data[:2] == b"\xff\xd8" and at + 4 <= len(data) and data[at] == 0xFF and data[at + 1] not in (0xDA, 0xD9):
        size = struct.unpack(">H", data[at + 2:at + 4])[0]
        if data[at + 1] == 0xE1 and data[at + 4:at + 10] == b"Exif\0\0":
            body = exif_with_time(data[at + 4:at + 2 + size], seconds)
            segment = b"\xff\xe1" + struct.pack(">H", len(body) + 2) + body
            with open(path + ".tmp", "wb") as f:
                f.write(data[:at] + segment + data[at + 2 + size:])
            os.replace(path + ".tmp", path)
            return True
        at += 2 + size
    return False


def add_webp(path, seconds):
    """Replaces the EXIF chunk of a WebP and the size of the file; the picture is not touched."""
    with open(path, "rb") as f:
        data = f.read()
    at = 12
    while data[:4] == b"RIFF" and data[8:12] == b"WEBP" and at + 8 <= len(data):
        kind, size = data[at:at + 4], struct.unpack("<I", data[at + 4:at + 8])[0]
        if kind == b"EXIF":
            body = exif_with_time(data[at + 8:at + 8 + size], seconds)
            chunk = b"EXIF" + struct.pack("<I", len(body)) + body + (b"\0" if len(body) & 1 else b"")
            out = data[:at] + chunk + data[at + 8 + size + (size & 1):]
            with open(path + ".tmp", "wb") as f:
                f.write(out[:4] + struct.pack("<I", len(out) - 8) + out[8:])
            os.replace(path + ".tmp", path)
            return True
        at += 8 + size + (size & 1)
    return False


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
        written = None
        text = f"{seconds:.1f}"
        for output in entry.get("outputs", {}).values():
            for image in output.get("images", []) + output.get("recomfy_images", []):
                # temp: a picture that waits for the Save button (reComfyUI's own save node, saving switched off)
                ours = image.get("type") == "output" or "place" in image or "kind" in image
                path = ours and locate(image)
                kind = path and path.lower().rsplit(".", 1)[-1]
                if kind not in ("png", "jpg", "webp"):
                    continue
                try:
                    if kind == "png":
                        written = add(path, TIME, text) or written
                    elif (add_jpeg if kind == "jpg" else add_webp)(path, text):
                        written = text
                except OSError:
                    pass  # read-only or gone; the page still shows the time
        return web.json_response({"seconds": float(written) if written else seconds})
