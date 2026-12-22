"""The node reComfyUI saves images with: PNG, JPEG or WebP, with a quality, and the settings written inside the file.

ComfyUI's own SaveImage only writes PNG. JPEG and WebP get the same text as the Stable Diffusion WebUI (A1111)
puts in the EXIF "UserComment", so other programs can read it. PNG gets it as the "parameters" text chunk.
"""
import datetime
import hashlib
import json
import os
import time

import numpy as np
from PIL import Image
from PIL.PngImagePlugin import PngInfo

import folder_paths

from ..saving import places
from ..updates import local_version

FORMATS = ["webp", "jpeg", "png"]
EXTENSIONS = {"webp": "webp", "jpeg": "jpg", "png": "png"}


MODEL_FOLDERS = ["checkpoints", "diffusion_models", "unet"]
HASHES = os.path.join(folder_paths.get_user_directory(), "reComfyUI", "hashes.json")


def file_hash(kind, name):
    """First 10 characters of the SHA-256 of a model file, as A1111 writes them. Remembered per file, since reading takes a while."""
    kinds = [kind] if isinstance(kind, str) else kind
    path = next((p for p in (folder_paths.get_full_path(k, name) for k in kinds) if p), None)
    if not path:
        return None
    stat = os.stat(path)
    key = f"{kinds[0]}/{name}/{stat.st_size}/{stat.st_mtime_ns}"
    try:
        with open(HASHES, encoding="utf-8") as f:
            known = json.load(f)
    except (OSError, ValueError):
        known = {}
    if key not in known:
        digest = hashlib.sha256()
        with open(path, "rb") as f:
            for block in iter(lambda: f.read(1 << 20), b""):
                digest.update(block)
        known[key] = digest.hexdigest()[:10]
        try:
            os.makedirs(os.path.dirname(HASHES), exist_ok=True)
            with open(HASHES + ".tmp", "w", encoding="utf-8") as f:
                json.dump(known, f)
            os.replace(HASHES + ".tmp", HASHES)
        except OSError:
            pass  # the hash is still right, only not remembered
    return known[key]


def models_of(prompt, link):
    """Follows the model link of the sampler through LoRA loaders: (model name, hash, [(lora name, hash)], vae name)."""
    loras, model, found = [], None, None
    while isinstance(link, list) and link[0] in prompt:
        node = prompt[link[0]]
        inputs = node.get("inputs", {})
        if node.get("class_type", "").startswith("LoraLoader"):
            loras.append((inputs.get("lora_name"), file_hash("loras", inputs.get("lora_name", ""))))
            link = inputs.get("model")
            continue
        name = inputs.get("ckpt_name") or inputs.get("unet_name")
        if name:
            model, found = name, file_hash(MODEL_FOLDERS, name)
        break
    vae = next((n["inputs"].get("vae_name") for k, n in prompt.items()
                if n.get("class_type") == "VAELoader" and not str(k).startswith("adetailer")), None)  # not a pass's own VAE
    return model, found, loras, vae


def text_of(prompt, link):
    """The text that a CLIPTextEncode node holds, followed through a link like ["node", 0]."""
    node = prompt.get(link[0], {}) if isinstance(link, list) else {}
    text = node.get("inputs", {}).get("text", "")
    return text if isinstance(text, str) else ""


def hires_values(prompt, first, base_size):
    """A1111 keys of the second pass, when the workflow has one."""
    second = (prompt or {}).get("hiresSampler", {}).get("inputs")
    if not second:
        return ""
    step = prompt.get(second["latent_image"][0], {}).get("inputs", {})
    upscaler, base = "Latent", None
    if step.get("pixels"):
        sized = prompt.get(step["pixels"][0], {}).get("inputs", {})
        loader = prompt.get("hiresModel", {}).get("inputs", {})
        upscaler = os.path.splitext(os.path.basename(loader.get("model_name", "")))[0] or "Latent"
        step = sized
    latent = prompt.get(first["latent_image"][0], {}).get("inputs", {}) if isinstance(first.get("latent_image"), list) else {}
    values = ""
    if latent.get("width") and step.get("width"):
        values += f", Hires upscale: {round(step['width'] / latent['width'], 2):g}"
    values += f", Hires steps: {second['steps']}, Hires upscaler: {upscaler}"
    values += f", Denoising strength: {second['denoise']}"
    if second["cfg"] != first["cfg"]:
        values += f", Hires CFG Scale: {second['cfg']}"
    return values


ORDINALS = ["", " 2nd", " 3rd"] + [f" {n}th" for n in range(4, 21)]
MERGE_NAMES = {"none": "None", "merge": "Merge", "merge_invert": "Merge and Invert"}


def quoted(text):
    """A1111 quotes a value that holds a comma, a colon or a quote."""
    text = str(text)
    return json.dumps(text, ensure_ascii=False) if any(c in text for c in ',:"\n') else text


def adetailer_values(prompt, first):
    """A1111 ADetailer keys, one set per ReComfyDetailer pass: "ADetailer model", "ADetailer model 2nd" and so on."""
    passes = [n["inputs"] for n in prompt.values() if n.get("class_type") == "ReComfyDetailer"]
    values = ""
    for n, p in enumerate(passes[:len(ORDINALS)]):
        o = ORDINALS[n]
        keys = [("model", os.path.basename(p["detector"]))]
        if p["positive"] != first.get("positive"):
            keys.append(("prompt", quoted(text_of(prompt, p["positive"]))))
        if p["negative"] != first.get("negative"):
            keys.append(("negative prompt", quoted(text_of(prompt, p["negative"]))))
        keys += [("confidence", p["confidence"])]
        if p["top_k"]:
            keys.append(("mask only top k largest", p["top_k"]))
        keys += [("mask min ratio", p["min_ratio"]), ("mask max ratio", p["max_ratio"])]
        if p["x_offset"] or p["y_offset"]:
            keys += [("x offset", p["x_offset"]), ("y offset", p["y_offset"])]
        keys += [("dilate erode", p["dilate_erode"]), ("mask merge invert", MERGE_NAMES.get(p["merge"], p["merge"])),
                 ("mask blur", p["mask_blur"]), ("denoising strength", p["denoise"]),
                 ("inpaint only masked", p["only_masked"]), ("inpaint padding", p["padding"])]
        if p["width"] and p["height"]:
            keys += [("use inpaint width height", True), ("inpaint width", p["width"]), ("inpaint height", p["height"])]
        if p["steps"] != first.get("steps"):
            keys += [("use separate steps", True), ("steps", p["steps"])]
        if p["cfg"] != first.get("cfg"):
            keys += [("use separate CFG scale", True), ("CFG scale", p["cfg"])]
        if p["model"] != first.get("model"):
            name, _, _, _ = models_of(prompt, p["model"])
            if name:
                keys += [("use separate checkpoint", True), ("checkpoint", quoted(os.path.splitext(os.path.basename(name))[0]))]
        loader = prompt.get(p["vae"][0], {}) if isinstance(p.get("vae"), list) else {}
        if loader.get("class_type") == "VAELoader" and str(p["vae"][0]).startswith("adetailer"):
            keys += [("use separate VAE", True), ("VAE", quoted(os.path.splitext(loader["inputs"]["vae_name"])[0]))]
        if p["sampler_name"] != first.get("sampler_name") or p["scheduler"] != first.get("scheduler"):
            keys += [("use separate sampler", True), ("sampler", p["sampler_name"]), ("scheduler", p["scheduler"])]
        values += "".join(f", ADetailer {k}{o}: {v}" for k, v in keys)
    return values


def parameters(prompt, author=""):
    """The settings as A1111 writes them: prompt, "Negative prompt:" and a line of values.
    At the end: when it was made, who by (the nickname from the settings), and the program ("Version" is the key the
    other interfaces use for theirs, so a reader tells them apart)."""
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
        values = (f"Steps: {s['steps']}, Sampler: {s['sampler_name']}, Schedule type: {s['scheduler']}, "
                  f"CFG scale: {s['cfg']}, Seed: {s['seed']}{size}")
        model, found, loras, vae = models_of(prompt, s.get("model"))
        if found:
            values += f", Model hash: {found}"
        if model:
            values += f", Model: {os.path.splitext(os.path.basename(model))[0]}"
        if vae:
            values += f", VAE: {os.path.splitext(os.path.basename(vae))[0]}"
        if loras:
            hashed = ", ".join(f"{os.path.splitext(os.path.basename(n))[0]}: {h}" for n, h in loras if h)
            if hashed:
                values += f', Lora hashes: "{hashed}"'
        values += hires_values(prompt, s, size)
        values += adetailer_values(prompt, s)
        values += f", Created: {datetime.datetime.now():%Y-%m-%d %H:%M:%S}"
        if author.strip():
            values += f", Author: {quoted(author.strip())}"
        values += f", Version: reComfyUI {local_version() or ''}".rstrip()
        lines.append(values)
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


def target(prefix, kind, keep):
    """Where a run's pictures go, a new folder for every day as in Forge: (folder, subfolder, how the page finds it)."""
    day = time.strftime("%Y-%m-%d")
    output = os.path.realpath(folder_paths.get_output_directory())
    where = {"kind": kind} if kind else {}
    if kind and not keep:
        subfolder = os.path.join("reComfyUI", kind)
        folder = os.path.join(folder_paths.get_temp_directory(), subfolder)
        os.makedirs(folder, exist_ok=True)
        return folder, subfolder, {**where, "type": "temp"}
    if not kind:  # the node used by hand: inside the output folder only
        folder = os.path.realpath(os.path.join(output, prefix, day))
        if folder != output and not folder.startswith(output + os.sep):
            raise ValueError("The folder must be inside ComfyUI's output folder")
        os.makedirs(folder, exist_ok=True)
        return folder, os.path.join(prefix, day), {"type": "output"}
    base, place = places.folder_of(kind), "custom" if places.chosen() else kind
    try:
        os.makedirs(os.path.join(base, day), exist_ok=True)
    except OSError as error:  # such as a drive that is not plugged in: the picture must not be lost
        print(f"[reComfyUI] Cannot save to {base} ({error}), using the usual folder")
        base, place = places.usual(kind), kind
        os.makedirs(os.path.join(base, day), exist_ok=True)
    folder = os.path.realpath(os.path.join(base, day))
    if folder.startswith(output + os.sep):
        return folder, os.path.relpath(folder, output), {**where, "type": "output"}
    return folder, day, {**where, "place": place}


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
                "filename_prefix": ("STRING", {"default": ""}),
                "format": (FORMATS, {"default": "webp"}),
                "quality": ("INT", {"default": 100, "min": 1, "max": 100}),
                "metadata": ("BOOLEAN", {"default": True}),
            },
            # `kind` (txt2img, img2img): the picture goes to the folder of its kind or the user's own one;
            # `keep` off: only into ComfyUI's temporary folder, ready for the Save button.
            "optional": {"author": ("STRING", {"default": ""}), "kind": ("STRING", {"default": ""}),
                         "keep": ("BOOLEAN", {"default": True})},
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"},
        }

    def save(self, images, filename_prefix, format, quality, metadata, author="", kind="", keep=True,
             prompt=None, extra_pnginfo=None):
        folder, subfolder, where = target(filename_prefix, kind if kind in places.KINDS else "", keep)
        text = parameters(prompt, author) if metadata else ""
        results = []
        for tensor in images:
            image = Image.fromarray(np.clip(255.0 * tensor.cpu().numpy(), 0, 255).astype(np.uint8))
            stamp = time.strftime("%Y-%m-%d_%H-%M-%S", time.localtime())
            file, number = f"{stamp}.{EXTENSIONS[format]}", 1
            while os.path.exists(os.path.join(folder, file)):  # two images in the same second
                file, number = f"{stamp}_{number}.{EXTENSIONS[format]}", number + 1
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
            results.append({"filename": file, "subfolder": subfolder.replace(os.sep, "/"), **where})
        # ComfyUI only knows its own folders, so pictures outside them go under a name of our own.
        return {"ui": {"recomfy_images" if "place" in where else "images": results}}
