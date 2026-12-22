// The Hires fix panel: fills the upscaler list from ComfyUI and greys the fields while it is off.
import { options } from "../workflow.js";
import { LATENT, finalSize } from "./graph.js";
import { settings } from "../options.js";
import { addReset } from "../reset/button.js";
import { setKeys } from "../reset/fields.js";
import { HIRES, hiresFor } from "../reset/values.js";

const panel = document.getElementById("panel-hires");
const on = panel.querySelector('[data-key="hiresOn"]');
const fields = panel.querySelector("fieldset");
const select = panel.querySelector('[data-key="hiresUpscaler"]');

const sync = () => { fields.disabled = !on.checked; };
on.addEventListener("input", sync);

const upscalers = options("UpscaleModelLoader", "model_name").catch(() => null); // null: ComfyUI did not answer
upscalers.then(names => {
  if (!names) return;
  select.append(...names.map(name => new Option(name)));
  const { hiresUpscaler = LATENT, hiresDenoise } = settings();
  // The default upscaler is not on every computer (or lies in a subfolder).
  if (hiresUpscaler === HIRES.hiresUpscaler && !names.includes(hiresUpscaler)) {
    const fit = hiresFor(names);
    setKeys({ hiresUpscaler: fit.hiresUpscaler, hiresDenoise: hiresDenoise === HIRES.hiresDenoise ? fit.hiresDenoise : hiresDenoise });
  } else select.value = hiresUpscaler || LATENT;
});
addReset(panel.querySelector("h2"), "Повернути типові налаштування Hires fix.", async () => setKeys(hiresFor(await upscalers ?? [])));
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
