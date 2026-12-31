// What can be done to layers: the panel's buttons and the shortcuts both call these.
import { doc, activeLayer, pickedLayers, insert, newLayer, newId, nextName, record, changed, makeCanvas, copyCanvas, writable, cover, indexOf } from "./doc.js";
import { flatten } from "./render.js";
import { kinds } from "./adjust.js";
import { opaqueBounds } from "./pixels.js";
import { t } from "../lang/index.js";

const filled = (color = "#fff") => {
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
};

export function addLayer() {
  if (!doc.width) return;
  record();
  insert(newLayer({ name: nextName(t("Шар")) }));
  changed("layers");
}

// A picture (canvas or image) as a new layer above the active one, in the middle or at the given place.
export function addPicture(picture, name = nextName(t("Шар")), at = null) {
  record();
  const canvas = makeCanvas(picture.width, picture.height);
  canvas.getContext("2d").drawImage(picture, 0, 0);
  const x = at ? at.x : Math.round((doc.width - canvas.width) / 2);
  const y = at ? at.y : Math.round((doc.height - canvas.height) / 2);
  insert(newLayer({ name, canvas, x, y }));
  changed("layers");
}

// The selected part of the active layer (all of it without a selection), cut to its bounds.
// Returns { canvas, x, y } in picture pixels, or null.
export function selectedPixels(layer = activeLayer(), merged = false) {
  if (!layer && !merged) return null;
  const full = makeCanvas();
  const ctx = full.getContext("2d");
  if (merged) ctx.drawImage(flatten(), 0, 0);
  else if (layer.kind === "adjust") return null;
  else ctx.drawImage(layer.canvas, layer.x, layer.y);
  if (doc.selection) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(doc.selection, 0, 0);
  }
  const bounds = opaqueBounds(full);
  if (!bounds) return null;
  const canvas = makeCanvas(bounds.w, bounds.h);
  canvas.getContext("2d").drawImage(full, -bounds.x, -bounds.y);
  return { canvas, x: bounds.x, y: bounds.y };
}

// Clears the selected part of the active layer (or of its mask: hides it there).
export function clearSelected() {
  const layer = activeLayer();
  if (!layer || !doc.selection) return false;
  record();
  if (doc.editMask && layer.mask) {
    const ctx = writable(layer, "mask").getContext("2d");
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(doc.selection, 0, 0);
  } else if (layer.kind !== "adjust") {
    if (layer.kind === "text") { layer.kind = "pixel"; delete layer.text; }
    const ctx = writable(layer).getContext("2d");
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(doc.selection, -layer.x, -layer.y);
  }
  changed();
  return true;
}

// Ctrl/Cmd+J: with a selection, its pixels become a new layer (with Shift, they are cut out); without one, a copy of the layer.
export function duplicate(cut = false) {
  const layer = activeLayer();
  if (!layer || layer.inpaint) return;
  if (doc.selection && layer.kind !== "adjust") {
    const part = selectedPixels(layer);
    if (!part) return;
    if (cut) clearSelected();
    addPicture(part.canvas, nextName(t("Шар")), part);
    return;
  }
  // Every chosen layer gets its copy right above it; the copies stay chosen.
  record();
  const copies = [];
  for (const source of pickedLayers().filter(l => !l.inpaint)) {
    const copy = { ...source, id: newId(), name: `${source.name} ${t("копія")}`,
      canvas: copyCanvas(source.canvas), mask: source.mask && copyCanvas(source.mask),
      text: source.text && { ...source.text }, adjust: source.adjust && { ...source.adjust } };
    doc.layers.splice(indexOf(source) + 1, 0, copy);
    copies.push(copy);
  }
  doc.active = copies.at(-1).id;
  doc.picked = copies.slice(0, -1).map(copy => copy.id);
  doc.editMask = false;
  changed("layers");
}

// Deletes the chosen layers (or the given one). The inpaint layer is not deleted, only cleared.
export function remove(layer = null) {
  const chosen = layer ? [layer] : pickedLayers();
  const gone = chosen.filter(l => !l.inpaint);
  if (!gone.length) return chosen.length ? clear(chosen[0]) : undefined;
  record();
  const at = indexOf(gone[0]);
  doc.layers = doc.layers.filter(l => !gone.includes(l));
  doc.active = (doc.layers[at - 1] ?? doc.layers[0])?.id ?? 0;
  doc.picked = [];
  doc.editMask = false;
  changed("layers");
}

function clear(layer) {
  record();
  const canvas = writable(layer);
  canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
  changed("layers");
}

// Moves the active layer up (+1) or down (-1) in the stack.
export function shift(step) {
  const layer = activeLayer();
  const at = indexOf(layer);
  const to = at + step;
  if (!layer || layer.inpaint || to < 0 || to >= doc.layers.length || doc.layers[to].inpaint) return;
  record();
  doc.layers.splice(at, 1);
  doc.layers.splice(to, 0, layer);
  changed("layers");
}

export function moveTo(layer, to) {
  const at = indexOf(layer);
  if (at < 0 || at === to || layer.inpaint) return;
  record();
  doc.layers.splice(at, 1);
  doc.layers.splice(Math.min(to, doc.layers.length), 0, layer);
  changed("layers");
}

// Ctrl/Cmd+E with several layers chosen: they become one, in the place of the top one, as they look together.
function mergePicked() {
  const chosen = pickedLayers().filter(l => !l.inpaint);
  if (chosen.length < 2) return;
  record();
  const result = newLayer({ name: chosen.at(-1).name, canvas: copyCanvas(flatten(chosen)) });
  const at = indexOf(chosen.at(-1));
  doc.layers.splice(at, 1, result);
  doc.layers = doc.layers.filter(l => !chosen.includes(l));
  doc.active = result.id;
  doc.picked = [];
  doc.editMask = false;
  changed("layers");
}

// Ctrl/Cmd+E: the active layer is drawn into the one below, as it looks (mask, opacity, blend).
export function mergeDown() {
  if (pickedLayers().length > 1) return mergePicked();
  const layer = activeLayer();
  const at = indexOf(layer);
  const below = doc.layers[at - 1];
  if (!layer || layer.inpaint || !below || below.kind === "adjust") return; // an adjustment has no pixels to take it
  record();
  const result = { ...below, id: newId(), kind: "pixel", text: undefined, adjust: undefined,
    canvas: flattenWith(below, layer), x: 0, y: 0, mask: null, opacity: 1, blend: "source-over", visible: true };
  doc.layers.splice(at - 1, 2, result);
  doc.active = result.id;
  doc.editMask = false;
  changed("layers");
}

// The two layers put together: the lower one as it looks, then the upper one over it.
function flattenWith(below, layer) {
  const base = flatten([{ ...below, visible: true }]);
  if (!layer.visible) return copyCanvas(base);
  // An adjustment changes the lower layer only; it has no pixels of its own.
  if (layer.kind === "adjust") return copyCanvas(flatten([{ ...newLayer({ canvas: base }) }, layer]));
  return copyCanvas(flatten([newLayer({ canvas: base }), layer]));
}

// Ctrl/Cmd+Shift+E: all visible layers become one.
export function mergeVisible() {
  const bottom = doc.layers.find(l => !l.inpaint);
  if (!bottom) return;
  record();
  const layer = newLayer({ name: bottom.name, canvas: copyCanvas(flatten()) });
  doc.layers = [layer, ...doc.layers.filter(l => l.inpaint)];
  doc.active = layer.id;
  doc.editMask = false;
  changed("layers");
}

// A mask for the active layer: from the selection if there is one, else showing everything. A second click removes it.
export function toggleMask() {
  const layer = activeLayer();
  if (!layer || layer.inpaint) return;
  record();
  if (layer.mask) {
    layer.mask = null;
    doc.editMask = false;
  } else {
    layer.mask = doc.selection ? copyCanvas(doc.selection) : filled();
    layer.maskOn = true;
    doc.editMask = true;
  }
  changed("layers");
}

// Adds an adjustment layer above the active one; with a selection it changes only the selected part.
export function addAdjustment(type) {
  if (!doc.width) return;
  record();
  insert(newLayer({ kind: "adjust", name: t(kinds[type].name), adjust: { type, ...kinds[type].values },
    canvas: makeCanvas(1, 1), mask: doc.selection ? copyCanvas(doc.selection) : filled() }));
  changed("layers");
}

// Fills the selection (or the whole layer) with the colour.
export function fill(color) {
  const layer = activeLayer();
  if (!layer || layer.kind === "adjust") return;
  record();
  if (layer.kind === "text") { layer.kind = "pixel"; delete layer.text; }
  cover(layer);
  const ctx = writable(layer).getContext("2d");
  const paint = makeCanvas();
  const p = paint.getContext("2d");
  p.fillStyle = color;
  p.fillRect(0, 0, paint.width, paint.height);
  if (doc.selection) {
    p.globalCompositeOperation = "destination-in";
    p.drawImage(doc.selection, 0, 0);
  }
  ctx.drawImage(paint, -layer.x, -layer.y);
  changed();
}
