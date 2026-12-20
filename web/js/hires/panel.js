// The Hires fix panel: fills the upscaler list from ComfyUI and greys the fields while it is off.
import { options } from "../workflow.js";
import { LATENT } from "./graph.js";

const panel = document.getElementById("panel-hires");
const on = panel.querySelector('[data-key="hiresOn"]');
const fields = panel.querySelector("fieldset");
const select = panel.querySelector('[data-key="hiresUpscaler"]');

const sync = () => { fields.disabled = !on.checked; };
on.addEventListener("input", sync);

options("UpscaleModelLoader", "model_name").then(names => {
  select.append(...names.map(name => new Option(name)));
  select.value = JSON.parse(localStorage.recomfySettings ?? "{}").hiresUpscaler || LATENT;
}).catch(() => {});
setTimeout(sync); // after options.js has restored the switch

// The size of the final image, from the base size and the upscale.
const final = document.getElementById("hires-final");
const value = key => Number(document.querySelector(`[data-key="${key}"]`).value);
const round8 = n => Math.max(8, Math.round(n / 8) * 8);
function showFinal() {
  const scale = Math.min(4, Math.max(1, Number(panel.querySelector('[data-key="hiresScale"]').value) || 2));
  final.textContent = `${round8((value("width") || 1024) * scale)}×${round8((value("height") || 1024) * scale)}`;
}
for (const key of ["width", "height", "hiresScale"])
  document.querySelector(`[data-key="${key}"]`).addEventListener("input", showFinal);
setTimeout(showFinal);
