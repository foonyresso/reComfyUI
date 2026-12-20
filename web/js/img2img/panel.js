// The i2i block of the base settings: resize (to a size / by a factor), what to do with the edges, denoise.
// It shows only in i2i (css/img2img.css). The fields are remembered by options.js; this file only greys and hides.
import { clamp } from "./plan.js";

const block = document.getElementById("i2i");
const field = key => block.querySelector(`[data-key="${key}"]`);
const [resize, scale, fill, feather, denoise] = ["i2iResize", "i2iScale", "i2iFill", "i2iFeather", "i2iDenoise"].map(field);

function sync() {
  const by = resize.value === "by", filling = fill.value === "fill";
  scale.closest("label").hidden = !by;
  feather.closest("label").hidden = !filling;
  // Filling edges repaints only the new edges, at full strength, so the denoise has nothing to say.
  denoise.disabled = filling;
  denoise.closest("label").title = filling ? denoise.dataset.fillHint : "";
  // The size picker belongs to "Resize to"; css/size.css hides it for "Resize by".
  document.body.dataset.i2iResize = by ? "by" : "to";
}

// A factor outside 0.5 – 4 is brought back when the field is left.
for (const [input, low, high] of [[scale, 0.5, 4], [denoise, 0.01, 1]])
  input.addEventListener("change", () => {
    if (input.value === "") return;
    input.value = clamp(Number(input.value), low, high);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
feather.addEventListener("change", () => {
  if (feather.value === "") return;
  feather.value = clamp(Math.round(Number(feather.value)), 0, 512);
  feather.dispatchEvent(new Event("input", { bubbles: true }));
});

for (const input of [resize, fill]) input.addEventListener("input", sync);
setTimeout(sync); // after options.js has restored the fields
