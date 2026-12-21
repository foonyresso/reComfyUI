// The editor's shortcuts, Photoshop's where it has one. Cmd on macOS, Ctrl elsewhere; keys by event.code,
// so they work with any keyboard layout. Only in i2i, on the Generation screen, outside text fields.
import { doc, stepBack, stepForward } from "./doc.js";
import * as act from "./actions.js";
import { copy, cut } from "./clipboard.js";
import { contentAwareFill } from "./repair.js";
import { selectAll, deselect, invertSelection } from "./tools/select.js";
import { nudge, commitTransform, cancelTransform, transforming } from "./tools/transform.js";
import { cropping, applyCrop, resetCrop } from "./tools/crop.js";
import { isTyping } from "./tools/text.js";
import { prefs, savePrefs } from "./prefs.js";
import { refreshOptions } from "./options.js";
import { choose } from "../toolbar.js";

const generation = document.getElementById("generation");
const typing = "input, textarea, select, [contenteditable]";

export const editorActive = () => document.body.dataset.mode === "i2i" && !generation.inert
  && !document.querySelector("dialog[open]") && !isTyping();

const letters = { KeyV: "transform", KeyM: "marquee", KeyL: "lasso", KeyB: "brush", KeyE: "eraser", KeyT: "text", KeyH: "hand", KeyI: "picker", KeyW: "wand", KeyJ: "heal", KeyC: "crop" };

function withMod(code, shift) {
  switch (code) {
    case "KeyZ": return shift ? stepForward() : stepBack();
    case "KeyY": return stepForward();
    case "KeyJ": return act.duplicate(shift);
    case "KeyC": return copy(shift);
    case "KeyX": return cut();
    case "KeyA": return selectAll();
    case "KeyD": return deselect();
    case "KeyI": return shift ? invertSelection() : false;
    case "KeyE": return shift ? act.mergeVisible() : act.mergeDown();
    case "KeyN": return shift ? act.addLayer() : false;
    case "KeyT": return shift ? false : choose("transform");
    case "BracketRight": return act.shift(1);
    case "BracketLeft": return act.shift(-1);
    default: return false;
  }
}

function plain(event) {
  const { code } = event;
  if (letters[code] && !event.altKey) return choose(letters[code]);
  if (code === "BracketLeft" || code === "BracketRight") {
    const k = code === "BracketRight" ? 1.15 : 1 / 1.15;
    prefs.size = Math.max(1, Math.min(500, Math.round(prefs.size * k + (k > 1 ? 1 : -1))));
    savePrefs();
    return refreshOptions();
  }
  if (code === "Delete" || code === "Backspace") {
    if (event.altKey) return act.fill(prefs.color);
    if (event.shiftKey) return contentAwareFill();
    return act.clearSelected() || act.remove();
  }
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[code] && document.body.dataset.tool === "transform") {
    const step = event.shiftKey ? 10 : 1;
    return nudge(arrows[code][0] * step, arrows[code][1] * step);
  }
  return false;
}

addEventListener("keydown", event => {
  if (event.isComposing || event.defaultPrevented || !editorActive()) return;
  if (event.target.closest?.(typing)) return;
  const mod = event.ctrlKey || event.metaKey;
  if (!doc.width && !(mod && /Key[ZY]/.test(event.code))) return;
  const done = mod ? withMod(event.code, event.shiftKey) : plain(event);
  if (done !== false) event.preventDefault();
});

// Enter keeps a transform or a crop and Escape takes it back, before the page's own Enter (Create) and Escape (Stop).
addEventListener("keydown", event => {
  if (!editorActive() || event.target.closest?.(typing) || !(transforming() || cropping())) return;
  const enter = event.code === "Enter" || event.code === "NumpadEnter";
  if (!enter && event.code !== "Escape") return;
  const done = transforming() ? (enter ? commitTransform() : cancelTransform()) : (enter ? applyCrop() : resetCrop());
  if (done) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

addEventListener("recomfy:undo", stepBack);
addEventListener("recomfy:redo", stepForward);
