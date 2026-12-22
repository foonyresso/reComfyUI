"""Which workflows the friend may run (guest/rules.py). `python tests/guest.py`, needs nothing but Python."""
import importlib.util
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("rules", os.path.join(ROOT, "guest", "rules.py"))
rules = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rules)


def node(type, /, **inputs):
    return {"1": {"class_type": type, "inputs": inputs}}


def refused(prompt):
    try:
        rules.check(prompt)
    except rules.Refused:
        return True
    return False


for bad in (
    None, [], {}, {"1": "x"}, {"1": {"class_type": ["LoadImage"], "inputs": {}}}, {"../1": node("PreviewImage")["1"]},
    node("SaveImage", images=["1", 0]),
    node("LoadImage", image="mine.png"),
    node("LoadImage", image="reComfyUI/guest/recomfy-i2i-full.png [output]"),
    node("LoadImage", image="reComfyUI/recomfy-i2i-source.png"),
    node("LoadImage", image=["1", 0]),
    node("EmptyLatentImage", width=1024, height=1024, batch_size=64),
    node("ImageScale", width=8192, height=8192),
    node("KSampler", steps=100000), node("KSampler", steps=True), node("KSampler", cfg=float("nan")),
    node("KSampler", other=1),
):
    assert refused(bad), bad

save, keep = rules.check(node("ReComfySave", filename_prefix="../..", kind="other", keep=True))
assert keep and save["1"]["inputs"] == {"filename_prefix": "", "kind": "txt2img", "keep": False}
assert rules.check(node("ReComfySave", kind="inpaint", keep=False))[1] is False
rules.check(node("LoadImage", image="reComfyUI/guest/recomfy-i2i-mask.png"))
rules.check(node("KSampler", steps=8, cfg=1.4, seed=2 ** 48, latent_image=["1", 0]))
print("guest: ok")
