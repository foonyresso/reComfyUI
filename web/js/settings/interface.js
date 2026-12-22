// Language, theme, panels and accent colour.
import { lang, setLang, t } from "../lang/index.js";
import { addReset } from "../reset/button.js";
import { setField } from "../reset/fields.js";

const ACCENTS = ["", "#6fd3e0", "#ff9f7a", "#7fdc9b", "#ff85b3", "#7fa8ff", "#e8c15a"]; // "" is the theme's own
const look = JSON.parse(localStorage.recomfyLook ?? "{}");
const row = document.getElementById("look-accents");
const custom = Object.assign(document.createElement("input"), { type: "color", title: t("Свій колір") });

function mark() {
  for (const swatch of row.querySelectorAll("button")) swatch.setAttribute("aria-pressed", swatch.value === (look.accent ?? ""));
  custom.classList.toggle("chosen", !ACCENTS.includes(look.accent ?? ""));
}

function set(key, value) {
  look[key] = value;
  localStorage.recomfyLook = JSON.stringify(look);
  window.recomfyLook();
  mark();
}

const language = document.getElementById("look-language");
language.value = lang;
language.addEventListener("change", () => setLang(language.value));

for (const select of document.querySelectorAll("[data-look]")) {
  select.value = look[select.dataset.look] ?? "";
  select.addEventListener("change", () => set(select.dataset.look, select.value));
}

for (const color of ACCENTS) {
  const swatch = Object.assign(document.createElement("button"), { type: "button", value: color, title: color || t("Звичайний") });
  swatch.setAttribute("aria-label", swatch.title);
  if (color) swatch.style.background = color;
  swatch.addEventListener("click", () => set("accent", color));
  row.append(swatch);
}
custom.setAttribute("aria-label", custom.title);
custom.value = look.accent || "#b9a4ff";
custom.addEventListener("input", () => set("accent", custom.value));
row.append(custom);
mark();

addReset(document.querySelector('#settings [data-pane="interface"]'), "Повернути типові тему, панелі й колір акценту. Мова не змінюється.", () => {
  for (const select of document.querySelectorAll("[data-look]")) setField(select, "");
  set("accent", "");
});
