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
