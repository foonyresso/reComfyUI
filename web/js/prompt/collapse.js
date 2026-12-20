// The prompt box folds down to two lines and a bit while the user is not working with it, and opens again on a click.
// Only its height changes. Kept over a live reload.
import { positivePrompt } from "./editor.js";

const $ = id => document.getElementById(id);
const [form, editors] = ["form", "editors"].map($);
const isButton = element => element.closest?.("#tools, #box-gear");

function set(collapsed) {
  if (form.classList.contains("collapsed") === collapsed) return;
  const from = editors.offsetHeight;
  for (const animation of editors.getAnimations()) animation.cancel();
  form.style.height = ""; // the editor may be in the middle of its own resize
  form.classList.toggle("collapsed", collapsed);
  if (collapsed) {
    form.scrollTop = editors.scrollTop = 0; // the caret may have scrolled them
    sessionStorage.recomfyCollapsed = "1";
  } else delete sessionStorage.recomfyCollapsed;
  if (document.body.classList.contains("still")) return; // animations are switched off
  editors.animate([{ maxHeight: `${from}px` }, { maxHeight: `${editors.offsetHeight}px` }],
    { duration: 220, easing: "ease" });
}

// A press on one of the buttons opens the box only with the click: opening at once would move the button
// from under the pointer.
form.addEventListener("focusin", event => { if (!isButton(event.target)) set(false); });
addEventListener("pointerdown", event => { if (!isButton(event.target)) set(!form.contains(event.target)); }, true);
form.addEventListener("click", event => { if (isButton(event.target)) set(false); });
// Create was asked for, by the button or by Enter. With nothing to draw the box stays open.
form.addEventListener("submit", () => { if (positivePrompt().trim()) set(true); });

if (sessionStorage.recomfyCollapsed) set(true);
