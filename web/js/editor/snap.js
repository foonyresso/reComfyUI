// Lines that a moving box sticks to: the picture's edges and middle, and the edges and middle of the other
// visible layers. Within 6 screen pixels a box edge or middle jumps onto the line, and the line shows.
import { doc } from "./doc.js";
import { opaqueBounds } from "./pixels.js";
import { scale, toScreen } from "./view.js";

let lines = { x: [], y: [] };
export const guides = { x: [], y: [] };

// Call when a drag starts: the lines of everything except the layers being moved.
export function collectLines(moving = []) {
  const x = [0, doc.width / 2, doc.width], y = [0, doc.height / 2, doc.height];
  for (const layer of doc.layers) {
    if (!layer.visible || layer.kind === "adjust" || moving.includes(layer)) continue;
    const b = opaqueBounds(layer.canvas);
    if (!b) continue;
    x.push(layer.x + b.x, layer.x + b.x + b.w / 2, layer.x + b.x + b.w);
    y.push(layer.y + b.y, layer.y + b.y + b.h / 2, layer.y + b.y + b.h);
  }
  lines = { x, y };
  clearGuides();
}

export const clearGuides = () => { guides.x = []; guides.y = []; };

// The shift that puts the nearest of `values` onto a line of the axis, or 0.
export function snapAxis(axis, values, off = false) {
  guides[axis] = [];
  if (off) return 0;
  const tolerance = 6 / scale();
  let best = null;
  for (const value of values)
    for (const line of lines[axis]) {
      const d = line - value;
      if (Math.abs(d) <= tolerance && (best === null || Math.abs(d) < Math.abs(best))) best = d;
    }
  if (best === null) return 0;
  guides[axis] = lines[axis].filter(line => values.some(value => Math.abs(value + best - line) < 0.5));
  return best;
}

export function drawGuides(ctx) {
  ctx.save();
  ctx.lineWidth = devicePixelRatio;
  ctx.strokeStyle = "#ff3bd4";
  ctx.beginPath();
  for (const x of guides.x) {
    const [sx] = toScreen(x, 0);
    ctx.moveTo(Math.round(sx) + .5, 0);
    ctx.lineTo(Math.round(sx) + .5, ctx.canvas.height);
  }
  for (const y of guides.y) {
    const [, sy] = toScreen(0, y);
    ctx.moveTo(0, Math.round(sy) + .5);
    ctx.lineTo(ctx.canvas.width, Math.round(sy) + .5);
  }
  ctx.stroke();
  ctx.restore();
}

// Two lines across and two down, a third of the box apart: for placing things in a photo.
export function drawThirds(ctx, corners) {
  const at = (u, v) => {
    const [a, b, , d] = corners;
    const c = corners[2];
    // Bilinear point inside the four corners (top-left, top-right, bottom-right, bottom-left).
    const top = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    const bottom = [d[0] + (c[0] - d[0]) * u, d[1] + (c[1] - d[1]) * u];
    return [top[0] + (bottom[0] - top[0]) * v, top[1] + (bottom[1] - top[1]) * v];
  };
  ctx.save();
  ctx.lineWidth = devicePixelRatio;
  ctx.strokeStyle = "rgb(255 255 255 / .55)";
  ctx.beginPath();
  for (const k of [1 / 3, 2 / 3]) {
    ctx.moveTo(...at(k, 0)); ctx.lineTo(...at(k, 1));
    ctx.moveTo(...at(0, k)); ctx.lineTo(...at(1, k));
  }
  ctx.stroke();
  ctx.restore();
}
