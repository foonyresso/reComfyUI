// Two panels of the editor's rail: the properties of the chosen layer (the sliders of an adjustment layer,
// its mask) and the list of adjustment layers to add.
import { doc, events, activeLayer, record, changed } from "./doc.js";
import { kinds } from "./adjust.js";
import { addAdjustment, toggleMask } from "./actions.js";
import { showPop } from "./rail.js";
import { t } from "../lang/index.js";

const panel = document.getElementById("layer-props");
const list = document.querySelector("#adjustments .kinds");
const icons = { light: "i-adj-light", hue: "i-adj-hue", mono: "i-adj-mono", invert: "i-adj-invert" };

for (const [type, kind] of Object.entries(kinds)) {
  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${icons[type]}"/></svg>`;
  button.append(t(kind.name));
  button.addEventListener("click", () => {
    if (!doc.width) return;
    addAdjustment(type);
    showPop("layer-props", true);
  });
  list.append(button);
}

function element(tag, props = {}, ...children) {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}

// The sliders are built again only for another layer, so a slider being dragged keeps the mouse;
// otherwise only the numbers follow (after undo, for instance). One undo step per drag.
let shownFor = null;
function show() {
  const layer = activeLayer();
  const key = layer ? `${layer.id}:${layer.kind}:${layer.adjust?.type}:${!!layer.mask}:${layer.maskOn}` : "";
  if (key === shownFor) {
    for (const slider of panel.querySelectorAll("input[data-key]")) {
      slider.value = layer.adjust[slider.dataset.key];
      slider.previousElementSibling.textContent = slider.value;
    }
    return;
  }
  shownFor = key;
  const parts = [element("h2", { textContent: layer ? layer.name || t("Шар") : t("Властивості шару") })];
  if (!layer) parts.push(element("p", { textContent: t("Немає шару.") }));
  else if (layer.kind === "adjust") {
    const kind = kinds[layer.adjust.type];
    if (layer.name !== t(kind.name)) parts.push(element("h3", { textContent: t(kind.name) }));
    if (!kind.sliders.length) parts.push(element("p", { textContent: t("Без налаштувань. Маска шару вирішує, де він діє.") }));
    for (const [name, label, min, max] of kind.sliders) {
      const value = element("output", { textContent: layer.adjust[name] });
      const slider = element("input", { type: "range", min, max, step: 1, value: layer.adjust[name] });
      slider.dataset.key = name;
      let recorded = false;
      slider.addEventListener("input", () => {
        if (!recorded) { record(); recorded = true; }
        layer.adjust[name] = Number(slider.value);
        value.textContent = slider.value;
        changed();
      });
      slider.addEventListener("change", () => { recorded = false; });
      // A double click puts the slider back to zero.
      slider.addEventListener("dblclick", () => {
        record();
        layer.adjust[name] = kind.values[name];
        changed();
      });
      parts.push(element("label", {}, t(label), value, slider));
    }
  } else {
    parts.push(element("p", { textContent: t(layer.kind === "text"
      ? "Текстовий шар. Клікни по ньому інструментом «Текст», щоб змінити."
      : "Шар із пікселями. Режим і непрозорість — над списком шарів.") }));
  }
  if (layer) {
    const row = element("div", { className: "row" });
    if (layer.mask) {
      const on = element("label", { className: "toggle" }, t("Маска діє"),
        element("input", { type: "checkbox", role: "switch", checked: layer.maskOn }));
      on.querySelector("input").addEventListener("change", event => {
        record();
        layer.maskOn = event.target.checked;
        changed("layers");
      });
      row.append(on);
    }
    const mask = element("button", { type: "button", textContent: t(layer.mask ? "Прибрати маску" : "Додати маску") });
    mask.addEventListener("click", toggleMask);
    row.append(mask);
    parts.push(row);
  }
  panel.replaceChildren(...parts);
}

events.addEventListener("change", event => { if (event.detail !== "stroke") requestAnimationFrame(show); });
show();
