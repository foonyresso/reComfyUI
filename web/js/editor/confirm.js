// What waits for an answer: a transform or a crop to keep or take back, text being typed, a selection to drop.
// The toolbar's tick and cross (setPending) and the Enter / Escape keys (keys.js) both end here.
import { doc } from "./doc.js";
import { commitTransform, cancelTransform, transforming } from "./tools/transform.js";
import { cropping, applyCrop, resetCrop } from "./tools/crop.js";
import { isTyping, finishText } from "./tools/text.js";
import { deselect } from "./tools/select.js";
import { setPending } from "../toolbar.js";

export function applyPending() {
  if (transforming()) return commitTransform();
  if (cropping()) return applyCrop();
  if (isTyping()) { finishText(); return true; }
  return false;
}
export function cancelPending() {
  if (transforming()) return cancelTransform();
  if (cropping()) return resetCrop();
  if (isTyping()) { finishText(); return true; }
  if (doc.selection) { deselect(); return true; }
  return false;
}

addEventListener("recomfy:apply", applyPending);
addEventListener("recomfy:cancel", cancelPending);

// The state changes with drags, keys and undo; checking it once a frame in i2i is cheap and misses nothing.
let shown = "";
function watch() {
  if (document.body.dataset.mode === "t2i") return void (shown = "");
  const busy = transforming() || cropping() || isTyping();
  const state = `${busy}:${busy || !!doc.selection}`;
  if (state !== shown) {
    shown = state;
    setPending(busy, busy || !!doc.selection);
  }
  requestAnimationFrame(watch);
}
addEventListener("recomfy:mode", () => { if (!shown) requestAnimationFrame(watch); });
requestAnimationFrame(watch);
