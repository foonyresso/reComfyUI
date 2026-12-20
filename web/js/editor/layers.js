// The layers panel at the right, like Photoshop's: the top layer first, an eye, a picture of the layer and of
// its mask, the name (double click renames it). Above the list: blend mode and opacity of the chosen layer;
// under it: the settings of an adjustment layer and the buttons.
import { doc, events, activeLayer, select, record, changed } from "./doc.js";
import { kinds } from "./adjust.js";
import * as act from "./actions.js";
import { t } from "../lang/index.js";

const panel = document.getElementById("layers");
const blend = panel.querySelector(".blend");
const opacity = panel.querySelector(".opacity");
const opacityValue = panel.querySelector(".opacity-value");
const list = panel.querySelector(".list");
const props = panel.querySelector(".props");
const adjustMenu = panel.querySelector(".adjust-menu");

const blends = [["source-over", "Звичайний"], ["multiply", "Множення"], ["screen", "Екран"], ["overlay", "Перекриття"],
  ["darken", "Затемнення"], ["lighten", "Освітлення"], ["soft-light", "М'яке світло"], ["hard-light", "Жорстке світло"],
  ["difference", "Різниця"], ["color", "Колір"], ["luminosity", "Світність"]];
blend.replaceChildren(...blends.map(([value, name]) => new Option(t(name), value)));
adjustMenu.replaceChildren(new Option(t("Коригуючий шар…"), ""),
  ...Object.entries(kinds).map(([type, kind]) => new Option(t(kind.name), type)));

const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;

function thumb(source, mask = false) {
  const canvas = document.createElement("canvas");
  const size = 34;
  const k = Math.min(size / doc.width, size / doc.height) || 1;
  canvas.width = Math.max(1, Math.round(doc.width * k));
  canvas.height = Math.max(1, Math.round(doc.height * k));
  const ctx = canvas.getContext("2d");
  if (mask) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  }
  return [canvas, ctx, k];
}

function row(layer) {
  const item = document.createElement("li");
  item.dataset.id = layer.id;
  item.draggable = true;
  item.classList.toggle("active", layer.id === doc.active);
  item.classList.toggle("hidden-layer", !layer.visible);
  const eye = document.createElement("button");
  eye.type = "button";
  eye.className = "eye";
  eye.title = t(layer.visible ? "Сховати шар" : "Показати шар");
  eye.innerHTML = icon(layer.visible ? "i-eye" : "i-eye-off");
  eye.addEventListener("click", event => {
    event.stopPropagation();
    record();
    layer.visible = !layer.visible;
    changed("layers");
  });
  const [picture, ctx, k] = thumb(layer.canvas);
  picture.className = "thumb";
  picture.classList.toggle("chosen", layer.id === doc.active && !doc.editMask);
  if (layer.kind === "adjust") picture.classList.add("adjust");
  else ctx.drawImage(layer.canvas, layer.x * k, layer.y * k, layer.canvas.width * k, layer.canvas.height * k);
  picture.title = t("Пікселі шару");
  picture.addEventListener("click", event => { event.stopPropagation(); select(layer.id, false); });
  item.append(eye, picture);
  if (layer.mask) {
    const [mask] = thumb(layer.mask, true);
    mask.className = "thumb mask";
    mask.classList.toggle("chosen", layer.id === doc.active && doc.editMask);
    mask.classList.toggle("off", !layer.maskOn);
    mask.title = t("Маска шару: чорне ховає. Shift+клік вмикає і вимикає");
    mask.addEventListener("click", event => {
      event.stopPropagation();
      if (event.shiftKey) {
        record();
        layer.maskOn = !layer.maskOn;
        return changed("layers");
      }
      select(layer.id, true);
    });
    item.append(mask);
  }
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = layer.name || t("Шар");
  name.title = t("Двічі клацни, щоб перейменувати");
  name.addEventListener("dblclick", () => rename(layer, name));
  item.append(name);
  item.addEventListener("click", () => select(layer.id, false));
  item.addEventListener("dragstart", event => {
    event.dataTransfer.setData("text/x-recomfy-layer", String(layer.id));
    event.dataTransfer.effectAllowed = "move";
  });
  item.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes("text/x-recomfy-layer")) return;
    event.preventDefault();
    event.stopPropagation(); // not a picture for input.js
    item.classList.add("drop");
  });
  item.addEventListener("dragleave", () => item.classList.remove("drop"));
  item.addEventListener("drop", event => {
    const id = Number(event.dataTransfer.getData("text/x-recomfy-layer"));
    if (!id) return;
    event.preventDefault();
    event.stopPropagation();
    const moving = doc.layers.find(l => l.id === id);
    if (moving && moving !== layer) act.moveTo(moving, doc.layers.indexOf(layer));
  });
  return item;
}

function rename(layer, name) {
  const input = document.createElement("input");
  input.value = layer.name;
  input.className = "rename";
  name.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = save => {
    if (done) return;
    done = true;
    if (save && input.value.trim() && input.value !== layer.name) {
      record();
      layer.name = input.value.trim();
    }
    changed("layers");
  };
  input.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.code === "Enter" || event.code === "NumpadEnter") finish(true);
    if (event.code === "Escape") finish(false);
  });
  input.addEventListener("blur", () => finish(true));
}

// Sliders of an adjustment layer. A slider records one undo step per drag.
function showProps(layer) {
  props.replaceChildren();
  props.hidden = layer?.kind !== "adjust";
  if (props.hidden) return;
  const kind = kinds[layer.adjust.type];
  const title = document.createElement("h3");
  title.textContent = t(kind.name);
  props.append(title);
  if (!kind.sliders.length) {
    const note = document.createElement("p");
    note.textContent = t("Без налаштувань. Маска шару вирішує, де він діє.");
    props.append(note);
  }
  for (const [key, name, min, max] of kind.sliders) {
    const label = document.createElement("label");
    const value = document.createElement("output");
    const slider = Object.assign(document.createElement("input"), { type: "range", min, max, step: 1, value: layer.adjust[key] });
    value.textContent = layer.adjust[key];
    let recorded = false;
    slider.addEventListener("pointerdown", () => { recorded = false; });
    slider.addEventListener("input", () => {
      if (!recorded) { record(); recorded = true; }
      layer.adjust[key] = Number(slider.value);
      value.textContent = slider.value;
      changed();
    });
    slider.addEventListener("change", () => { recorded = false; });
    label.append(t(name), value, slider);
    props.append(label);
  }
}

function showActive() {
  const layer = activeLayer();
  blend.disabled = opacity.disabled = !layer;
  blend.value = layer?.blend ?? "source-over";
  blend.disabled ||= layer.kind === "adjust";
  opacity.value = Math.round((layer?.opacity ?? 1) * 100);
  opacityValue.textContent = `${opacity.value}%`;
  for (const button of panel.querySelectorAll("[data-needs-layer]")) button.disabled = !layer;
  panel.querySelector("[data-act=merge]").disabled = !layer || doc.layers[doc.layers.indexOf(layer) - 1]?.kind !== "pixel" && doc.layers[doc.layers.indexOf(layer) - 1]?.kind !== "text";
  panel.querySelector("[data-act=mask]").title = t(layer?.mask ? "Прибрати маску шару" : "Додати маску шару (з виділення, якщо воно є)");
  showProps(layer);
}

let queued = false;
function draw() {
  queued = false;
  list.replaceChildren(...doc.layers.toReversed().map(row));
  showActive();
  panel.classList.toggle("empty", !doc.layers.length);
}
// Pictures are redrawn at most once a frame; a stroke in progress does not touch the panel.
events.addEventListener("change", event => {
  if (event.detail === "stroke" || queued) return;
  queued = true;
  requestAnimationFrame(draw);
});

let opacityRecorded = false;
opacity.addEventListener("input", () => {
  const layer = activeLayer();
  if (!layer) return;
  if (!opacityRecorded) { record(); opacityRecorded = true; }
  layer.opacity = Number(opacity.value) / 100;
  opacityValue.textContent = `${opacity.value}%`;
  changed();
});
opacity.addEventListener("change", () => { opacityRecorded = false; });
blend.addEventListener("change", () => {
  const layer = activeLayer();
  if (!layer) return;
  record();
  layer.blend = blend.value;
  changed();
});
adjustMenu.addEventListener("change", () => {
  if (adjustMenu.value) act.addAdjustment(adjustMenu.value);
  adjustMenu.value = "";
});

const buttons = { add: act.addLayer, duplicate: () => act.duplicate(), mask: act.toggleMask, merge: act.mergeDown, remove: () => act.remove() };
for (const button of panel.querySelectorAll("[data-act]"))
  button.addEventListener("click", () => buttons[button.dataset.act]());

// The wheel and the hand belong to the picture, not to this panel.
for (const type of ["wheel", "pointerdown"]) panel.addEventListener(type, event => event.stopPropagation());

export const refreshLayers = draw;
