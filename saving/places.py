"""Where pictures are kept: a folder the user chose, or the usual txt2img / img2img folders.

The chosen folder is stored by ComfyUI (reComfyUI/save.json in its user folder) and never comes with a workflow,
so only somebody at this computer can point the saving somewhere else.
"""
import json
import os

import folder_paths

KINDS = ("txt2img", "img2img")  # inpaint counts as img2img
NAMES = {"txt2img": ("txt2img", "text2img"), "img2img": ("img2img",)}
PICTURES = (".png", ".jpg", ".jpeg", ".webp")
CONFIG = os.path.join(folder_paths.get_user_directory(), "reComfyUI", "save.json")


def chosen():
    """The user's own folder, or "" for the usual ones."""
    try:
        with open(CONFIG, encoding="utf-8") as f:
            return str(json.load(f)["folder"])
    except (OSError, ValueError, KeyError, TypeError):
        return ""


def choose(folder):
    os.makedirs(os.path.dirname(CONFIG), exist_ok=True)
    with open(CONFIG, "w", encoding="utf-8") as f:
        json.dump({"folder": folder}, f)


def usual(kind):
    """"txt2img" and "img2img" inside ComfyUI's output folder. When the output folder is itself one of the two (some
    launchers point it at "Text2Img", with "Img2Img" beside it), the folders beside it are used."""
    root = os.path.realpath(folder_paths.get_output_directory())
    if os.path.basename(root).lower() in NAMES["txt2img"] + NAMES["img2img"]:
        if os.path.basename(root).lower() in NAMES[kind]:
            return root
        parent = os.path.dirname(root)
        for name in os.listdir(parent):
            if name.lower() in NAMES[kind] and os.path.isdir(os.path.join(parent, name)):
                return os.path.join(parent, name)
    return os.path.join(root, kind)


def folder_of(kind):
    return chosen() or usual(kind)


def inside(root, *parts):
    """The real path of root/parts, or None when it leads out of root."""
    root = os.path.realpath(root)
    path = os.path.realpath(os.path.join(root, *parts))
    return path if path.startswith(os.path.join(root, "")) else None


def locate(data):
    """The file behind a picture's address: ComfyUI's (type, subfolder, filename), or ours (place, subfolder, filename)."""
    place = data.get("place")
    if place:
        root = chosen() if place == "custom" else usual(place) if place in KINDS else ""
    else:
        root = folder_paths.get_directory_by_type(str(data.get("type", "output")))
    if not root or not data.get("filename"):
        return None
    path = inside(root, str(data.get("subfolder", "")), str(data["filename"]))
    return path if path and os.path.isfile(path) else None
