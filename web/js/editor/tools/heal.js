// The healing brush (J): paint over a spot, and on release the painted part is filled from around it.
// The stroke shows in a see-through red while painting, like Photoshop's spot healing brush.
import { doc, activeLayer, makeCanvas, changed } from "../doc.js";
import { stroke } from "../render.js";
import { prefs } from "../prefs.js";
import { heal as healArea } from "../repair.js";
import { brush } from "./brush.js";

let ctx = null;
let last = null;

function line(to) {
  const from = last ?? to;
  const r = Math.max(0.5, prefs.size / 2);
  ctx.fillStyle = "#ff3b5c";
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, r * 0.3)));
  for (let i = 0; i <= steps; i++) {
    ctx.beginPath();
    ctx.arc(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps, r, 0, Math.PI * 2);
    ctx.fill();
  }
  last = to;
  if (doc.selection) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(doc.selection, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }
  changed("stroke");
}

export const heal = {
  down(p) {
    const layer = activeLayer();
    if (!layer || layer.inpaint || layer.kind === "adjust" || !layer.visible) return;
    Object.assign(stroke, { canvas: makeCanvas(), layer, onMask: false, erase: false, opacity: 0.45 });
    ctx = stroke.canvas.getContext("2d");
    last = null;
    line(p);
  },
  move(p) { if (stroke.canvas) line(p); },
  up() {
    if (!stroke.canvas) return;
    const hole = stroke.canvas;
    stroke.canvas = stroke.layer = null;
    if (!healArea(hole)) changed();
  },
  leave() { stroke.canvas = stroke.layer = null; },
  marks: brush.marks,
};
