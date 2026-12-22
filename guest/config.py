"""What is remembered about the friend's access, in ComfyUI's user folder: never in the extension's folder or in git."""
import json
import os
import secrets

import folder_paths

HOME = os.path.join(folder_paths.get_user_directory(), "reComfyUI", "guest")
FILE = os.path.join(HOME, "guest.json")


def new_key():
    return secrets.token_urlsafe(32)


def write_private(path, data):
    os.makedirs(HOME, exist_ok=True)
    with open(os.open(path + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "wb") as f:
        f.write(data)
    os.replace(path + ".tmp", path)


def read():
    """`address`: what the friend's program connects to from outside, "host:port"."""
    try:
        with open(FILE, encoding="utf-8") as f:
            saved = json.load(f)
    except (OSError, ValueError):
        saved = {}
    return {"enabled": False, "port": 8443, "address": "", "key": "", **saved}


def write(**change):
    saved = {**read(), **change}
    saved["key"] = saved["key"] or new_key()
    write_private(FILE, json.dumps(saved).encode())
