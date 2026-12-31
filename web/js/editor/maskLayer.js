// The inpaint layer: one pixel layer (`inpaint: true`) that only exists for the inpaint mode, always on top of the
// list. It can only be painted on: the brush leaves a see-through tint (render.js) instead of colour, the eraser
// removes, and what it covers is the mask of an inpaint run. All other layers are edited as in i2i. In i2i this
// layer is inactive and invisible; the pixels stay until the user comes back.
import { doc, events, changed, newLayer, makeCanvas, activeLayer, select } from "./doc.js";
import { choose } from "../toolbar.js";
import { t } from "../lang/index.js";

export const inpaintMode = () => document.body.dataset.mode === "inpaint";
export const inpaintLayer = () => doc.layers.find(layer => layer.inpaint) ?? null;

// Tools that change the pixels of a layer other than by painting: they have nothing to do on the inpaint layer.
const LAYER_TOOLS = ["transform", "heal", "stamp", "text"];
let lastNormal = 0; // the layer that was active before the inpaint layer
const normalLayer = () => doc.layers.find(layer => layer.id === lastNormal && !layer.inpaint)
  ?? doc.layers.findLast(layer => !layer.inpaint) ?? null;

// Called when the mode or the picture changes: makes the layer when needed. `activate`: choose it, ready to paint.
export function syncInpaint(activate = false) {
  if (!doc.width) return;
  let layer = inpaintLayer();
  if (inpaintMode()) {
    if (!layer) {
      layer = newLayer({ name: t("Інпейнт"), inpaint: true });
      doc.layers.push(layer);
    }
    if (activate) {
      select(layer.id);
      if (LAYER_TOOLS.includes(document.body.dataset.tool)) choose("brush");
    }
  } else if (layer && doc.active === layer.id) {
    doc.active = normalLayer()?.id ?? 0;
    doc.picked = [];
  }
  changed("layers");
}

// One of those tools is chosen while the inpaint layer is active: it goes to the picture's own layer.
addEventListener("recomfy:tool", event => {
  const layer = normalLayer();
  if (LAYER_TOOLS.includes(event.detail) && activeLayer()?.inpaint && layer) select(layer.id);
});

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
  if (activeLayer() && !activeLayer().inpaint) lastNormal = doc.active;
  if (inpaintMode() && doc.width && !inpaintLayer()) syncInpaint();
  announce();
});
addEventListener("recomfy:mode", announce);
