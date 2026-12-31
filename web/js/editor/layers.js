// The layers panel at the right, like Photoshop's: the top layer first, an eye, a picture of the layer and of
// its mask, the name (double click renames it). Above the list: blend mode and opacity of the chosen layer;
// under it: the buttons. The settings of a layer are in props.js, beside it.
import { doc, events, activeLayer, select, record, changed } from "./doc.js";
import * as act from "./actions.js";
import { inpaintMode } from "./maskLayer.js";
import { choose } from "../toolbar.js";
import { selectPixels } from "./tools/select.js";
import { t } from "../lang/index.js";

const panel = document.getElementById("layers");
const blend = panel.querySelector(".blend");
const opacity = panel.querySelector(".opacity");
const opacityValue = panel.querySelector(".opacity-value");
const list = panel.querySelector(".list");
const trash = panel.querySelector("[data-act=remove]");

const blends = [["source-over", "Звичайний"], ["multiply", "Множення"], ["screen", "Екран"], ["overlay", "Перекриття"],
  ["darken", "Затемнення"], ["lighten", "Освітлення"], ["soft-light", "М'яке світло"], ["hard-light", "Жорстке світло"],
  ["difference", "Різниця"], ["color", "Колір"], ["luminosity", "Світність"]];
blend.replaceChildren(...blends.map(([value, name]) => new Option(t(name), value)));

const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;

function thumb(source, mask = false) {
  const canvas = document.createElement("canvas");
  const size = 48;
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
  item.draggable = !layer.inpaint;
  item.classList.toggle("active", layer.id === doc.active);
  item.classList.toggle("picked", doc.picked.includes(layer.id));
  item.classList.toggle("hidden-layer", !layer.visible);
  item.classList.toggle("inpaint", !!layer.inpaint);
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
  picture.title = t("Пікселі шару. Ctrl+клік — виділення по контуру шару");
  picture.addEventListener("click", event => {
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey) return selectFrom(layer, false, event);
    if (layer.inpaint) return paintMask(layer);
    select(layer.id, false);
  });
  picture.addEventListener("contextmenu", event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    selectFrom(layer, false, event);
  });
  item.append(eye, picture);
  if (layer.mask) {
    const [mask] = thumb(layer.mask, true);
    mask.className = "thumb mask";
    mask.classList.toggle("chosen", layer.id === doc.active && doc.editMask);
    mask.classList.toggle("off", !layer.maskOn);
    mask.title = t("Маска шару: чорне ховає. Ctrl+клік — виділення по масці. Shift+клік вмикає і вимикає");
    mask.addEventListener("contextmenu", event => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      selectFrom(layer, true, event);
    });
    mask.addEventListener("click", event => {
      event.stopPropagation();
      if (event.ctrlKey || event.metaKey) return selectFrom(layer, true, event);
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
  item.addEventListener("click", event => pick(layer, event));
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

// Ctrl/Cmd+click (left or right) on a picture of a layer: the selection follows its pixels, or its mask.
// With Shift it is added to the selection, with Alt taken away.
function selectFrom(layer, fromMask, event) {
  const mode = event.shiftKey ? "add" : event.altKey ? "remove" : "new";
  const source = fromMask || layer.kind === "adjust" ? layer.mask : layer.canvas;
  if (!source) return;
  const [x, y] = fromMask || layer.kind === "adjust" ? [0, 0] : [layer.x, layer.y];
  selectPixels(source, x, y, mode);
}

// A click on a row: alone it chooses that layer; Ctrl/Cmd adds or takes it away from the chosen ones;
// Shift chooses everything between the active layer and this one, as in a file manager.
function pick(layer, event) {
  // The inpaint layer is never chosen together with others, and choosing it takes the brush.
  if (layer.inpaint) return paintMask(layer);
  if (activeLayer()?.inpaint) return select(layer.id, false);
  if (event.shiftKey && doc.active) {
    const from = doc.layers.findIndex(l => l.id === doc.active), to = doc.layers.indexOf(layer);
    const [a, b] = from < to ? [from, to] : [to, from];
    doc.picked = doc.layers.slice(a, b + 1).filter(l => !l.inpaint).map(l => l.id).filter(id => id !== layer.id);
    doc.active = layer.id;
    doc.editMask = false;
    return changed("layers");
  }
  if (event.ctrlKey || event.metaKey) {
    if (layer.id === doc.active) {
      // The active layer leaves the choice; the last other chosen one takes its place.
      if (!doc.picked.length) return;
      doc.active = doc.picked.at(-1);
      doc.picked = doc.picked.slice(0, -1);
    } else if (doc.picked.includes(layer.id)) doc.picked = doc.picked.filter(id => id !== layer.id);
    else {
      doc.picked = [...doc.picked, doc.active].filter(Boolean);
      doc.active = layer.id;
    }
    doc.editMask = false;
    return changed("layers");
  }
  select(layer.id, false);
}

function paintMask(layer) {
  select(layer.id, false);
  choose("brush");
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

function showActive() {
  const layer = activeLayer();
  const mask = !!layer?.inpaint; // it can only be painted
  blend.disabled = opacity.disabled = !layer || mask;
  blend.value = layer?.blend ?? "source-over";
  blend.disabled ||= layer?.kind === "adjust" && layer.adjust.type !== "gradient"; // a gradient is a fill
  opacity.value = Math.round((layer?.opacity ?? 1) * 100);
  opacityValue.textContent = `${opacity.value}%`;
  for (const button of panel.querySelectorAll("[data-needs-layer]")) button.disabled = !layer || mask && button.dataset.act !== "remove";
  const below = doc.layers[doc.layers.indexOf(layer) - 1];
  panel.querySelector("[data-act=merge]").disabled = !layer || mask || !doc.picked.length && below?.kind !== "pixel" && below?.kind !== "text";
  trash.title = t(mask ? "Очистити маску" : "Видалити шар");
  panel.querySelector("[data-act=mask]").title = t(layer?.mask ? "Прибрати маску шару" : "Додати маску шару (з виділення, якщо воно є)");
}

let queued = false;
function draw() {
  queued = false;
  // The inpaint layer is only there in inpaint mode.
  list.replaceChildren(...doc.layers.filter(layer => !layer.inpaint || inpaintMode()).toReversed().map(row));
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

const buttons = { add: act.addLayer, duplicate: () => act.duplicate(), mask: act.toggleMask, merge: act.mergeDown, remove: () => act.remove() };
for (const button of panel.querySelectorAll("[data-act]"))
  button.addEventListener("click", () => buttons[button.dataset.act]());

// The wheel and the hand belong to the picture, not to this panel.
for (const type of ["wheel", "pointerdown"]) panel.addEventListener(type, event => event.stopPropagation());

addEventListener("recomfy:mode", draw);
export const refreshLayers = draw;
