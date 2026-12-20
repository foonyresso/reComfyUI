// The i2i block of the base settings: Resize to / by, the factor with the size it gives, denoise, what to do with the edges.
// It shows only in i2i (css/img2img.css). The fields are remembered by options.js; this file only draws the choices.
import { clamp, plan } from "./plan.js";
import { settings } from "../options.js";

const block = document.getElementById("i2i");
const image = document.getElementById("image");
const field = key => block.querySelector(`[data-key="${key}"]`);
const [resize, scale, fill, feather, denoise] = ["i2iResize", "i2iScale", "i2iFill", "i2iFeather", "i2iDenoise"].map(field);
const sizeOut = document.getElementById("i2i-size");
const denoiseOut = denoise.parentElement.querySelector("output");

const factor = () => clamp(Number(scale.value) || 1, 0.5, 4);
const strength = () => clamp(Number(denoise.value) || 0.6, 0.01, 1);

function sync() {
  const by = resize.value === "by", filling = fill.value === "fill";
  for (const button of block.querySelectorAll("[data-set]"))
    button.setAttribute("aria-pressed", field(button.dataset.set).value === button.dataset.value);
  block.querySelector(".i2i-scale").hidden = !by;
  feather.parentElement.hidden = !filling;
  // Filling edges repaints only the new edges, at full strength, so the denoise is not offered.
  block.querySelector(".i2i-denoise").hidden = filling;
  denoiseOut.textContent = strength().toFixed(2);
  // The size the factor gives for the picture on screen.
  const [w, h] = [image.naturalWidth, image.naturalHeight];
  const result = by && !image.hidden && w ? plan({ width: w, height: h }, { by, scale: factor(), fill: filling }) : null;
  sizeOut.textContent = `×${factor().toFixed(1)}${result ? ` → ${result.width}×${result.height}` : ""}`;
  // The size picker belongs to "Resize to"; css/size.css hides it for "Resize by".
  document.body.dataset.i2iResize = by ? "by" : "to";
}

for (const button of block.querySelectorAll("[data-set]")) button.addEventListener("click", () => {
  const input = field(button.dataset.set);
  input.value = button.dataset.value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
for (const input of [resize, fill, scale, denoise, feather]) input.addEventListener("input", sync);
image.addEventListener("load", sync);
feather.addEventListener("change", () => {
  if (feather.value === "") return;
  feather.value = clamp(Math.round(Number(feather.value)), 0, 512);
  feather.dispatchEvent(new Event("input", { bubbles: true }));
});

// After options.js has restored the fields. A slider with nothing saved shows its default.
setTimeout(() => {
  if (!settings().i2iScale) scale.value = 1;
  if (!settings().i2iDenoise) denoise.value = 0.6;
  sync();
});
