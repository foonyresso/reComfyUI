"""Tells the page what an ADetailer pass is doing, so it can keep the whole picture on screen, frame what was
found (score and kind) and lay the live preview of the repainted part over its place."""
import base64
import io
import os

import numpy as np
from PIL import Image

try:
    from server import PromptServer
except ImportError:  # outside ComfyUI (tests)
    PromptServer = None

EVENT = "recomfy.adetailer"


def picture_data(picture):
    """The picture as a JPEG data address, small enough to send every time it changes."""
    image = Image.fromarray(np.clip(picture[0, :, :, :3].cpu().numpy() * 255, 0, 255).astype(np.uint8))
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def send(data):
    server = PromptServer and PromptServer.instance
    if server and server.client_id:
        server.send_sync(EVENT, data, server.client_id)


def kind(detector):
    """"face" for bbox/face_yolov8s.pt."""
    return os.path.basename(detector).split("_")[0].split(".")[0]


def start(picture, found, detector):
    h, w = picture.shape[1:3]
    send({"step": "start", "image": picture_data(picture), "width": w, "height": h, "label": kind(detector),
          "boxes": [{"box": [round(v, 1) for v in box], "score": round(score, 2)} for box, score, _ in found]})


def crop(region, total):
    send({"step": "crop", "region": list(region), "total": total})


def update(picture):
    send({"step": "update", "image": picture_data(picture)})
