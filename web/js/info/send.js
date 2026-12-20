// "Send to the generator": puts the prompt and the settings of an image where the user types them.
import { setPrompt } from "../prompt/editor.js";
import { applyPasses } from "../adetailer/state.js";
import { pull, openOnline } from "./pull.js";
import { t } from "../lang/index.js";

const FIELDS = ["sampler", "scheduler", "steps", "cfg", "width", "height", "seed", "negative", "hiresOn", "hiresUpscaler", "hiresScale", "hiresSteps", "hiresDenoise", "hiresCfg"];

// `parts` has the shape of the record: { positive?, negative?, settings?, pull? }. What is missing is left as it is.
// `pull` is a list of model files to take into the Models tab's set. Returns a line to tell the user, or "".
export async function sendToGenerator(parts) {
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
  if (!parts.pull?.length) return "";
  const { added, missing } = await pull(parts.pull);
  // One file that is not here: its page opens. Several: they are named, and the arrow of a row opens its page.
  if (missing.length === 1 && parts.pull.length === 1) {
    openOnline(missing[0]);
    return t("Немає на цьому комп'ютері: {0}. Відкриваю сторінку, де його можна взяти.", missing[0].name);
  }
  const lines = [];
  if (added.length) lines.push(t("Додано в набір моделей: {0}", added.join(", ")));
  if (missing.length) lines.push(t("Немає на цьому комп'ютері: {0}. Стрілка біля самого рядка відкриє сторінку.", missing.map(i => i.name).join(", ")));
  return lines.join(" ");
}
