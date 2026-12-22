"""Image taggers as ONNX files: what each model wants to see and what its answer means.

The files are fetched by downloads/ into the "taggers" model folder. onnxruntime is imported only when a picture is
tagged, so ComfyUI starts without it.
"""
import csv
import io
import json
import os

import numpy
from PIL import Image, ImageOps

import folder_paths

FOLDER = "taggers"
SIDE = 448
LONGEST = SIDE * 4  # a very long picture is squeezed to this, or it would take all the memory
LOWEST = 0.05  # everything above goes to the page, which does the threshold itself

# The model file, the list of its tags, and its family.
MODELS = {
    "wd-eva02-large-v3": ("wd-eva02-large-tagger-v3.onnx", "wd-tagger-v3-tags.csv", "wd"),
    "wd-swinv2-v3": ("wd-swinv2-tagger-v3.onnx", "wd-tagger-v3-tags.csv", "wd"),
    "ml-danbooru-tresnet-d": ("ml-danbooru-tresnet-d-6-30000.onnx", "ml-danbooru-tags.json", "ml"),
}


class NoRuntime(Exception):
    """onnxruntime is not installed in ComfyUI's Python."""


class NoModel(Exception):
    """The model or its list of tags is not on the disk."""


class NoPicture(Exception):
    """What came is not a picture."""


def register_folder():
    path = os.path.join(folder_paths.models_dir, FOLDER)
    if FOLDER in folder_paths.folder_names_and_paths:
        folder_paths.add_model_folder_path(FOLDER, path)
    else:
        folder_paths.folder_names_and_paths[FOLDER] = ([path], {".onnx"})


register_folder()


def read_picture(data):
    try:
        picture = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGBA")
    except Exception as error:  # Pillow raises many kinds for a broken file
        raise NoPicture from error
    white = Image.new("RGBA", picture.size, "white")
    white.alpha_composite(picture)
    return white.convert("RGB")


def wd_input(picture):
    """A white square around the picture, blue-green-red, 0-255, channels last."""
    side = max(picture.size)
    square = Image.new("RGB", (side, side), "white")
    square.paste(picture, ((side - picture.width) // 2, (side - picture.height) // 2))
    square = square.resize((SIDE, SIDE), Image.Resampling.BICUBIC)
    return numpy.asarray(square, dtype=numpy.float32)[None, :, :, ::-1].copy()


def ml_input(picture):
    """The shorter side becomes 448, red-green-blue, 0-1, channels first. Sides are multiples of 4."""
    scale = SIDE / min(picture.size)
    size = [max(SIDE, min(LONGEST, int(side * scale))) // 4 * 4 for side in picture.size]
    small = picture.resize(size, Image.Resampling.BILINEAR)
    return numpy.asarray(small, dtype=numpy.float32).transpose(2, 0, 1)[None] / 255


def wd_tags(path):
    """Category 9 is the rating (general, explicit...), which is not a tag to write in a prompt."""
    with open(path, encoding="utf-8", newline="") as f:
        return [None if row["category"] == "9" else row["name"] for row in csv.DictReader(f)]


def ml_tags(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


class Tagger:
    def __init__(self, model):
        file, tags, self.family = MODELS[model]
        paths = [folder_paths.get_full_path(FOLDER, name) for name in (file, tags)]
        if not all(paths):
            raise NoModel
        try:
            import onnxruntime
        except ImportError as error:
            raise NoRuntime from error
        wanted = ("CUDAExecutionProvider", "CPUExecutionProvider")
        providers = [name for name in wanted if name in onnxruntime.get_available_providers()]
        self.session = onnxruntime.InferenceSession(paths[0], providers=providers)
        self.tags = (wd_tags if self.family == "wd" else ml_tags)(paths[1])

    def __call__(self, data):
        """[[tag, confidence], ...], the most certain first."""
        picture = read_picture(data)
        value = (wd_input if self.family == "wd" else ml_input)(picture)
        scores = self.session.run(None, {self.session.get_inputs()[0].name: value})[0][0]
        if self.family == "ml":  # raw numbers; the WD models have this step inside
            scores = 1 / (1 + numpy.exp(-scores))
        if len(scores) != len(self.tags):
            raise RuntimeError(f"the model gives {len(scores)} numbers for {len(self.tags)} tags")
        found = [[tag, round(float(score), 4)] for tag, score in zip(self.tags, scores) if tag and score >= LOWEST]
        return sorted(found, key=lambda pair: -pair[1])
