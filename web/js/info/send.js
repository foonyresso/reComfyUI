// "Send to the generator": puts the prompt and the settings of an image where the user types them.
import { setPrompt } from "../prompt/editor.js";
import { applyPasses } from "../adetailer/state.js";

const FIELDS = ["sampler", "scheduler", "steps", "cfg", "width", "height", "seed", "negative", "hiresOn", "hiresUpscaler", "hiresScale", "hiresSteps", "hiresDenoise", "hiresCfg"];

// `parts` has the shape of the record: { positive?, negative?, settings? }. What is missing is left as it is.
export function sendToGenerator(parts) {
  const values = { ...parts.settings, negative: parts.negative };
  for (const key of FIELDS) {
    const field = document.querySelector(`[data-key="${key}"]`);
    if (!field || values[key] === undefined) continue;
    if (field.type === "checkbox") field.checked = !!values[key];
    else field.value = values[key];
    field.dispatchEvent(new Event("input", { bubbles: true })); // options.js remembers it
  }
  if (values.adetailer) { applyPasses(values.adetailer); dispatchEvent(new Event("recomfy:adetailer-sent")); }
  if (parts.positive !== undefined) setPrompt(parts.positive);
}
