"""Which workflows the friend may run: only the nodes the page builds (web/js/workflow.js and the graph.js files), only
their known inputs, and values within limits. A node or an input added there must be added here too.

ComfyUI itself checks after this that every model name is in its lists.
"""
import math
import re

PIXELS = 40_000_000  # the biggest picture a node may make
SOURCE = re.compile(r"reComfyUI/guest/recomfy-i2i-(source|mask|full)\.png")  # what uploads.py keeps for the friend
KINDS = ("txt2img", "img2img", "inpaint")


class Refused(Exception):
    pass


def link(value):
    return (isinstance(value, list) and len(value) == 2 and isinstance(value[0], str)
            and type(value[1]) is int and 0 <= value[1] < 10)


def text(most):
    return lambda value: isinstance(value, str) and len(value) <= most


def number(low, high):
    return lambda value: type(value) in (int, float) and math.isfinite(value) and low <= value <= high


def flag(value):
    return type(value) is bool


def source(value):
    return isinstance(value, str) and bool(SOURCE.fullmatch(value))


NAME, PROMPT, SIDE, UNIT = text(400), text(20_000), number(0, 8192), number(0, 1)
SCALE = {"image": link, "upscale_method": NAME, "width": SIDE, "height": SIDE, "crop": NAME}
EMPTY = {"width": number(16, 4096), "height": number(16, 4096), "batch_size": number(1, 1)}
SAMPLING = {"model": link, "positive": link, "negative": link, "seed": number(0, 2 ** 64 - 1), "steps": number(1, 150),
            "cfg": number(0, 100), "sampler_name": NAME, "scheduler": NAME, "denoise": UNIT}

NODES = {
    "CheckpointLoaderSimple": {"ckpt_name": NAME},
    "UNETLoader": {"unet_name": NAME, "weight_dtype": NAME},
    "CLIPLoader": {"clip_name": NAME, "type": NAME},
    "VAELoader": {"vae_name": NAME},
    "UpscaleModelLoader": {"model_name": NAME},
    "LoraLoader": {"model": link, "clip": link, "lora_name": NAME, "strength_model": number(-20, 20), "strength_clip": number(-20, 20)},
    "CLIPSetLastLayer": {"clip": link, "stop_at_clip_layer": number(-24, -1)},
    "CLIPTextEncode": {"clip": link, "text": PROMPT},
    "EmptyLatentImage": EMPTY,
    "EmptySD3LatentImage": EMPTY,
    "KSampler": {**SAMPLING, "latent_image": link},
    "VAEDecode": {"samples": link, "vae": link},
    "VAEEncode": {"pixels": link, "vae": link},
    "VAEEncodeForInpaint": {"pixels": link, "vae": link, "mask": link, "grow_mask_by": number(0, 64)},
    "SetLatentNoiseMask": {"samples": link, "mask": link},
    "LatentUpscale": {**{k: v for k, v in SCALE.items() if k != "image"}, "samples": link},
    "ImageScale": SCALE,
    "ImageUpscaleWithModel": {"upscale_model": link, "image": link},
    "ImagePadForOutpaint": {"image": link, **{side: number(0, 4096) for side in ("left", "top", "right", "bottom")},
                            "feathering": number(0, 4096)},
    "ImageCompositeMasked": {"destination": link, "source": link, "x": SIDE, "y": SIDE, "resize_source": flag, "mask": link},
    "LoadImage": {"image": source},
    "LoadImageMask": {"image": source, "channel": NAME},
    "MaskToImage": {"mask": link},
    "ImageToMask": {"image": link, "channel": NAME},
    "ReComfyDetailer": {**SAMPLING, "image": link, "vae": link, "detector": NAME, "confidence": UNIT, "top_k": number(0, 100),
                        "min_ratio": UNIT, "max_ratio": UNIT, "x_offset": number(-512, 512), "y_offset": number(-512, 512),
                        "dilate_erode": number(-128, 128), "merge": NAME, "mask_blur": number(0, 64), "only_masked": flag,
                        "padding": number(0, 256), "width": number(0, 4096), "height": number(0, 4096)},
    "PreviewImage": {"images": link},
    "ReComfySave": {"images": link, "filename_prefix": NAME, "format": NAME, "quality": number(1, 100), "metadata": flag,
                    "author": text(60), "kind": NAME, "keep": flag},
}
# The lists the page reads with /object_info. LoadImage is not here: its list names the user's own pictures.
LISTS = {"CheckpointLoaderSimple", "UNETLoader", "CLIPLoader", "VAELoader", "UpscaleModelLoader", "LoraLoader", "KSampler",
         "ReComfyDetailer", "ReComfySave"}


def check(prompt):
    """Returns (the workflow to run, whether the friend wants the picture saved). Raises Refused."""
    if not isinstance(prompt, dict) or not 0 < len(prompt) <= 120:
        raise Refused("workflow")
    clean, keep = {}, False
    for id, node in prompt.items():
        kind = node.get("class_type") if isinstance(node, dict) else None
        allowed = NODES.get(kind) if isinstance(kind, str) else None
        inputs = node.get("inputs") if allowed else None
        if not re.fullmatch(r"\w{1,60}", id) or not isinstance(inputs, dict):
            raise Refused(str(kind)[:60])
        for name, value in inputs.items():
            if name not in allowed or not allowed[name](value):
                raise Refused(f"{kind}: {name[:60]}")
        if inputs.get("width", 0) * inputs.get("height", 0) > PIXELS:
            raise Refused(f"{kind}: size")
        if kind == "ReComfySave":
            # Always into ComfyUI's temporary folder: the friend's program saves the picture on the friend's computer.
            keep = keep or inputs.get("keep", True)
            inputs = {**inputs, "filename_prefix": "", "keep": False,
                      "kind": inputs.get("kind") if inputs.get("kind") in KINDS else "txt2img"}
        clean[id] = {"class_type": kind, "inputs": inputs}
    return clean, keep
