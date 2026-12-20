"""ReComfyDetailer: one ADetailer pass. Finds faces, hands or people, then repaints each one at a larger size
and puts it back, as A1111's "inpaint only masked" does. The page chains one node per pass."""
import os

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image, ImageFilter

import comfy.model_management
import comfy.samplers
import folder_paths
import nodes

from . import yolo

FOLDER = "ultralytics"
MERGE = ["none", "merge", "merge_invert"]


def register_folder():
    """Detector models live in models/ultralytics (bbox/ and segm/ inside), as ADetailer and other tools keep them."""
    path = os.path.join(folder_paths.models_dir, FOLDER)
    if FOLDER in folder_paths.folder_names_and_paths:
        folder_paths.add_model_folder_path(FOLDER, path)
    else:
        folder_paths.folder_names_and_paths[FOLDER] = ([path], {".pt"})


register_folder()


def detectors():
    return [n for n in folder_paths.get_filename_list(FOLDER) if n.lower().endswith(".pt")]


def masks_of(image, found, h, w):
    """One float mask (H, W) per detection: the segment when the model gives one, otherwise the box."""
    out = []
    for (x1, y1, x2, y2), _, segment in found:
        if segment is not None:
            out.append(segment.float())
            continue
        mask = torch.zeros(h, w)
        mask[int(y1):int(np.ceil(y2)), int(x1):int(np.ceil(x2))] = 1
        out.append(mask)
    return out


def shift(mask, dx, dy):
    """Moves a mask right by dx and up by dy pixels, as ADetailer's offsets do."""
    if dx == 0 and dy == 0:
        return mask
    out = torch.zeros_like(mask)
    h, w = mask.shape
    sy, sx = -dy, dx
    src = mask[max(0, -sy):h - max(0, sy), max(0, -sx):w - max(0, sx)]
    out[max(0, sy):max(0, sy) + src.shape[0], max(0, sx):max(0, sx) + src.shape[1]] = src
    return out


def grow(mask, amount):
    """Dilates (amount > 0) or erodes (amount < 0) with a square of that size."""
    k = abs(int(amount))
    if k < 2:
        return mask
    m = mask[None, None]
    pad = (k // 2, k - 1 - k // 2, k // 2, k - 1 - k // 2)
    if amount > 0:
        return F.max_pool2d(F.pad(m, pad, value=0), k, stride=1)[0, 0]
    return -F.max_pool2d(F.pad(-m, pad, value=-1), k, stride=1)[0, 0]


def blur(mask, radius):
    if radius <= 0:
        return mask
    picture = Image.fromarray((mask.numpy() * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    return torch.from_numpy(np.asarray(picture).astype(np.float32) / 255)


def crop_region(mask, padding, target_w, target_h):
    """The box around the mask, `padding` larger, then widened to the shape of the target size (A1111's way)."""
    h, w = mask.shape
    ys, xs = torch.nonzero(mask > 0, as_tuple=True)
    x1, y1 = max(0, int(xs.min()) - padding), max(0, int(ys.min()) - padding)
    x2, y2 = min(w, int(xs.max()) + 1 + padding), min(h, int(ys.max()) + 1 + padding)
    ratio = target_w / target_h
    cw, ch = x2 - x1, y2 - y1
    if cw / ch < ratio:
        grow_w = round(ch * ratio) - cw
        x1 -= grow_w // 2
        x2 += grow_w - grow_w // 2
        if x1 < 0:
            x2, x1 = x2 - x1, 0
        if x2 > w:
            x1, x2 = max(0, x1 - (x2 - w)), w
    else:
        grow_h = round(cw / ratio) - ch
        y1 -= grow_h // 2
        y2 += grow_h - grow_h // 2
        if y1 < 0:
            y2, y1 = y2 - y1, 0
        if y2 > h:
            y1, y2 = max(0, y1 - (y2 - h)), h
    return x1, y1, x2, y2


def first_step(steps, denoise):
    """A1111 runs only the last `steps * denoise` steps (plus one). ComfyUI's own denoise would run all of them."""
    return max(0, steps - int(min(denoise, 0.999) * steps) - 1)


def resize(pixels, w, h):
    """(1, H, W, C) to (1, h, w, C)."""
    return F.interpolate(pixels.movedim(-1, 1), size=(h, w), mode="bicubic", align_corners=False, antialias=True).movedim(1, -1).clamp(0, 1)


class ReComfyDetailer:
    CATEGORY = "reComfyUI"
    FUNCTION = "run"
    RETURN_TYPES = ("IMAGE",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "image": ("IMAGE",),
            "model": ("MODEL",),
            "vae": ("VAE",),
            "positive": ("CONDITIONING",),
            "negative": ("CONDITIONING",),
            "detector": (detectors(),),
            "confidence": ("FLOAT", {"default": 0.3, "min": 0.0, "max": 1.0, "step": 0.01}),
            "top_k": ("INT", {"default": 0, "min": 0, "max": 100, "tooltip": "Only the k largest; 0 keeps all"}),
            "min_ratio": ("FLOAT", {"default": 0.0, "min": 0.0, "max": 1.0, "step": 0.001}),
            "max_ratio": ("FLOAT", {"default": 1.0, "min": 0.0, "max": 1.0, "step": 0.001}),
            "x_offset": ("INT", {"default": 0, "min": -512, "max": 512}),
            "y_offset": ("INT", {"default": 0, "min": -512, "max": 512}),
            "dilate_erode": ("INT", {"default": 4, "min": -128, "max": 128}),
            "merge": (MERGE,),
            "mask_blur": ("INT", {"default": 4, "min": 0, "max": 64}),
            "denoise": ("FLOAT", {"default": 0.4, "min": 0.0, "max": 1.0, "step": 0.01}),
            "only_masked": ("BOOLEAN", {"default": True}),
            "padding": ("INT", {"default": 32, "min": 0, "max": 256}),
            "width": ("INT", {"default": 0, "min": 0, "max": 4096, "tooltip": "0 = the size of the image"}),
            "height": ("INT", {"default": 0, "min": 0, "max": 4096}),
            "seed": ("INT", {"default": 0, "min": 0, "max": 0xffffffffffffffff}),
            "steps": ("INT", {"default": 28, "min": 1, "max": 150}),
            "cfg": ("FLOAT", {"default": 7.0, "min": 0.0, "max": 30.0, "step": 0.1}),
            "sampler_name": (comfy.samplers.KSampler.SAMPLERS,),
            "scheduler": (comfy.samplers.KSampler.SCHEDULERS,),
        }}

    def run(self, image, model, vae, positive, negative, detector, confidence, top_k, min_ratio, max_ratio,
            x_offset, y_offset, dilate_erode, merge, mask_blur, denoise, only_masked, padding, width, height,
            seed, steps, cfg, sampler_name, scheduler):
        path = folder_paths.get_full_path_or_raise(FOLDER, detector)
        finder = yolo.load(path, comfy.model_management.get_torch_device())
        results = []
        for picture in image:
            picture = picture[None]
            h, w = picture.shape[1:3]
            found = yolo.detect(finder, picture[0, :, :, :3], confidence)
            area = lambda f: (f[0][2] - f[0][0]) * (f[0][3] - f[0][1])
            found = [f for f in found if min_ratio <= area(f) / (w * h) <= max_ratio]
            if top_k > 0:
                found = sorted(found, key=area, reverse=True)[:top_k]
            found.sort(key=lambda f: f[0][0])  # left to right, as ADetailer does by default
            masks = [grow(shift(m, x_offset, y_offset), dilate_erode) for m in masks_of(picture, found, h, w)]
            masks = [m for m in masks if m.max() > 0]
            if masks and merge != "none":
                union = torch.stack(masks).amax(0)
                masks = [1 - union if merge == "merge_invert" else union]
            print(f"[reComfyUI] ADetailer {detector}: {len(found)} found")
            for i, mask in enumerate(masks):
                comfy.model_management.throw_exception_if_processing_interrupted()
                picture = self.repaint(picture, mask, model, vae, positive, negative, mask_blur, denoise, only_masked,
                                       padding, width or w, height or h, seed + i, steps, cfg, sampler_name, scheduler)
            results.append(picture)
        return (torch.cat(results),)

    def repaint(self, picture, mask, model, vae, positive, negative, mask_blur, denoise, only_masked, padding,
                target_w, target_h, seed, steps, cfg, sampler_name, scheduler):
        if denoise <= 0:
            return picture
        h, w = picture.shape[1:3]
        soft = blur(mask, mask_blur)
        if only_masked:
            x1, y1, x2, y2 = crop_region(mask, padding + mask_blur, target_w, target_h)
            tw, th = target_w, target_h
        else:
            x1, y1, x2, y2 = 0, 0, w, h
            tw, th = w, h
        tw, th = max(64, round(tw / 16) * 16), max(64, round(th / 16) * 16)
        part = resize(picture[:, y1:y2, x1:x2, :3], tw, th)
        part_mask = F.interpolate(soft[y1:y2, x1:x2][None, None], size=(th, tw), mode="bilinear", align_corners=False)
        latent = nodes.VAEEncode().encode(vae, part)[0]
        latent["noise_mask"] = part_mask
        latent = nodes.common_ksampler(model, seed, steps, cfg, sampler_name, scheduler, positive, negative, latent,
                                       start_step=first_step(steps, denoise))[0]
        latent.pop("noise_mask", None)
        done = nodes.VAEDecode().decode(vae, latent)[0][:1].to(picture.device, picture.dtype)
        done = resize(done, x2 - x1, y2 - y1)
        out = picture.clone()
        alpha = soft[y1:y2, x1:x2][None, :, :, None].to(picture.device, picture.dtype)
        out[:, y1:y2, x1:x2, :3] = done * alpha + picture[:, y1:y2, x1:x2, :3] * (1 - alpha)
        return out
