// The picture being edited: its size, its layers from the bottom up, the active layer, the selection,
// and undo/redo. Other editor modules change it and call changed(); everything that draws listens.
//
// A layer: { id, name, kind: "pixel" | "text" | "adjust", canvas, x, y, visible, opacity, blend,
//   mask (a canvas the size of the picture, alpha = shown) or null, maskOn, text {…}, adjust {…} }.
// The selection is a canvas the size of the picture (alpha = selected) or null.
//
// Undo keeps whole copies of the layer list but shares canvases: a canvas is never drawn on after it was
// recorded. writable() gives a fresh copy the first time something draws after record().
// `picked`: more layers chosen together with the active one (Ctrl/Shift+click in the panel).
export const doc = { width: 0, height: 0, layers: [], active: 0, picked: [], selection: null, editMask: false, seen: [] };
export const events = new EventTarget();
export function changed(what = "pixels") {
  // The inpaint layer (maskLayer.js) stays on top of the list, whatever was added or moved.
  const at = doc.layers.findIndex(layer => layer.inpaint);
  if (at >= 0 && at < doc.layers.length - 1) doc.layers.push(...doc.layers.splice(at, 1));
  events.dispatchEvent(new CustomEvent("change", { detail: what }));
}

let nextId = 1;
let fresh = new WeakSet();
const undo = [];
const redo = [];
const LIMIT = 40;

export function makeCanvas(width = doc.width, height = doc.height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  fresh.add(canvas);
  return canvas;
}

export function copyCanvas(source) {
  const canvas = makeCanvas(source.width, source.height);
  canvas.getContext("2d").drawImage(source, 0, 0);
  return canvas;
}

export const newId = () => nextId++;

export function newLayer(props = {}) {
  return { id: nextId++, name: "", kind: "pixel", canvas: props.canvas ?? makeCanvas(), x: 0, y: 0, visible: true, opacity: 1,
    blend: "source-over", mask: null, maskOn: true, ...props };
}

export const activeLayer = () => doc.layers.find(layer => layer.id === doc.active) ?? null;
export const indexOf = layer => doc.layers.indexOf(layer);
// The active layer and the other chosen ones, from the bottom up.
export const pickedLayers = () => doc.layers.filter(layer => layer.id === doc.active || doc.picked.includes(layer.id));

// A canvas of a layer that may be drawn on now (key: "canvas" or "mask").
export function writable(layer, key = "canvas") {
  if (!fresh.has(layer[key])) layer[key] = copyCanvas(layer[key]);
  return layer[key];
}

const copyLayer = layer => ({ ...layer, text: layer.text && { ...layer.text }, adjust: layer.adjust && { ...layer.adjust } });
const snapshot = () => ({ width: doc.width, height: doc.height, layers: doc.layers.map(copyLayer),
  active: doc.active, picked: doc.picked, selection: doc.selection, editMask: doc.editMask });

function restore(state) {
  Object.assign(doc, state, { layers: state.layers.map(copyLayer) });
  doc.picked = (doc.picked ?? []).filter(id => doc.layers.some(layer => layer.id === id));
  fresh = new WeakSet();
  changed("all");
}

// Call before every change that the user may want to undo.
export function record() {
  undo.push(snapshot());
  if (undo.length > LIMIT) undo.shift();
  redo.length = 0;
  fresh = new WeakSet();
  events.dispatchEvent(new Event("history"));
}

export function stepBack() {
  if (!undo.length) return;
  redo.push(snapshot());
  restore(undo.pop());
  events.dispatchEvent(new Event("history"));
}

export function stepForward() {
  if (!redo.length) return;
  undo.push(snapshot());
  restore(redo.pop());
  events.dispatchEvent(new Event("history"));
}

export const canUndo = () => undo.length > 0;
export const canRedo = () => redo.length > 0;

export function forgetHistory() {
  undo.length = redo.length = 0;
  fresh = new WeakSet();
  events.dispatchEvent(new Event("history"));
}

// A whole new document, for instance from storage. Ids continue after the highest one.
export function load(state) {
  Object.assign(doc, { selection: null, editMask: false, seen: [] }, state, { picked: [] });
  nextId = Math.max(0, ...doc.layers.map(layer => layer.id)) + 1;
  forgetHistory();
  changed("all");
}

export function select(id, mask = false) {
  doc.active = id;
  doc.picked = [];
  doc.editMask = mask && !!activeLayer()?.mask;
  changed("layers");
}

// Layers get a number the way Photoshop names them: "Шар 1", "Шар 2"…
export function nextName(base) {
  let n = 1;
  const names = new Set(doc.layers.map(layer => layer.name));
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

// Puts a layer right above the active one (or on top) and makes it active.
export function insert(layer, above = activeLayer()) {
  const at = above ? indexOf(above) + 1 : doc.layers.length;
  doc.layers.splice(at, 0, layer);
  doc.active = layer.id;
  doc.picked = [];
  doc.editMask = false;
}

// Whether a layer's canvas covers the whole picture; if not, it is grown so that painting anywhere sticks.
export function cover(layer) {
  const left = Math.min(0, layer.x), top = Math.min(0, layer.y);
  const right = Math.max(doc.width, layer.x + layer.canvas.width), bottom = Math.max(doc.height, layer.y + layer.canvas.height);
  if (left === layer.x && top === layer.y && right - left === layer.canvas.width && bottom - top === layer.canvas.height) return;
  const canvas = makeCanvas(right - left, bottom - top);
  canvas.getContext("2d").drawImage(layer.canvas, layer.x - left, layer.y - top);
  Object.assign(layer, { canvas, x: left, y: top });
}
