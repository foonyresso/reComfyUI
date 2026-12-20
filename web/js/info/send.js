// "Send to the generator": puts the prompt and the settings of an image where the user types them.
import { setPrompt } from "../prompt/editor.js";
import { applyPasses } from "../adetailer/state.js";
import { pull } from "./pull.js";
import { showMissing } from "./missing.js";
import { t } from "../lang/index.js";

// Other interfaces name samplers and schedulers their own way ("Euler a", "DPM++ 2M", "Karras").
const ALIAS = { "Euler a": "euler_ancestral", "DPM++ 2M Karras": "dpmpp_2m", "DPM++ SDE Karras": "dpmpp_sde", "DPM++ 2M SDE Karras": "dpmpp_2m_sde",
  "DPM++ 2S a": "dpmpp_2s_ancestral", "DPM2 a": "dpm_2_ancestral", "DPM2": "dpm_2", "UniPC": "uni_pc", "Automatic": "" };
const flat = name => String(name).toLowerCase().replace(/\+\+/g, "pp").replace(/[^a-z0-9]+/g, "");
const ALIAS_FLAT = Object.fromEntries(Object.entries(ALIAS).map(([k, v]) => [flat(k), v]));

// Sets a list field. A name this list lacks (also one switched off in the settings) is added to it, so that it is not lost.
function setChoice(field, value) {
  const names = [...field.options].map(o => o.value);
  const wanted = String(value);
  const found = names.find(n => n === wanted) ?? names.find(n => n && flat(n) === flat(wanted))
    ?? names.find(n => n && n === ALIAS_FLAT[flat(wanted)]);
  if (found !== undefined) { field.value = found; return; }
  const name = ALIAS_FLAT[flat(wanted)] ?? wanted;
  if (name && !names.includes(name)) field.append(new Option(name));
  field.value = name;
}

const FIELDS = ["sampler", "scheduler", "steps", "cfg", "width", "height", "seed", "negative", "hiresOn", "hiresUpscaler", "hiresScale", "hiresSteps", "hiresDenoise", "hiresCfg"];

// `parts` has the shape of the record: { positive?, negative?, settings?, pull? }. What is missing is left as it is.
// `pull` is a list of model files to take into the Models tab's set; the ones this computer lacks go to missing.js.
// Returns a line to tell the user, or "".
export async function sendToGenerator(parts) {
  const values = { ...parts.settings, negative: parts.negative };
  for (const key of FIELDS) {
    const field = document.querySelector(`[data-key="${key}"]`);
    if (!field || values[key] === undefined) continue;
    if (field.type === "checkbox") field.checked = !!values[key];
    else if (field.tagName === "SELECT") setChoice(field, values[key]);
    else field.value = values[key];
    field.dispatchEvent(new Event("input", { bubbles: true })); // options.js remembers it
  }
  if (values.adetailer) { applyPasses(values.adetailer); dispatchEvent(new Event("recomfy:adetailer-sent")); }
  if (parts.positive !== undefined) setPrompt(parts.positive);
  if (!parts.pull?.length) return "";
  const { added, missing } = await pull(parts.pull);
  if (missing.length) showMissing(missing); // stays on the screen until the user closes it
  return added.length ? t("Додано в набір моделей: {0}", added.join(", ")) : "";
}
