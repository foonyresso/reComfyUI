// Rectangle selection and the lasso. Shift adds to the selection, Alt takes away, a plain click clears it.
import { doc, record, changed, makeCanvas } from "../doc.js";
import { toScreen } from "../view.js";

let points = null;
let how = "new";

// Sets the selection from a closed path (in picture pixels).
export function selectPath(path, mode = "new") {
  record();
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  if (mode !== "new" && doc.selection) ctx.drawImage(doc.selection, 0, 0);
  ctx.globalCompositeOperation = mode === "remove" ? "destination-out" : "source-over";
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  path.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
  doc.selection = mode === "remove" && !doc.selection ? null : canvas;
  changed("selection");
}

// Sets the selection from the pixels of a canvas placed at x, y (any pixel that is not fully clear is selected).
export function selectPixels(source, x, y, mode = "new") {
  record();
  const shape = makeCanvas();
  const s = shape.getContext("2d");
  s.drawImage(source, x, y);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = "#fff";
  s.fillRect(0, 0, shape.width, shape.height);
  if (mode === "new" || !doc.selection) {
    doc.selection = mode === "remove" ? doc.selection : shape;
  } else {
    const canvas = makeCanvas();
    const ctx = canvas.getContext("2d");
    ctx.drawImage(doc.selection, 0, 0);
    ctx.globalCompositeOperation = mode === "remove" ? "destination-out" : "source-over";
    ctx.drawImage(shape, 0, 0);
    doc.selection = canvas;
  }
  changed("selection");
}

export function selectAll() {
  selectPath([[0, 0], [doc.width, 0], [doc.width, doc.height], [0, doc.height]]);
}

export function deselect() {
  if (!doc.selection) return;
  record();
  doc.selection = null;
  changed("selection");
}

export function invertSelection() {
  record();
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (doc.selection) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(doc.selection, 0, 0);
  }
  doc.selection = canvas;
  changed("selection");
}

const clampX = x => Math.max(0, Math.min(doc.width, x));
const clampY = y => Math.max(0, Math.min(doc.height, y));

function make(shape) {
  const path = () => {
    if (shape === "lasso") return points;
    const [a, b] = [points[0], points.at(-1)];
    const [x1, y1, x2, y2] = [clampX(Math.round(a[0])), clampY(Math.round(a[1])), clampX(Math.round(b[0])), clampY(Math.round(b[1]))];
    return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
  };
  return {
    down(p, event) {
      how = event.shiftKey ? "add" : event.altKey ? "remove" : "new";
      points = [[p.x, p.y]];
    },
    move(p) { if (points) points.push([p.x, p.y]); },
    up(p) {
      if (!points) return;
      points.push([p.x, p.y]);
      const span = Math.max(...points.map(([x, y]) => Math.hypot(x - points[0][0], y - points[0][1])));
      // A click without a drag clears a new selection.
      if (span < 2) { if (how === "new") deselect(); }
      else selectPath(path(), how);
      points = null;
    },
    leave() { points = null; },
    marks(ctx) {
      if (!points || points.length < 2) return;
      ctx.lineWidth = devicePixelRatio;
      ctx.beginPath();
      path().forEach(([x, y], i) => i ? ctx.lineTo(...toScreen(x, y)) : ctx.moveTo(...toScreen(x, y)));
      ctx.closePath();
      ctx.setLineDash([]);
      ctx.strokeStyle = "#000";
      ctx.stroke();
      ctx.setLineDash([4 * devicePixelRatio, 4 * devicePixelRatio]);
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.setLineDash([]);
    },
  };
}

export const marquee = make("rect");
export const lasso = make("lasso");
