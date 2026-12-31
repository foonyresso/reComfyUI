// The rail's panel with the properties of the chosen layer: the sliders of an adjustment layer, its mask.
import { doc, events, activeLayer, record, changed } from "./doc.js";
import { kinds } from "./adjust.js";
import { toggleMask } from "./actions.js";
import { t } from "../lang/index.js";

const panel = document.getElementById("layer-props");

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
    for (const field of panel.querySelectorAll("input[data-field]")) {
      field[field.type === "checkbox" ? "checked" : "value"] = layer.adjust[field.dataset.field];
    }
    return;
  }
  shownFor = key;
  const parts = [element("h2", { textContent: layer ? layer.name || t("Шар") : t("Властивості шару") })];
  if (!layer) parts.push(element("p", { textContent: t("Немає шару.") }));
  else if (layer.inpaint) parts.push(element("p", { textContent: t("Маска інпейнту: пензлем зафарбуй те, що треба перемалювати, гумкою прибери зайве.") }));
  else if (layer.kind === "adjust") {
    const kind = kinds[layer.adjust.type];
    if (layer.name !== t(kind.name)) parts.push(element("h3", { textContent: t(kind.name) }));
    // Colours and switches (the gradient): one undo step per change.
    for (const [name, label] of kind.colours ?? []) {
      const input = element("input", { type: "color", value: layer.adjust[name] });
      input.dataset.field = name;
      let recorded = false;
      input.addEventListener("input", () => {
        if (!recorded) { record(); recorded = true; }
        layer.adjust[name] = input.value;
        changed();
      });
      input.addEventListener("change", () => { recorded = false; });
      parts.push(element("label", { className: "colour" }, t(label), input));
    }
    for (const [name, label] of kind.toggles ?? []) {
      const input = element("input", { type: "checkbox", role: "switch", checked: layer.adjust[name] });
      input.dataset.field = name;
      input.addEventListener("change", () => {
        record();
        layer.adjust[name] = input.checked;
        changed();
      });
      parts.push(element("label", { className: "toggle" }, t(label), input));
    }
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
  if (layer && !layer.inpaint) {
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
