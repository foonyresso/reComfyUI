// The inpaint block of the base settings: Manual (height and width in pixels, 1024 by default) or Auto (the size
// follows the painted area, see region.js), and the denoise (0.3 by default). The other settings are the same as
// in t2i. The fields are remembered by options.js; this file draws the choice and the defaults.
import { settings } from "../options.js";

const block = document.getElementById("inpaint");
const field = key => block.querySelector(`[data-key="${key}"]`);
const [mode, denoise] = [field("inpaintAuto"), field("inpaintDenoise")];
const out = block.querySelector("output");

export const INPAINT_DENOISE = 0.3;

function sync() {
  const auto = mode.value === "auto";
  for (const button of block.querySelectorAll("[data-set]"))
    button.setAttribute("aria-pressed", field(button.dataset.set).value === button.dataset.value);
  block.querySelector(".inpaint-dims").hidden = auto;
  block.querySelector(".inpaint-note").hidden = !auto;
  out.textContent = (Number(denoise.value) || INPAINT_DENOISE).toFixed(2);
}

for (const button of block.querySelectorAll("[data-set]")) button.addEventListener("click", () => {
  field(button.dataset.set).value = button.dataset.value;
  field(button.dataset.set).dispatchEvent(new Event("input", { bubbles: true }));
});
mode.addEventListener("input", sync);
denoise.addEventListener("input", sync);

// After options.js has restored the fields. A slider with nothing saved shows its default.
setTimeout(() => {
  if (!settings().inpaintDenoise) denoise.value = INPAINT_DENOISE;
  sync();
});
