// Brush and eraser. They paint on the active layer, or on its mask when the mask is chosen (on a mask a dark
// brush hides, a light brush and the eraser show). A text layer becomes pixels when painted on.
// The stroke is collected apart and committed once, inside the selection if there is one.
import { doc, activeLayer, record, writable, cover, changed, makeCanvas } from "../doc.js";
import { paintTarget } from "../maskLayer.js";
import { stroke } from "../render.js";
import { prefs } from "../prefs.js";
import { toScreen } from "../view.js";

let last = null;
let ctx = null;

const isDark = hex => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) < 128;
};

// One round print of the brush, with the size and hardness of the settings. The clone stamp uses it too.
export function dab(ctx, x, y, color) {
  const r = Math.max(0.5, prefs.size / 2);
  if (prefs.hardness >= 0.99) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const soft = ctx.createRadialGradient(x, y, r * prefs.hardness, x, y, r);
  soft.addColorStop(0, color);
  soft.addColorStop(1, color + "00".slice(0, color.length === 4 ? 1 : 2));
  ctx.fillStyle = soft;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function line(to) {
  const from = last ?? to;
  const step = Math.max(1, prefs.size * 0.12);
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  for (let d = last ? step : 0; d <= length; d += step) {
    const k = length ? d / length : 0;
    dab(ctx, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, stroke.onMask ? "#fff" : prefs.color);
  }
  if (length >= step || !last) last = to;
  if (doc.selection) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(doc.selection, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }
  changed("stroke");
}

function make(erase) {
  return {
    down(point) {
      const layer = paintTarget(); // the inpaint layer in inpaint mode
      if (!layer || !layer.visible) return;
      const onMask = !layer.inpaint && (doc.editMask && !!layer.mask || layer.kind === "adjust");
      if (!onMask && layer.kind === "adjust") return;
      Object.assign(stroke, { canvas: makeCanvas(), layer, onMask, opacity: prefs.opacity,
        erase: onMask ? !erase && isDark(prefs.color) : erase });
      ctx = stroke.canvas.getContext("2d");
      last = null;
      line(point);
    },
    move(point) { if (stroke.canvas) line(point); },
    up() {
      if (!stroke.canvas) return;
      const { layer, onMask } = stroke;
      record();
      const target = onMask ? writable(layer, "mask") : (() => {
        if (layer.kind === "text") { layer.kind = "pixel"; delete layer.text; }
        cover(layer);
        return writable(layer);
      })();
      const t = target.getContext("2d");
      t.globalAlpha = stroke.opacity;
      t.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
      t.drawImage(stroke.canvas, onMask ? 0 : -layer.x, onMask ? 0 : -layer.y);
      t.globalAlpha = 1;
      t.globalCompositeOperation = "source-over";
      stroke.canvas = stroke.layer = null;
      changed();
    },
    leave() { stroke.canvas = stroke.layer = null; },
    // The size of the brush around the pointer.
    marks(ctx, pointer) {
      if (!pointer) return;
      const [x, y] = toScreen(pointer.x, pointer.y);
      const [r] = toScreen(prefs.size / 2, 0);
      ctx.lineWidth = devicePixelRatio;
      for (const [color, grow] of [["#000", 1], ["#fff", 0]]) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, r + grow * devicePixelRatio), 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };
}

export const brush = make(false);
export const eraser = make(true);
