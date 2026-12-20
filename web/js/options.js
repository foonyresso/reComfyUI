// Every field with data-key is remembered in this browser. An empty field means "automatic".
import { options } from "./workflow.js";

const fields = [...document.querySelectorAll("[data-key]")];
const saved = JSON.parse(localStorage.recomfySettings ?? "{}");

export const settings = () => saved;

// Once: an older version wrote the random seed of the last image into the settings, which locked the seed.
if (!localStorage.recomfySeedFreed) {
  delete saved.seed;
  localStorage.recomfySettings = JSON.stringify(saved);
  localStorage.recomfySeedFreed = "1";
}

function apply(field) {
  const value = saved[field.dataset.key];
  if (field.type === "checkbox") field.checked = value ?? field.defaultChecked;
  else field.value = value ?? "";
  if (field.dataset.key === "animations") document.body.classList.toggle("still", !field.checked);
}

for (const field of fields) {
  apply(field);
  field.addEventListener("input", () => {
    saved[field.dataset.key] = field.type === "checkbox" ? field.checked : field.value;
    localStorage.recomfySettings = JSON.stringify(saved);
    apply(field);
  });
}

for (const [key, input] of [["sampler", "sampler_name"], ["scheduler", "scheduler"]]) {
  const select = document.querySelector(`[data-key="${key}"]`);
  options("KSampler", input).then(names => {
    select.append(...names.map(name => new Option(name)));
    apply(select);
  }).catch(() => {});
}

// "Open with ComfyUI" is read by ComfyUI itself when it starts, so it is kept there, not in the browser.
const autostart = document.getElementById("autostart");

async function ask(init) {
  const response = await fetch("api/autostart", init);
  if (!response.ok) throw new Error(response.status);
  return (await response.json()).enabled;
}

ask().then(enabled => { autostart.checked = enabled; autostart.disabled = false; })
  .catch(() => { autostart.closest("label").title = "Доступно на комп'ютері з ComfyUI після його перезапуску"; });
autostart.addEventListener("change", () => {
  ask({ method: "POST", headers: { "X-reComfyUI": "1" }, body: JSON.stringify({ enabled: autostart.checked }) })
    .catch(() => { autostart.checked = !autostart.checked; });
});
