// The inpaint layer: one pixel layer (`inpaint: true`) that only exists for the inpaint mode. The brush paints
// on it with a see-through tint (render.js) instead of colour, the eraser removes, and what it covers is the
// mask of an inpaint run. In i2i it is inactive and invisible; the pixels stay until the user comes back.
import { doc, events, changed, newLayer, makeCanvas, activeLayer } from "./doc.js";
import { t } from "../lang/index.js";

export const inpaintMode = () => document.body.dataset.mode === "inpaint";
export const inpaintLayer = () => doc.layers.find(layer => layer.inpaint) ?? null;

// The layer the brush and the eraser paint on: always the inpaint layer in inpaint mode.
export const paintTarget = () => (inpaintMode() && inpaintLayer()) || activeLayer();

// Called when the mode or the picture changes: makes the layer when needed, and chooses the right active layer.
export function syncInpaint() {
  if (!doc.width) return;
  let layer = inpaintLayer();
  if (inpaintMode()) {
    if (!layer) {
      layer = newLayer({ name: t("Інпейнт"), inpaint: true });
      doc.layers.push(layer);
    }
    if (doc.active !== layer.id) { doc.active = layer.id; doc.picked = []; doc.editMask = false; }
  } else if (layer && doc.active === layer.id) {
    doc.active = doc.layers.findLast(other => !other.inpaint)?.id ?? 0;
    doc.picked = [];
  }
  changed("layers");
}

// What the inpaint layer covers: { white (white on black, like the selection), canvas (its alpha, the size of
// the picture), box: { x, y, w, h } of the painted part } or null when nothing is painted.
export function inpaintMask(feather = 0) {
  const layer = inpaintLayer();
  if (!layer) return null;
  const alpha = makeCanvas();
  const a = alpha.getContext("2d", { willReadFrequently: true });
  a.drawImage(layer.canvas, layer.x, layer.y);
  const data = a.getImageData(0, 0, alpha.width, alpha.height).data;
  let [x1, y1, x2, y2] = [alpha.width, alpha.height, -1, -1];
  for (let i = 3; i < data.length; i += 4) if (data[i] > 8) {
    const [x, y] = [(i >> 2) % alpha.width, Math.floor((i >> 2) / alpha.width)];
    if (x < x1) x1 = x;
    if (x > x2) x2 = x;
    if (y < y1) y1 = y;
    if (y > y2) y2 = y;
  }
  if (x2 < 0) return null;
  // Soft edges: the transition between the old and the new picture is as wide as `feather` px.
  if (feather > 0) {
    const soft = makeCanvas();
    const s = soft.getContext("2d");
    s.filter = `blur(${feather / 2}px)`;
    s.drawImage(alpha, 0, 0);
    a.clearRect(0, 0, alpha.width, alpha.height);
    a.drawImage(soft, 0, 0);
  }
  const white = makeCanvas();
  const w = white.getContext("2d");
  w.fillStyle = "#000";
  w.fillRect(0, 0, white.width, white.height);
  const solid = makeCanvas();
  const s = solid.getContext("2d");
  s.drawImage(alpha, 0, 0);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = "#fff";
  s.fillRect(0, 0, solid.width, solid.height);
  w.drawImage(solid, 0, 0);
  return { white, canvas: alpha, box: { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 } };
}

// Tells the inpaint block what is painted (its box, null for nothing) after every change, so that it can show the
// size of the run while the user paints.
let timer = 0;
function announce() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!inpaintMode() || !doc.width) return;
    const painted = inpaintMask();
    dispatchEvent(new CustomEvent("recomfy:inpaint-area", { detail: { box: painted?.box ?? null, width: doc.width, height: doc.height } }));
  }, 120);
}
events.addEventListener("change", event => {
  if (event.detail === "stroke") return;
  if (inpaintMode() && !inpaintLayer()) syncInpaint();
  announce();
});
addEventListener("recomfy:mode", announce);
