// Every field with data-key is remembered in this browser. An empty field means "automatic".

import { fillNew } from "./reset/values.js";

const fields = [...document.querySelectorAll("[data-key]")];
const saved = JSON.parse(localStorage.recomfySettings ?? "{}");

export const settings = () => saved;

if (fillNew(saved)) localStorage.recomfySettings = JSON.stringify(saved);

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
