// Free transform (Ctrl/Cmd+T or V): a box with handles around the chosen layers' pixels (one or several).
// Inside the box drags it, a corner scales (keeping the proportions; Shift frees them), a side scales one way,
// outside the box rotates (Shift: steps of 15°). Edges and middles stick to the picture's edges and middle and
// to the other layers (Ctrl/Cmd held: no sticking). The box shows a rule-of-thirds grid.
// Every change is drawn again from the layers as they were when the box appeared, so several drags lose no
// quality. Enter or another tool keeps it, Escape takes it back.
import { doc, pickedLayers, record, changed, makeCanvas, stepBack } from "../doc.js";
import { toScreen, scale } from "../view.js";
import { opaqueBounds } from "../pixels.js";
import { collectLines, snapAxis, clearGuides, drawGuides, drawThirds } from "../snap.js";

// { parts: [{ layer, canvas, x, y, kind, place, made }], start: {cx, cy, w, h}, frame: {cx, cy, w, h, angle}, recorded }
let session = null;
let drag = null;

const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

function begin() {
  session = null;
  const parts = [];
  for (const layer of pickedLayers()) {
    if (layer.kind === "adjust" || layer.inpaint) continue;
    const b = opaqueBounds(layer.canvas);
    if (!b) continue;
    const canvas = makeCanvas(b.w, b.h);
    canvas.getContext("2d").drawImage(layer.canvas, -b.x, -b.y);
    parts.push({ layer, canvas, x: layer.x + b.x, y: layer.y + b.y, kind: layer.kind, place: { x: layer.x, y: layer.y }, made: layer.canvas });
  }
  if (!parts.length) return;
  const left = Math.min(...parts.map(p => p.x)), top = Math.min(...parts.map(p => p.y));
  const right = Math.max(...parts.map(p => p.x + p.canvas.width)), bottom = Math.max(...parts.map(p => p.y + p.canvas.height));
  const start = { cx: (left + right) / 2, cy: (top + bottom) / 2, w: right - left, h: bottom - top };
  session = { parts, start, frame: { ...start, angle: 0 }, recorded: false };
}

// The box is for the chosen layers as they are now; after undo or another choice it starts again.
function current() {
  const chosen = pickedLayers().filter(layer => layer.kind !== "adjust" && !layer.inpaint);
  const same = session && chosen.length === session.parts.length
    && session.parts.every(p => chosen.includes(p.layer) && p.layer.canvas === p.made);
  if (!same) begin();
  return session;
}

const corners = f => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
  const [x, y] = rot(sx * f.w / 2, sy * f.h / 2, f.angle);
  return [f.cx + x, f.cy + y];
});

// Draws each layer's original pixels through the frame.
function apply() {
  const { parts, start, frame: f } = session;
  if (!session.recorded) { record(); session.recorded = true; }
  const kx = f.w / start.w, ky = f.h / start.h;
  const plain = f.angle === 0 && Math.abs(kx - 1) < 1e-9 && Math.abs(ky - 1) < 1e-9;
  for (const part of parts) {
    const { layer } = part;
    const dx = f.cx - start.cx, dy = f.cy - start.cy;
    if (plain) {
      // Only moved: the pixels stay as they are, and a text stays a text.
      layer.x = Math.round(part.place.x + dx);
      layer.y = Math.round(part.place.y + dy);
      if (layer.kind === "text" || layer.canvas === part.made) { part.made = layer.canvas; continue; }
    }
    // The part's corners through the frame: around the start centre, scaled, rotated, moved to the frame centre.
    const map = (x, y) => {
      const [rx, ry] = rot((x - start.cx) * kx, (y - start.cy) * ky, f.angle);
      return [f.cx + rx, f.cy + ry];
    };
    const w = part.canvas.width, h = part.canvas.height;
    const points = [map(part.x, part.y), map(part.x + w, part.y), map(part.x + w, part.y + h), map(part.x, part.y + h)];
    const left = Math.floor(Math.min(...points.map(p => p[0]))), top = Math.floor(Math.min(...points.map(p => p[1])));
    const right = Math.ceil(Math.max(...points.map(p => p[0]))), bottom = Math.ceil(Math.max(...points.map(p => p[1])));
    const canvas = makeCanvas(right - left, bottom - top);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.translate(f.cx - left, f.cy - top);
    ctx.rotate(f.angle);
    ctx.scale(kx, ky);
    ctx.drawImage(part.canvas, part.x - start.cx, part.y - start.cy);
    if (layer.kind === "text") { layer.kind = "pixel"; delete layer.text; }
    Object.assign(layer, { canvas, x: left, y: top });
    part.made = canvas;
  }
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
  clearGuides();
  if (had) changed("layers");
  return had;
}

// Escape: the layers go back to how they were when the box appeared.
export function cancelTransform() {
  if (!session?.recorded) return false;
  session = null;
  drag = null;
  clearGuides();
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
    collectLines(session.parts.map(part => part.layer));
  },
  move(p, event) {
    if (!drag || !session) return;
    const free = event.ctrlKey || event.metaKey;
    const f0 = drag.frame, f = session.frame;
    if (drag.what === "move") {
      let cx = f0.cx + Math.round(p.x - drag.from.x), cy = f0.cy + Math.round(p.y - drag.from.y);
      // The box's edges and middle stick (the bounds of a turned box).
      const xs = corners({ ...f0, cx, cy }).map(c => c[0]), ys = corners({ ...f0, cx, cy }).map(c => c[1]);
      const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      cx += snapAxis("x", [l, (l + r) / 2, r], free);
      cy += snapAxis("y", [t, (t + b) / 2, b], free);
      Object.assign(f, { cx, cy });
    } else if (drag.what === "rotate") {
      clearGuides();
      let a = f0.angle + Math.atan2(p.y - f0.cy, p.x - f0.cx) - Math.atan2(drag.from.y - f0.cy, drag.from.x - f0.cx);
      if (event.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
      f.angle = a;
    } else {
      const [hx, hy] = drag.what;
      let [u, v] = rot(p.x - f0.cx, p.y - f0.cy, -f0.angle);
      // An unturned box: the edge being dragged sticks.
      if (f0.angle === 0) {
        if (hx) u += snapAxis("x", [f0.cx + u], free); else snapAxis("x", [], true);
        if (hy) v += snapAxis("y", [f0.cy + v], free); else snapAxis("y", [], true);
      }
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
  up() { drag = null; clearGuides(); },
  leave: commitTransform,
  cursor(p) {
    if (!current()) return "default";
    const what = hit(p);
    return what === "move" ? "move" : what === "rotate" ? 'url("img/cursors/rotate.svg") 16 16, alias' : cursors[what.join()];
  },
  marks(ctx) {
    if (!current()) return;
    const points = corners(session.frame).map(([x, y]) => toScreen(x, y));
    drawThirds(ctx, points);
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
    drawGuides(ctx);
  },
};
