"""The node reComfyUI saves images with: PNG, JPEG or WebP, with a quality, and the settings written inside the file.

ComfyUI's own SaveImage only writes PNG. JPEG and WebP get the same text as the Stable Diffusion WebUI (A1111)
puts in the EXIF "UserComment", so other programs can read it. PNG gets it as the "parameters" text chunk.
"""
import json
import os

import numpy as np
from PIL import Image
from PIL.PngImagePlugin import PngInfo

import folder_paths

FORMATS = ["webp", "jpeg", "png"]
EXTENSIONS = {"webp": "webp", "jpeg": "jpg", "png": "png"}


def text_of(prompt, link):
    """The text that a CLIPTextEncode node holds, followed through a link like ["node", 0]."""
    node = prompt.get(link[0], {}) if isinstance(link, list) else {}
    text = node.get("inputs", {}).get("text", "")
    return text if isinstance(text, str) else ""


def parameters(prompt):
    """The settings as A1111 writes them: prompt, "Negative prompt:" and a line of values."""
    for node in (prompt or {}).values():
        if node.get("class_type") != "KSampler":
            continue
        s = node["inputs"]
        size = ""
        latent = prompt.get(s["latent_image"][0], {}).get("inputs", {}) if isinstance(s.get("latent_image"), list) else {}
        if "width" in latent and "height" in latent:
            size = f", Size: {latent['width']}x{latent['height']}"
        lines = [text_of(prompt, s.get("positive"))]
        lines.append(f"Negative prompt: {text_of(prompt, s.get('negative'))}")
        lines.append(f"Steps: {s['steps']}, Sampler: {s['sampler_name']}, Schedule type: {s['scheduler']}, "
                     f"CFG scale: {s['cfg']}, Seed: {s['seed']}{size}")
        return "\n".join(lines)
    return ""


def exif_of(text):
    exif = Image.Exif()
    exif[0x010E] = "reComfyUI"  # ImageDescription; never empty, so metadata/ can add the time to the EXIF later
    if not text:
        return exif
    # A1111 writes the text as UTF-16 after this marker, and every reader of its files expects that.
    exif.get_ifd(0x8769)[0x9286] = b"UNICODE\0" + text.encode("utf-16-be")
    return exif


class ReComfySave:
    CATEGORY = "reComfyUI"
    FUNCTION = "save"
    RETURN_TYPES = ()
    OUTPUT_NODE = True

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "images": ("IMAGE",),
                "filename_prefix": ("STRING", {"default": "reComfyUI/img"}),
                "format": (FORMATS, {"default": "webp"}),
                "quality": ("INT", {"default": 80, "min": 1, "max": 100}),
                "metadata": ("BOOLEAN", {"default": True}),
            },
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"},
        }

    def save(self, images, filename_prefix, format, quality, metadata, prompt=None, extra_pnginfo=None):
        output = folder_paths.get_output_directory()
        folder, name, counter, subfolder, _ = folder_paths.get_save_image_path(
            filename_prefix, output, images[0].shape[1], images[0].shape[0])
        text = parameters(prompt) if metadata else ""
        results = []
        for tensor in images:
            image = Image.fromarray(np.clip(255.0 * tensor.cpu().numpy(), 0, 255).astype(np.uint8))
            file = f"{name}_{counter:05}_.{EXTENSIONS[format]}"
            path = os.path.join(folder, file)
            if format == "png":
                info = PngInfo()
                if text:
                    info.add_text("parameters", text)
                    info.add_text("prompt", json.dumps(prompt))
                    for key, value in (extra_pnginfo or {}).items():  # "recomfy": what was typed, read by the info screen
                        info.add_text(key, json.dumps(value))
                image.save(path, pnginfo=info, compress_level=4)
            else:
                image.save(path, format.upper(), quality=quality, exif=exif_of(text))  # JPEG has no alpha, the image has none either
            results.append({"filename": file, "subfolder": subfolder, "type": "output"})
            counter += 1
        return {"ui": {"images": results}}
