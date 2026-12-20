// "Send to the generator": puts the prompt and the settings of an image where the user types them.
import { setPrompt } from "../prompt/editor.js";

const FIELDS = ["sampler", "scheduler", "steps", "cfg", "width", "height", "seed", "negative"];

export function sendToGenerator(meta) {
  const values = { ...meta.settings, negative: meta.negative };
  for (const key of FIELDS) {
    const field = document.querySelector(`[data-key="${key}"]`);
    if (!field || values[key] === undefined) continue;
    field.value = values[key];
    field.dispatchEvent(new Event("input", { bubbles: true })); // options.js remembers it
  }
  setPrompt(meta.positive);
}
