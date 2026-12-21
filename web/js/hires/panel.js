// The Hires fix panel: fills the upscaler list from ComfyUI and greys the fields while it is off.
import { options } from "../workflow.js";
import { LATENT, finalSize } from "./graph.js";

const panel = document.getElementById("panel-hires");
const on = panel.querySelector('[data-key="hiresOn"]');
const fields = panel.querySelector("fieldset");
const select = panel.querySelector('[data-key="hiresUpscaler"]');

// In i2i the picture keeps the size that the i2i settings give, so the upscaler is off and greyed.
const note = document.getElementById("hires-i2i");
const sync = () => {
  const i2i = document.body.dataset.mode !== "t2i";
  on.disabled = i2i;
  fields.disabled = i2i || !on.checked;
  note.hidden = !i2i;
};
on.addEventListener("input", sync);
addEventListener("recomfy:mode", sync);

options("UpscaleModelLoader", "model_name").then(names => {
  select.append(...names.map(name => new Option(name)));
  select.value = JSON.parse(localStorage.recomfySettings ?? "{}").hiresUpscaler || LATENT;
}).catch(() => {});
setTimeout(sync); // after options.js has restored the switch

// The size of the final image, from the base size and the upscale.
const final = document.getElementById("hires-final");
const value = key => Number(document.querySelector(`[data-key="${key}"]`).value);
function showFinal() {
  const own = { hiresOn: true, hiresScale: panel.querySelector('[data-key="hiresScale"]').value };
  const size = finalSize(own, value("width") || 1024, value("height") || 1024);
  final.textContent = `${size.width}×${size.height}`;
}
for (const key of ["width", "height", "hiresScale"])
  document.querySelector(`[data-key="${key}"]`).addEventListener("input", showFinal);
setTimeout(showFinal);
