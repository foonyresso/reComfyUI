// Puts the layers together into one picture. A brush stroke in progress (`stroke`) is shown on its layer
// or mask before it is committed, so that its opacity does not build up where the stroke crosses itself.
import { doc } from "./doc.js";
import { apply } from "./adjust.js";

export const stroke = { canvas: null, layer: null, onMask: false, erase: false, opacity: 1 };

const pool = [];
function scratch(i) {
  const canvas = pool[i] ??= document.createElement("canvas");
  if (canvas.width !== doc.width || canvas.height !== doc.height) {
    canvas.width = doc.width;
    canvas.height = doc.height;
  }
  const ctx = canvas.getContext("2d");
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return [canvas, ctx];
}

// Draws the stroke onto ctx with the right operation.
function addStroke(ctx, hide) {
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation = hide ? "destination-out" : "source-over";
  ctx.drawImage(stroke.canvas, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

// The layer's mask as it is now, with a stroke on it shown.
function maskOf(layer) {
  if (!layer.mask || !layer.maskOn) return null;
  if (stroke.canvas && stroke.layer === layer && stroke.onMask) {
    const [canvas, ctx] = scratch(2);
    ctx.drawImage(layer.mask, 0, 0);
    addStroke(ctx, stroke.erase);
    return canvas;
  }
  return layer.mask;
}

function pixelsOf(layer) {
  const [canvas, ctx] = scratch(1);
  ctx.drawImage(layer.canvas, layer.x, layer.y);
  if (stroke.canvas && stroke.layer === layer && !stroke.onMask) addStroke(ctx, stroke.erase);
  const mask = maskOf(layer);
  if (mask) {
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0);
  }
  return canvas;
}

// The inpaint layer is not a part of the picture: it is shown as a see-through tint, on screen only, in inpaint mode.
export const INPAINT_TINT = "#ff2d87";
const INPAINT_ALPHA = 0.55;

// Draws the visible layers into ctx (a context the size of the picture, cleared by the caller).
// `overlay`: the inpaint layer is drawn too, as a tint over everything. Without it that layer is left out.
export function compose(ctx, layers = doc.layers, overlay = false) {
  for (const layer of layers) {
    if (layer.inpaint) continue;
    if (!layer.visible || layer.opacity <= 0) continue;
    if (layer.kind === "adjust") {
      const [changed, c] = scratch(3);
      apply(layer.adjust, ctx.canvas, c);
      const mask = maskOf(layer);
      if (mask) {
        c.globalCompositeOperation = "destination-in";
        c.drawImage(mask, 0, 0);
      }
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.adjust.type === "gradient" ? layer.blend : "source-over";
      ctx.drawImage(changed, 0, 0);
    } else {
      const pixels = pixelsOf(layer);
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blend;
      ctx.drawImage(pixels, 0, 0);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  if (!overlay) return;
  for (const layer of layers) {
    if (!layer.inpaint || !layer.visible) continue;
    const pixels = pixelsOf(layer);
    const p = pixels.getContext("2d");
    p.globalCompositeOperation = "source-in";
    p.fillStyle = INPAINT_TINT;
    p.fillRect(0, 0, pixels.width, pixels.height);
    ctx.globalAlpha = INPAINT_ALPHA * layer.opacity;
    ctx.drawImage(pixels, 0, 0);
    ctx.globalAlpha = 1;
  }
}

// A new canvas with all visible layers (or the given ones) put together.
export function flatten(layers) {
  const canvas = document.createElement("canvas");
  canvas.width = doc.width;
  canvas.height = doc.height;
  compose(canvas.getContext("2d"), layers);
  return canvas;
}
