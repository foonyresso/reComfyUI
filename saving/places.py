"""Where pictures are kept: for each kind of generation a folder the user chose, or the usual txt2img / img2img one.

The chosen folders are stored by ComfyUI (reComfyUI/save.json in its user folder) and never come with a workflow,
so only somebody at this computer can point the saving somewhere else.
"""
import json
import os

import folder_paths

KINDS = ("txt2img", "img2img", "inpaint")
# The names the usual folder of a kind can have. Inpaint's usual folder is img2img's.
NAMES = {"txt2img": ("txt2img", "text2img"), "img2img": ("img2img",), "inpaint": ("img2img",)}
PICTURES = (".png", ".jpg", ".jpeg", ".webp")
CONFIG = os.path.join(folder_paths.get_user_directory(), "reComfyUI", "save.json")


def chosen(kind):
    """The user's own folder for this kind, or "" for the usual one."""
    try:
        with open(CONFIG, encoding="utf-8") as f:
            saved = json.load(f)
        # "folder": the one folder for everything that an earlier version had.
        return str(saved["folders"].get(kind, "") if "folders" in saved else saved["folder"])
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return ""


def choose(kind, folder):
    folders = {other: chosen(other) for other in KINDS}
    folders[kind] = folder
    os.makedirs(os.path.dirname(CONFIG), exist_ok=True)
    with open(CONFIG, "w", encoding="utf-8") as f:
        json.dump({"folders": folders}, f)


def usual(kind):
    """"txt2img" or "img2img" inside ComfyUI's output folder. When the output folder is itself one of the two (some
    launchers point it at "Text2Img", with "Img2Img" beside it), the folders beside it are used."""
    root = os.path.realpath(folder_paths.get_output_directory())
    name = os.path.basename(root).lower()
    if name in NAMES["txt2img"] + NAMES["img2img"]:
        if name in NAMES[kind]:
            return root
        parent = os.path.dirname(root)
        for other in os.listdir(parent):
            if other.lower() in NAMES[kind] and os.path.isdir(os.path.join(parent, other)):
                return os.path.join(parent, other)
    return os.path.join(root, NAMES[kind][0])


def folder_of(kind):
    return chosen(kind) or usual(kind)


def place_of(kind):
    """How an address names the folder: "inpaint" for the usual one, "own-inpaint" for the user's."""
    return f"own-{kind}" if chosen(kind) else kind


def inside(root, *parts):
    """The real path of root/parts, or None when it leads out of root."""
    root = os.path.realpath(root)
    path = os.path.realpath(os.path.join(root, *parts))
    return path if path.startswith(os.path.join(root, "")) else None


def locate(data):
    """The file behind a picture's address: ComfyUI's (type, subfolder, filename), or ours (place, subfolder, filename)."""
    place = data.get("place")
    if place:
        kind = place.removeprefix("own-")
        root = (chosen if place != kind else usual)(kind) if kind in KINDS else ""
    else:
        root = folder_paths.get_directory_by_type(str(data.get("type", "output")))
    if not root or not data.get("filename"):
        return None
    path = inside(root, str(data.get("subfolder", "")), str(data["filename"]))
    return path if path and os.path.isfile(path) else None
