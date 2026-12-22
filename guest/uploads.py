"""The pictures the friend's page sends: the source of an i2i or inpaint run, and the finished X/Y/Z plot.

Sources lie under three fixed names in a folder of their own and replace each other, so they never touch the user's and
nothing piles up. A plot goes into ComfyUI's temporary folder; the friend's program keeps it on the friend's computer.
"""
import os
import re

import folder_paths

from ..civitai import image_type

MOST = 100_000_000
SOURCE = re.compile(r"recomfy-i2i-(source|mask|full)\.png")
PLOT = re.compile(r"[\w-]{1,100}\.(png|jpg|webp)")
TYPES = {"image/png", "image/jpeg", "image/webp"}


async def receive(request, belongings):
    """Returns what ComfyUI's /upload/image would answer, or None when the request is not one of the two."""
    fields, data = {}, None
    async for part in await request.multipart():
        if part.name == "image":
            name, data = part.filename or "", bytearray()
            while chunk := await part.read_chunk(1 << 16):
                data += chunk
                if len(data) > MOST:
                    return None
        elif part.name in ("type", "subfolder", "overwrite"):
            fields[part.name] = (await part.read_chunk(1000)).decode("utf-8", "replace")
        else:
            return None
    if not data or image_type(bytes(data[:16])) not in TYPES:
        return None
    if fields.get("type") == "input" and SOURCE.fullmatch(name):
        root, subfolder, kind = folder_paths.get_input_directory(), "reComfyUI/guest", "input"
    elif fields.get("type") in ("output", "temp") and PLOT.fullmatch(name):
        root, subfolder, kind = folder_paths.get_temp_directory(), "reComfyUI/guest", "temp"
        belongings.add_picture(subfolder, name)
    else:
        return None
    folder = os.path.join(root, *subfolder.split("/"))
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, name), "wb") as f:
        f.write(data)
    return {"name": name, "subfolder": subfolder, "type": kind}
