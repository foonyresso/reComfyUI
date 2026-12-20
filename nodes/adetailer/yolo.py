"""YOLOv8 detection and segmentation models (the .pt files ADetailer uses), run with plain torch.

The files are pickled ultralytics models. Instead of installing ultralytics, the unpickler below maps its
classes to the small modules in this file, which have the same attributes and the forward pass. Everything
else a file may name is refused or replaced by an empty object, so loading cannot run foreign code.
"""
import math
import os
import pickle
import types

import torch
import torch.nn as nn
import torch.nn.functional as F


class Conv(nn.Module):
    def forward(self, x):
        x = self.conv(x)
        if hasattr(self, "bn"):
            x = self.bn(x)
        return self.act(x)


class Bottleneck(nn.Module):
    def forward(self, x):
        y = self.cv2(self.cv1(x))
        return x + y if self.add else y


class C2f(nn.Module):
    def forward(self, x):
        y = list(self.cv1(x).chunk(2, 1))
        y.extend(m(y[-1]) for m in self.m)
        return self.cv2(torch.cat(y, 1))


class SPPF(nn.Module):
    def forward(self, x):
        x = self.cv1(x)
        y1 = self.m(x)
        y2 = self.m(y1)
        return self.cv2(torch.cat((x, y1, y2, self.m(y2)), 1))


class Concat(nn.Module):
    def forward(self, x):
        return torch.cat(x, self.d)


class DFL(nn.Module):
    def forward(self, x):
        b, _, a = x.shape
        return self.conv(x.view(b, 4, self.c1, a).transpose(2, 1).softmax(1)).view(b, 4, a)


class Proto(nn.Module):
    def forward(self, x):
        return self.cv3(self.cv2(self.upsample(self.cv1(x))))


def make_anchors(feats, strides, offset=0.5):
    points, stride_list = [], []
    for feat, stride in zip(feats, strides):
        _, _, h, w = feat.shape
        sx = torch.arange(w, device=feat.device, dtype=feat.dtype) + offset
        sy = torch.arange(h, device=feat.device, dtype=feat.dtype) + offset
        yy, xx = torch.meshgrid(sy, sx, indexing="ij")
        points.append(torch.stack((xx, yy), -1).view(-1, 2))
        stride_list.append(torch.full((h * w, 1), float(stride), dtype=feat.dtype, device=feat.device))
    return torch.cat(points), torch.cat(stride_list)


class Detect(nn.Module):
    def heads(self, x):
        return [torch.cat((self.cv2[i](x[i]), self.cv3[i](x[i])), 1) for i in range(self.nl)]

    def decode(self, x):
        b = x[0].shape[0]
        anchors, strides = make_anchors(x, self.stride)
        flat = torch.cat([xi.view(b, self.no, -1) for xi in x], 2)
        box, cls = flat.split((self.reg_max * 4, self.nc), 1)
        lt, rb = self.dfl(box).chunk(2, 1)
        anchors = anchors.transpose(0, 1).unsqueeze(0)
        x1y1, x2y2 = anchors - lt, anchors + rb
        boxes = torch.cat(((x1y1 + x2y2) / 2, x2y2 - x1y1), 1) * strides.transpose(0, 1)
        return torch.cat((boxes, cls.sigmoid()), 1)

    def forward(self, x):
        return self.decode(self.heads(x))


class Segment(Detect):
    def forward(self, x):
        p = self.proto(x[0])
        b = p.shape[0]
        mc = torch.cat([self.cv4[i](x[i]).view(b, self.nm, -1) for i in range(self.nl)], 2)
        return torch.cat((self.decode(self.heads(x)), mc), 1), p


class DetectionModel(nn.Module):
    def forward(self, x):
        y = []
        for m in self.model:
            if m.f != -1:
                x = y[m.f] if isinstance(m.f, int) else [x if j == -1 else y[j] for j in m.f]
            x = m(x)
            y.append(x if m.i in self.save else None)
        return x


SegmentationModel = DetectionModel


class Ignored:
    """Stands for anything in the file that is not needed to run the model (training settings and such)."""
    def __init__(self, *args, **kwargs):
        pass

    def __setstate__(self, state):
        pass

    def __call__(self, *args, **kwargs):
        return self


OURS = {cls.__name__: cls for cls in (Conv, Bottleneck, C2f, SPPF, Concat, DFL, Proto, Detect, Segment,
                                      DetectionModel, SegmentationModel)}
OURS["SegmentationModel"] = DetectionModel
NUMPY = {"_reconstruct", "scalar", "dtype", "ndarray"}
BUILTINS = {"set", "frozenset", "slice", "complex", "range", "bytearray"}


class Unsupported(Exception):
    pass


class Unpickler(pickle.Unpickler):
    def find_class(self, module, name):
        if module.startswith("ultralytics"):
            if name in OURS:
                return OURS[name]
            if module.startswith("ultralytics.nn"):
                raise Unsupported(name)  # a layer this file cannot run, such as the ones of YOLOv9
            return Ignored
        if module.startswith("torch.nn.modules") or module == "torch.nn.parameter":
            found = super().find_class(module, name)
            if isinstance(found, type) and issubclass(found, (nn.Module, nn.Parameter)):
                return found
            raise pickle.UnpicklingError(f"refused: {module}.{name}")
        if module == "collections" and name == "OrderedDict":
            return super().find_class(module, name)
        if module == "torch._utils" and name.startswith("_rebuild"):
            return super().find_class(module, name)
        if module == "torch":
            found = getattr(torch, name, None)
            if isinstance(found, (type, torch.dtype)):
                return found
        if module.split(".")[0] == "numpy" and name in NUMPY:
            return super().find_class(module, name)
        if module == "builtins" and name in BUILTINS:
            return super().find_class(module, name)
        if module in ("builtins", "torch", "os", "subprocess", "sys", "posix", "nt", "shutil", "importlib"):
            raise pickle.UnpicklingError(f"refused: {module}.{name}")
        return Ignored


PICKLE = types.SimpleNamespace(Unpickler=Unpickler, load=pickle.load, __name__="recomfy_yolo_pickle")

_cache = {}


def load(path, device):
    """The model of a .pt file, ready to run, kept while the file does not change."""
    key = (path, os.path.getmtime(path))
    model = _cache.get(key)
    if model is None:
        try:
            data = torch.load(path, map_location="cpu", pickle_module=PICKLE, weights_only=False)
        except Unsupported as e:
            raise RuntimeError(f"{os.path.basename(path)}: this detector type is not supported yet ({e}). "
                               "YOLOv8 models work.") from None
        model = (data.get("ema") or data.get("model")) if isinstance(data, dict) else data
        if not isinstance(model, DetectionModel):
            raise RuntimeError(f"{os.path.basename(path)} is not a YOLOv8 detection model.")
        for m in model.modules():  # attributes newer torch versions expect on old pickled layers
            if isinstance(m, nn.Upsample) and not hasattr(m, "recompute_scale_factor"):
                m.recompute_scale_factor = None
        model = model.float().eval()
        _cache.clear()
        _cache[key] = model
    return model.to(device)


def nms(boxes, scores, iou):
    try:
        import torchvision
        return torchvision.ops.nms(boxes, scores, iou)
    except Exception:
        order = scores.argsort(descending=True)
        keep = []
        while order.numel():
            i = order[0]
            keep.append(i)
            if order.numel() == 1:
                break
            rest = order[1:]
            x1 = torch.maximum(boxes[i, 0], boxes[rest, 0]); y1 = torch.maximum(boxes[i, 1], boxes[rest, 1])
            x2 = torch.minimum(boxes[i, 2], boxes[rest, 2]); y2 = torch.minimum(boxes[i, 3], boxes[rest, 3])
            inter = (x2 - x1).clamp(min=0) * (y2 - y1).clamp(min=0)
            area = lambda b: (b[..., 2] - b[..., 0]) * (b[..., 3] - b[..., 1])
            order = rest[inter / (area(boxes[i]) + area(boxes[rest]) - inter) <= iou]
        return torch.stack(keep) if keep else torch.zeros(0, dtype=torch.long)


@torch.no_grad()
def detect(model, image, confidence, size=640, iou=0.7):
    """Finds objects in one image (H, W, 3 floats 0..1). Returns [(x1, y1, x2, y2), score, mask or None]."""
    device = next(model.parameters()).device
    h, w = image.shape[:2]
    ratio = size / max(h, w)
    nh, nw = round(h * ratio), round(w * ratio)
    ph, pw = math.ceil(nh / 32) * 32, math.ceil(nw / 32) * 32
    top, left = (ph - nh) // 2, (pw - nw) // 2
    x = image.to(device, torch.float32).permute(2, 0, 1).unsqueeze(0)
    x = F.interpolate(x, size=(nh, nw), mode="bilinear", align_corners=False, antialias=True)
    x = F.pad(x, (left, pw - nw - left, top, ph - nh - top), value=114 / 255)
    out = model(x)
    protos = None
    if isinstance(out, tuple):
        out, protos = out
    head = model.model[-1]
    pred = out[0].transpose(0, 1)  # anchors × (4 + classes [+ mask coefficients])
    scores, _ = pred[:, 4:4 + head.nc].max(1)
    pred, scores = pred[scores > confidence], scores[scores > confidence]
    if not len(pred):
        return []
    xy, wh = pred[:, :2], pred[:, 2:4]
    boxes = torch.cat((xy - wh / 2, xy + wh / 2), 1)
    keep = nms(boxes, scores, iou)[:300]
    boxes, scores, pred = boxes[keep], scores[keep], pred[keep]
    masks = None
    if protos is not None:
        c, mh, mw = protos.shape[1:]
        masks = (pred[:, 4 + head.nc:] @ protos[0].view(c, -1)).view(-1, mh, mw)
        masks = F.interpolate(masks[None], size=(ph, pw), mode="bilinear", align_corners=False)[0]
        rows = torch.arange(ph, device=device)[None, :, None]
        cols = torch.arange(pw, device=device)[None, None, :]
        b = boxes[:, :, None, None]
        inside = (cols >= b[:, 0]) & (cols < b[:, 2]) & (rows >= b[:, 1]) & (rows < b[:, 3])
        masks = (masks > 0) & inside  # sigmoid(m) > 0.5
        masks = masks[:, top:top + nh, left:left + nw].float()
        masks = F.interpolate(masks[None], size=(h, w), mode="bilinear", align_corners=False)[0] > 0.5
    boxes = boxes - torch.tensor([left, top, left, top], device=device)
    boxes = boxes / ratio
    boxes[:, 0::2] = boxes[:, 0::2].clamp(0, w)
    boxes[:, 1::2] = boxes[:, 1::2].clamp(0, h)
    return [(tuple(float(v) for v in boxes[i].tolist()), float(scores[i]),
             masks[i].cpu() if masks is not None else None) for i in range(len(boxes))]
