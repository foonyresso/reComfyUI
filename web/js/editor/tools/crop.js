// Crop (C): a frame over the picture with a rule-of-thirds grid. Drag its sides or corners, drag inside to move it,
// drag outside (or anywhere while it is still the whole picture) to draw a new one; its edges stick like the transform box's (Ctrl/Cmd: no sticking).
// Enter crops the picture to it, Escape puts the frame back around the whole picture. Layers keep the pixels
// outside the frame, so moving a layer later shows them again; a frame bigger than the picture adds empty room.
import { doc, record, changed, makeCanvas } from "../doc.js";
import { toScreen, scale } from "../view.js";
import { collectLines, snapAxis, clearGuides, drawGuides, drawThirds } from "../snap.js";

let rect = null;  // { x, y, w, h } in picture pixels
let size = "";    // the picture size the frame was made for
let drag = null;

function frame() {
  const key = `${doc.width}x${doc.height}`;
  if (!rect || size !== key) {
    rect = { x: 0, y: 0, w: doc.width, h: doc.height };
    size = key;
  }
  return rect;
}

const changedFrame = () => rect && size === `${doc.width}x${doc.height}`
  && (rect.x || rect.y || rect.w !== doc.width || rect.h !== doc.height);
export const cropping = () => !!changedFrame();

export function resetCrop() {
  if (!changedFrame()) return false;
  rect = null;
  return true;
}

export function applyCrop() {
  if (!changedFrame()) return false;
  const x = Math.round(rect.x), y = Math.round(rect.y), w = Math.max(1, Math.round(rect.w)), h = Math.max(1, Math.round(rect.h));
  record();
  const cut = canvas => {
    if (!canvas) return canvas;
    const next = makeCanvas(w, h);
    next.getContext("2d").drawImage(canvas, -x, -y);
    return next;
  };
  for (const layer of doc.layers) {
    layer.x -= x;
    layer.y -= y;
    layer.mask = cut(layer.mask);
  }
  doc.selection = cut(doc.selection);
  doc.width = w;
  doc.height = h;
  rect = null;
  changed("all");
  return true;
}

function hit(p) {
  const r = frame(), tol = 8 / scale();
  const hx = Math.abs(p.x - r.x) <= tol ? -1 : Math.abs(p.x - (r.x + r.w)) <= tol ? 1 : 0;
  const hy = Math.abs(p.y - r.y) <= tol ? -1 : Math.abs(p.y - (r.y + r.h)) <= tol ? 1 : 0;
  const near = p.x >= r.x - tol && p.x <= r.x + r.w + tol && p.y >= r.y - tol && p.y <= r.y + r.h + tol;
  if (near && (hx || hy)) return [hx, hy];
  // While the frame is the whole picture, a drag inside draws a new one.
  if (!changedFrame()) return "new";
  return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h ? "move" : "new";
}

const cursors = { "-1,-1": "nwse-resize", "1,1": "nwse-resize", "1,-1": "nesw-resize", "-1,1": "nesw-resize",
  "0,-1": "ns-resize", "0,1": "ns-resize", "-1,0": "ew-resize", "1,0": "ew-resize" };

export const crop = {
  down(p) {
    if (!doc.width) return;
    drag = { what: hit(p), from: p, start: { ...frame() } };
    collectLines();
  },
  move(p, event) {
    if (!drag) return;
    const free = event.ctrlKey || event.metaKey;
    const s = drag.start;
    if (drag.what === "move") {
      let x = s.x + p.x - drag.from.x, y = s.y + p.y - drag.from.y;
      x += snapAxis("x", [x, x + s.w / 2, x + s.w], free);
      y += snapAxis("y", [y, y + s.h / 2, y + s.h], free);
      Object.assign(rect, { x, y });
    } else if (drag.what === "new") {
      const px = p.x + snapAxis("x", [p.x], free), py = p.y + snapAxis("y", [p.y], free);
      const fx = drag.from.x, fy = drag.from.y;
      Object.assign(rect, { x: Math.min(fx, px), y: Math.min(fy, py), w: Math.max(1, Math.abs(px - fx)), h: Math.max(1, Math.abs(py - fy)) });
    } else {
      const [hx, hy] = drag.what;
      let { x, y, w, h } = s;
      if (hx) {
        const edge = p.x + snapAxis("x", [p.x], free);
        if (hx < 0) { w = Math.max(1, s.x + s.w - edge); x = s.x + s.w - w; } else w = Math.max(1, edge - s.x);
      } else snapAxis("x", [], true);
      if (hy) {
        const edge = p.y + snapAxis("y", [p.y], free);
        if (hy < 0) { h = Math.max(1, s.y + s.h - edge); y = s.y + s.h - h; } else h = Math.max(1, edge - s.y);
      } else snapAxis("y", [], true);
      Object.assign(rect, { x, y, w, h });
    }
  },
  up() { drag = null; clearGuides(); },
  leave() { drag = null; clearGuides(); },
  cursor(p) {
    if (!doc.width) return "default";
    const what = hit(p);
    return what === "move" ? "move" : what === "new" ? "crosshair" : cursors[what.join()];
  },
  marks(ctx) {
    if (!doc.width) return;
    const r = frame();
    const [x1, y1] = toScreen(r.x, r.y), [x2, y2] = toScreen(r.x + r.w, r.y + r.h);
    // Darken what is cut away.
    ctx.save();
    ctx.fillStyle = "rgb(0 0 0 / .5)";
    ctx.beginPath();
    ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.rect(x1, y1, x2 - x1, y2 - y1);
    ctx.fill("evenodd");
    ctx.restore();
    drawThirds(ctx, [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]);
    ctx.lineWidth = devicePixelRatio;
    ctx.strokeStyle = "#fff";
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    // Corner brackets, like Photoshop's.
    const len = 14 * devicePixelRatio;
    ctx.lineWidth = 3 * devicePixelRatio;
    ctx.beginPath();
    for (const [cx, cy, sx, sy] of [[x1, y1, 1, 1], [x2, y1, -1, 1], [x2, y2, -1, -1], [x1, y2, 1, -1]]) {
      ctx.moveTo(cx + sx * len, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + sy * len);
    }
    ctx.stroke();
    drawGuides(ctx);
  },
};
