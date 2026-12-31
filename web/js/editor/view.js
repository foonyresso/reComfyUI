// The editor's canvas over the image on screen. It takes the image's box (whatever zoom or hand did to it),
// shows the layers with a checkerboard under them, and draws the marks on top: the selection's marching ants,
// the brush circle and the outline a tool is dragging. Pointer events go to the chosen tool.
import { doc, events } from "./doc.js";
import { compose, flatten } from "./render.js";
import { inpaintMode } from "./maskLayer.js";
import { tools } from "./tools/index.js";
import { pick } from "./tools/picker.js";
import { holding } from "./hold.js";

const root = document.getElementById("editor");
const view = root.querySelector(".view");
const marks = root.querySelector(".marks");
const backdrop = root.querySelector(".backdrop");
let cover = null; // the image's box, hidden under the backdrop
let lastCover = "";
const image = document.getElementById("image");
const stage = document.getElementById("stage");
const viewCtx = view.getContext("2d");
const marksCtx = marks.getContext("2d");

export const box = { left: 0, top: 0, width: 0, height: 0 };
let tool = null;
let picking = false; // Alt held: the eyedropper for this drag
let dragging = false; // a drag keeps its pointer whatever is pressed meanwhile
let dirty = true;
let running = false;
let pointer = null;   // the last pointer position over the canvas, in picture pixels
let edge = null;      // the selection's outline at screen resolution
let edgeKey = "";

events.addEventListener("change", () => { dirty = true; edgeKey = ""; });

export const toDoc = event => ({
  x: (event.clientX - box.left) / box.width * doc.width,
  y: (event.clientY - box.top) / box.height * doc.height,
});
export const toScreen = (x, y) => [(x / doc.width) * box.width * devicePixelRatio, (y / doc.height) * box.height * devicePixelRatio];
// The colour of the picture as shown, at a point in picture pixels.
const dot = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
export function sample(x, y) {
  if (dirty) paint();
  dot.clearRect(0, 0, 1, 1);
  // Without the tint of the inpaint layer.
  dot.drawImage(inpaintMode() ? flatten() : view, Math.floor(x), Math.floor(y), 1, 1, 0, 0, 1, 1);
  const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
  return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
}
export const scale = () => box.width / doc.width; // CSS pixels for one picture pixel

// The box of the picture: the image's box when it shows a picture of the same size, else fitted in the stage.
function measure() {
  let rect;
  if (!image.hidden && image.naturalWidth) {
    const r = image.getBoundingClientRect();
    const [w] = image.dataset.size ? image.dataset.size.split("x").map(Number) : [image.naturalWidth];
    const k = r.width / w;
    // A picture cropped or grown in the editor stays centred where the image is; the image itself is covered.
    rect = { width: doc.width * k, height: doc.height * k, cx: r.left + r.width / 2, top: r.top + (r.height - doc.height * k) / 2 };
    cover = r;
  } else {
    cover = null;
    const r = stage.getBoundingClientRect();
    const k = Math.min(1 / devicePixelRatio, r.width / doc.width, r.height / doc.height);
    rect = { width: doc.width * k, height: doc.height * k, cx: r.left + r.width / 2, top: r.top };
  }
  return { left: rect.cx - rect.width / 2, top: rect.top, width: rect.width, height: rect.height };
}

function place() {
  const next = measure();
  const coverKey = cover ? `${cover.left},${cover.top},${cover.width},${cover.height}` : "";
  if (["left", "top", "width", "height"].every(k => Math.abs(next[k] - box[k]) < .01) && coverKey === lastCover) return;
  lastCover = coverKey;
  Object.assign(box, next);
  Object.assign(root.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  backdrop.hidden = !cover;
  if (cover) Object.assign(backdrop.style, { left: `${cover.left - box.left}px`, top: `${cover.top - box.top}px`,
    width: `${cover.width}px`, height: `${cover.height}px` });
  marks.width = Math.max(1, Math.round(box.width * devicePixelRatio));
  marks.height = Math.max(1, Math.round(box.height * devicePixelRatio));
  edgeKey = "";
  root.dispatchEvent(new Event("moved"));
}

function paint() {
  if (view.width !== doc.width || view.height !== doc.height) {
    view.width = doc.width;
    view.height = doc.height;
  }
  viewCtx.clearRect(0, 0, view.width, view.height);
  compose(viewCtx, doc.layers, inpaintMode());
  dirty = false;
}

// The outline of the selection: the selection minus itself shrunk by one pixel.
function outline() {
  const key = `${marks.width}x${marks.height}`;
  if (edgeKey === key) return edge;
  edgeKey = key;
  if (!doc.selection) return edge = null;
  const w = marks.width, h = marks.height;
  const make = () => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const area = make(), inner = make();
  edge = make();
  area.getContext("2d").drawImage(doc.selection, 0, 0, w, h);
  const i = inner.getContext("2d");
  i.drawImage(area, 1, 0);
  i.globalCompositeOperation = "destination-in";
  for (const [x, y] of [[-1, 0], [0, 1], [0, -1]]) i.drawImage(area, x, y);
  const e = edge.getContext("2d");
  e.drawImage(area, 0, 0);
  e.globalCompositeOperation = "destination-out";
  e.drawImage(inner, 0, 0);
  return edge;
}

const ants = document.createElement("canvas");
const stripes = Object.assign(document.createElement("canvas"), { width: 8, height: 8 });
{
  const s = stripes.getContext("2d");
  s.fillStyle = "#fff";
  s.fillRect(0, 0, 8, 8);
  s.fillStyle = "#000";
  s.fillRect(0, 0, 4, 8);
}

function drawMarks(time) {
  marksCtx.clearRect(0, 0, marks.width, marks.height);
  const line = outline();
  if (line) {
    ants.width = marks.width;
    ants.height = marks.height;
    const a = ants.getContext("2d");
    a.drawImage(line, 0, 0);
    a.globalCompositeOperation = "source-in";
    const pattern = a.createPattern(stripes, "repeat");
    pattern.setTransform(new DOMMatrix().translate(Math.floor(time / 80) % 8, 0).rotate(45));
    a.fillStyle = pattern;
    a.fillRect(0, 0, ants.width, ants.height);
    marksCtx.drawImage(ants, 0, 0);
  }
  // No brush circle under the eyedropper or the hand.
  tool?.marks?.(marksCtx, root.dataset.hold && !dragging ? null : pointer);
}

function frame(time) {
  if (!running) return;
  place();
  if (dirty) paint();
  drawMarks(time);
  requestAnimationFrame(frame);
}

export function start() {
  if (running) return;
  running = true;
  dirty = true;
  requestAnimationFrame(frame);
}
export const stop = () => { running = false; };

// The chosen tool. Without one of the editor's own (the hand) the events go on to #generation, where
// canvas.js moves the picture; the wheel always does, and zooms.
export function useTool(name) {
  tool?.leave?.();
  tool = tools[name] ?? null;
  root.dataset.tool = name;
  showCursor();
}
export const currentTool = () => tool;

// The held key's pointer (css/editor/cursors.css), else the one the tool wants for this place.
function showCursor() {
  if (dragging) return;
  const hold = holding();
  root.dataset.hold = hold;
  view.style.cursor = !hold && pointer && doc.width ? tool?.cursor?.(pointer) ?? "" : "";
}
addEventListener("recomfy:hold", showCursor);

view.addEventListener("pointerdown", event => {
  if (event.button !== 0 || !doc.width) return;
  const hold = holding(event.altKey);
  if (hold === "hand" || (!tool && hold !== "pick")) return; // canvas.js moves the picture
  event.preventDefault();
  view.setPointerCapture(event.pointerId);
  pointer = toDoc(event);
  root.dataset.hold = hold;
  view.style.cursor = hold ? "" : view.style.cursor;
  dragging = true;
  if (hold === "pick") {
    picking = true;
    return pick(pointer);
  }
  tool.down?.(pointer, event);
});
view.addEventListener("pointermove", event => {
  pointer = toDoc(event);
  if (view.hasPointerCapture(event.pointerId)) picking ? pick(pointer) : tool?.move?.(pointer, event);
  else showCursor();
});
const finish = event => {
  if (!view.hasPointerCapture(event.pointerId)) return;
  view.releasePointerCapture(event.pointerId);
  dragging = false;
  if (picking) picking = false;
  else tool?.up?.(toDoc(event), event);
  showCursor();
};
view.addEventListener("pointerup", finish);
view.addEventListener("pointercancel", finish);
view.addEventListener("pointerleave", () => { pointer = null; });
