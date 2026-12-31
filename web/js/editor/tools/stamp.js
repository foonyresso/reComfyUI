// The clone stamp (S): Alt+click sets the source, then painting copies the picture from there. It reads the
// active layer and everything below it, so an adjustment above is not applied twice, and writes into the active
// layer. Aligned: the distance to the source stays from stroke to stroke; off, every stroke starts at the source.
import { doc, activeLayer, indexOf, makeCanvas, changed } from "../doc.js";
import { stroke, flatten } from "../render.js";
import { prefs } from "../prefs.js";
import { toScreen } from "../view.js";
import { brush, dab } from "./brush.js";
import { t } from "../../lang/index.js";

let source = null; // where Alt+click was, in picture pixels
let offset = null; // from the painted point to the point it is copied from
let picture = null; // what is copied, as it was when the stroke began
let shape = null; // where the brush went
let last = null;

function paint() {
  const ctx = stroke.canvas.getContext("2d");
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, doc.width, doc.height);
  ctx.drawImage(picture, -offset.x, -offset.y);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(shape, 0, 0);
  // destination-in with each canvas in turn keeps only what both cover.
  if (doc.selection) ctx.drawImage(doc.selection, 0, 0);
  changed("stroke");
}

function line(to) {
  const from = last ?? to;
  const step = Math.max(1, prefs.size * 0.12);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (last && length < step) return;
  const ctx = shape.getContext("2d");
  for (let d = last ? step : 0; d <= length; d += step) {
    const k = length ? d / length : 0;
    dab(ctx, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, "#ffffff");
  }
  last = to;
  paint();
}

export const stamp = {
  down(p, event) {
    if (event.altKey) {
      source = { x: p.x, y: p.y };
      offset = null;
      return;
    }
    const layer = activeLayer();
    if (!source || !layer || layer.inpaint || layer.kind === "adjust" || !layer.visible) return;
    if (!offset || !prefs.aligned) offset = { x: Math.round(source.x - p.x), y: Math.round(source.y - p.y) };
    picture = flatten(doc.layers.slice(0, indexOf(layer) + 1));
    shape = makeCanvas();
    Object.assign(stroke, { canvas: makeCanvas(), layer, onMask: false, erase: false, opacity: prefs.opacity });
    last = null;
    line(p);
  },
  move(p) { if (stroke.canvas) line(p); },
  up() {
    brush.up(); // the stroke goes into the layer like a brush stroke
    picture = shape = null;
  },
  leave() {
    brush.leave();
    picture = shape = null;
  },
  // The brush circle, and a cross where the pixels come from.
  marks(ctx, pointer) {
    brush.marks(ctx, pointer);
    if (!source) {
      if (!pointer) return;
      const [x, y] = toScreen(pointer.x, pointer.y);
      ctx.font = `${12 * devicePixelRatio}px sans-serif`;
      ctx.lineWidth = 3 * devicePixelRatio;
      ctx.strokeStyle = "#000";
      ctx.fillStyle = "#fff";
      const text = t("Alt+клік — взяти джерело");
      ctx.strokeText(text, x + 14 * devicePixelRatio, y - 14 * devicePixelRatio);
      ctx.fillText(text, x + 14 * devicePixelRatio, y - 14 * devicePixelRatio);
      return;
    }
    // Aligned, or while painting, the cross follows the pointer; otherwise it waits at the source.
    const follows = pointer && offset && (stroke.canvas || prefs.aligned);
    const [x, y] = toScreen(follows ? pointer.x + offset.x : source.x, follows ? pointer.y + offset.y : source.y);
    const r = 7 * devicePixelRatio;
    for (const [color, width] of [["#000", 3], ["#fff", 1]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * devicePixelRatio;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y + r);
      ctx.stroke();
    }
  },
};
