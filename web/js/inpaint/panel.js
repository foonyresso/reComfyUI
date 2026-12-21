// The inpaint block of the base settings: Manual (height and width in pixels, 1024 by default) or Auto (the size
// follows the painted area, see region.js), and the denoise (0.3 by default). The other settings are the same as
// in t2i. The fields are remembered by options.js; this file draws the choice and the defaults.
import { settings } from "../options.js";
import { region, grow } from "./region.js";
import { t } from "../lang/index.js";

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
  out.textContent = (Number(denoise.value) || INPAINT_DENOISE).toFixed(2);
}

// What the run will do with what is painted: the area, the size it is drawn at. Shown while the user paints.
const info = block.querySelector(".inpaint-info");
let area = null; // { box, width, height } from the editor
function plan() {
  if (!area?.box) {
    info.textContent = t("Зафарбуй кісточкою те, що треба перемалювати");
    return dispatchEvent(new CustomEvent("recomfy:inpaint-plan", { detail: null }));
  }
  const feather = Math.max(0, Number(field("inpaintFeather").value === "" ? 32 : field("inpaintFeather").value) || 0);
  const image = { width: area.width, height: area.height };
  const box = grow(area.box, feather, image);
  const run = region(box, image, { auto: mode.value === "auto", width: field("inpaintWidth").value, height: field("inpaintHeight").value });
  info.textContent = `${run.crop.w}×${run.crop.h} → ${run.width}×${run.height} (×${run.scale.toFixed(2)})`;
  dispatchEvent(new CustomEvent("recomfy:inpaint-plan", { detail: { crop: run.crop, width: area.width, height: area.height } }));
}
addEventListener("recomfy:inpaint-area", event => { area = event.detail; plan(); });
for (const key of ["inpaintAuto", "inpaintWidth", "inpaintHeight", "inpaintFeather"]) field(key).addEventListener("input", plan);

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
  plan();
});
