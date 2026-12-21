// Free transform (Ctrl/Cmd+T or V): a box with handles around the active layer's pixels.
// Inside the box drags it, a corner scales (keeping the proportions; Shift frees them), a side scales one way,
// outside the box rotates (Shift: steps of 15°). Every change is drawn again from the layer as it was when the
// box appeared, so several drags lose no quality. Enter or another tool keeps it, Escape takes it back.
import { doc, activeLayer, record, changed, makeCanvas, stepBack } from "../doc.js";
import { toScreen, scale } from "../view.js";

let session = null; // { layer, orig: {canvas, x, y, kind}, made, frame: {cx, cy, w, h, angle}, recorded }
let drag = null;

const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

// The part of the canvas that has pixels.
function opaque(canvas) {
  const { width, height } = canvas;
  const data = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, width, height).data;
  let x1 = width, y1 = height, x2 = -1, y2 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3]) {
        if (x < x1) x1 = x;
        if (x > x2) x2 = x;
        if (y < y1) y1 = y;
        y2 = y;
      }
  return x2 < 0 ? null : { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 };
}

function begin() {
  const layer = activeLayer();
  session = null;
  if (!layer || layer.kind === "adjust") return;
  const bounds = opaque(layer.canvas);
  if (!bounds) return;
  const canvas = makeCanvas(bounds.w, bounds.h);
  canvas.getContext("2d").drawImage(layer.canvas, -bounds.x, -bounds.y);
  session = {
    layer, made: layer.canvas, recorded: false,
    orig: { canvas, x: layer.x + bounds.x, y: layer.y + bounds.y, kind: layer.kind, place: { x: layer.x, y: layer.y } },
    frame: { cx: layer.x + bounds.x + bounds.w / 2, cy: layer.y + bounds.y + bounds.h / 2, w: bounds.w, h: bounds.h, angle: 0 },
  };
}

// The box is for the active layer as it is now; after undo or another layer it starts again.
function current() {
  const layer = activeLayer();
  if (!session || session.layer !== layer || layer.canvas !== session.made || !doc.layers.includes(layer)) begin();
  return session;
}

const corners = f => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
  const [x, y] = rot(sx * f.w / 2, sy * f.h / 2, f.angle);
  return [f.cx + x, f.cy + y];
});

// Draws the original pixels through the frame into the layer.
function apply() {
  const s = session;
  const { orig, frame: f, layer } = s;
  if (!s.recorded) { record(); s.recorded = true; }
  const plain = f.angle === 0 && f.w === orig.canvas.width && f.h === orig.canvas.height;
  if (plain && orig.kind === "text") {
    // Only moved: a text stays a text.
    layer.x = Math.round(orig.place.x + f.cx - (orig.x + f.w / 2));
    layer.y = Math.round(orig.place.y + f.cy - (orig.y + f.h / 2));
    s.made = layer.canvas;
    return changed();
  }
  const points = corners(f);
  const left = Math.floor(Math.min(...points.map(p => p[0]))), top = Math.floor(Math.min(...points.map(p => p[1])));
  const right = Math.ceil(Math.max(...points.map(p => p[0]))), bottom = Math.ceil(Math.max(...points.map(p => p[1])));
  const canvas = makeCanvas(right - left, bottom - top);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.translate(f.cx - left, f.cy - top);
  ctx.rotate(f.angle);
  ctx.scale(f.w / orig.canvas.width, f.h / orig.canvas.height);
  ctx.drawImage(orig.canvas, -orig.canvas.width / 2, -orig.canvas.height / 2);
  if (layer.kind === "text") { layer.kind = "pixel"; delete layer.text; }
  Object.assign(layer, { canvas, x: left, y: top });
  s.made = canvas;
  changed();
}

// What is under the point: a handle [hx, hy], "move" or "rotate".
function hit(p) {
  const f = session.frame;
  const [u, v] = rot(p.x - f.cx, p.y - f.cy, -f.angle);
  const tol = 7 / scale();
  for (const hx of [-1, 0, 1]) for (const hy of [-1, 0, 1]) {
    if (!hx && !hy) continue;
    if (Math.abs(u - hx * f.w / 2) <= tol && Math.abs(v - hy * f.h / 2) <= tol) return [hx, hy];
  }
  return Math.abs(u) <= f.w / 2 && Math.abs(v) <= f.h / 2 ? "move" : "rotate";
}

export function nudge(dx, dy) {
  if (!current()) return;
  session.frame.cx += dx;
  session.frame.cy += dy;
  apply();
}

// Enter: the box goes, the change stays.
export function commitTransform() {
  const had = !!session?.recorded;
  session = null;
  drag = null;
  if (had) changed("layers");
  return had;
}

// Escape: the layer goes back to how it was when the box appeared.
export function cancelTransform() {
  if (!session?.recorded) return false;
  session = null;
  drag = null;
  stepBack();
  return true;
}

export const transforming = () => !!session?.recorded;

const cursors = { "-1,-1": "nwse-resize", "1,1": "nwse-resize", "1,-1": "nesw-resize", "-1,1": "nesw-resize",
  "0,-1": "ns-resize", "0,1": "ns-resize", "-1,0": "ew-resize", "1,0": "ew-resize" };

export const transform = {
  down(p) {
    if (!current()) return;
    drag = { what: hit(p), from: p, frame: { ...session.frame } };
  },
  move(p, event) {
    if (!drag || !session) return;
    const f0 = drag.frame, f = session.frame;
    if (drag.what === "move") {
      f.cx = f0.cx + Math.round(p.x - drag.from.x);
      f.cy = f0.cy + Math.round(p.y - drag.from.y);
    } else if (drag.what === "rotate") {
      let a = f0.angle + Math.atan2(p.y - f0.cy, p.x - f0.cx) - Math.atan2(drag.from.y - f0.cy, drag.from.x - f0.cx);
      if (event.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
      f.angle = a;
    } else {
      const [hx, hy] = drag.what;
      const [u, v] = rot(p.x - f0.cx, p.y - f0.cy, -f0.angle);
      const ax = -hx * f0.w / 2, ay = -hy * f0.h / 2; // the opposite side stays where it is
      let w = hx ? Math.max(1, (u - ax) * hx) : f0.w;
      let h = hy ? Math.max(1, (v - ay) * hy) : f0.h;
      if (hx && hy && !event.shiftKey) {
        const k = Math.max(w / f0.w, h / f0.h);
        w = f0.w * k;
        h = f0.h * k;
      }
      const [cx, cy] = rot(ax + hx * w / 2, ay + hy * h / 2, f0.angle);
      Object.assign(f, { w, h, cx: f0.cx + cx, cy: f0.cy + cy });
    }
    apply();
  },
  up() { drag = null; },
  leave: commitTransform,
  cursor(p) {
    if (!current()) return "default";
    const what = hit(p);
    return what === "move" ? "move" : what === "rotate" ? "alias" : cursors[what.join()];
  },
  marks(ctx) {
    if (!current()) return;
    const points = corners(session.frame).map(([x, y]) => toScreen(x, y));
    ctx.lineWidth = devicePixelRatio;
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.stroke();
    const handles = [...points, ...points.map((p, i) => [(p[0] + points[(i + 1) % 4][0]) / 2, (p[1] + points[(i + 1) % 4][1]) / 2])];
    const r = 4 * devicePixelRatio;
    for (const [x, y] of handles) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.strokeStyle = "#000";
      ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    }
  },
};
