// The prompt box is folded down to two lines and a bit (as it is at the start) while the user is not working with it,
// and opens on a click. Only its height changes.
import { positivePrompt, closeSettings } from "./editor.js";

const $ = id => document.getElementById(id);
const [form, editors] = ["form", "editors"].map($);
const isButton = element => element.closest?.("#tools, #box-gear, #surprise");

function set(collapsed) {
  if (form.classList.contains("collapsed") === collapsed) return;
  const settings = collapsed && form.classList.contains("configuring");
  const part = settings ? form : editors; // the settings are higher than the text, so then the whole box folds
  const from = part.offsetHeight;
  for (const animation of part.getAnimations()) animation.cancel();
  form.style.height = ""; // the editor may be in the middle of its own resize
  if (collapsed) closeSettings();
  form.classList.toggle("collapsed", collapsed);
  if (collapsed) form.scrollTop = editors.scrollTop = 0; // the caret may have scrolled them
  if (document.body.classList.contains("still")) return; // animations are switched off
  const property = settings ? "height" : "maxHeight";
  const animation = part.animate([{ [property]: `${from}px` }, { [property]: `${part.offsetHeight}px` }],
    { duration: 220, easing: "ease" });
  // No scrollbar while the box moves: it is only for text that does not fit the open box.
  editors.style.overflowY = "hidden";
  animation.onfinish = animation.oncancel = () => {
    if (!editors.getAnimations().length) editors.style.overflowY = "";
  };
}

// A press on one of the buttons opens the box only with the click: opening at once would move the button
// from under the pointer. The box opens before the button does its own work, so one click is enough.
form.addEventListener("focusin", event => { if (!isButton(event.target)) set(false); });
addEventListener("pointerdown", event => { if (!isButton(event.target)) set(!form.contains(event.target)); }, true);
form.addEventListener("click", event => { if (isButton(event.target)) set(false); }, true);
// Create was asked for, by the button or by Enter. With nothing to draw the box stays open.
form.addEventListener("submit", () => { if (positivePrompt().trim()) set(true); });
