// The healing brush and content-aware fill: an area is filled from the picture around it (inpaint.js).
// Both look at all visible layers. Healing paints the result into the active layer; the fill puts it on a new layer.
import { doc, activeLayer, record, changed, makeCanvas, writable, cover, insert, newLayer, nextName } from "./doc.js";
import { flatten } from "./render.js";
import { fillHole, bounds } from "./inpaint.js";
import { t } from "../lang/index.js";

// The filled pixels for the hole (a canvas the size of the picture, alpha = fill), as a canvas the size of
// the picture with only the hole painted, or null for an empty hole.
function filled(holeCanvas) {
  const { width, height } = doc;
  const alpha = holeCanvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, width, height).data;
  const full = new Uint8Array(width * height);
  for (let i = 0; i < full.length; i++) full[i] = alpha[i * 4 + 3] > 8 ? 1 : 0;
  const [hx, hy, hw, hh] = bounds(full, width, height);
  if (!hw) return null;
  // Enough picture around the hole to fill it from.
  const margin = Math.round(Math.max(hw, hh) * 1.2) + 12;
  const x = Math.max(0, hx - margin), y = Math.max(0, hy - margin);
  const w = Math.min(width, hx + hw + margin) - x, h = Math.min(height, hy + hh + margin) - y;
  const area = makeCanvas(w, h);
  const ctx = area.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(flatten(), -x, -y);
  const data = ctx.getImageData(0, 0, w, h);
  const hole = new Uint8Array(w * h);
  // One pixel wider, so the edge of a spot goes too.
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const gx = xx + x, gy = yy + y;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ax = gx + dx, ay = gy + dy;
      if (ax >= 0 && ay >= 0 && ax < width && ay < height && full[ay * width + ax]) { hole[yy * w + xx] = 1; break; }
    }
  }
  fillHole(data.data, hole, w, h);
  for (let i = 0; i < hole.length; i++) if (!hole[i]) data.data[i * 4 + 3] = 0;
  ctx.putImageData(data, 0, 0);
  const out = makeCanvas();
  out.getContext("2d").drawImage(area, x, y);
  return out;
}

// The healing brush's stroke: the active layer gets the fill where the stroke went.
export function heal(holeCanvas) {
  const layer = activeLayer();
  if (!layer || layer.kind === "adjust") return false;
  const result = filled(holeCanvas);
  if (!result) return false;
  record();
  if (layer.kind === "text") { layer.kind = "pixel"; delete layer.text; }
  cover(layer);
  writable(layer).getContext("2d").drawImage(result, -layer.x, -layer.y);
  changed();
  return true;
}

// Shift+Backspace or the button: the selection is filled from around it, on a new layer above the active one.
export function contentAwareFill() {
  if (!doc.selection) return false;
  const result = filled(doc.selection);
  if (!result) return false;
  record();
  insert(newLayer({ name: nextName(t("Заливка")), canvas: result }));
  changed("layers");
  return true;
}
