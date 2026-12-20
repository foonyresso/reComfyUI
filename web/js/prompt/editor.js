// The prompt box: positive/negative switch, syntax colours, weights with Ctrl/Cmd+Up/Down, box settings.
import { changeWeight } from "./weights.js";
import { highlight } from "./highlight.js";
import { setupTags } from "./tags.js";

const $ = id => document.getElementById(id);
const [form, box, mirror, negativeButton, gear, panel] =
  ["form", "prompt", "mirror", "negative", "box-gear", "box-settings"].map($);
const negativeField = document.querySelector('[data-key="negative"]');

export const prefs = { highlight: true, complete: true, spaces: true, escape: true,
  ...JSON.parse(localStorage.recomfyBox ?? "{}") };
let negative = sessionStorage.recomfyNegative === "1";

export const positivePrompt = () => negative ? localStorage.recomfyPrompt ?? "" : box.value;

function save() {
  if (negative) {
    negativeField.value = box.value;
    negativeField.dispatchEvent(new Event("input"));
  } else localStorage.recomfyPrompt = box.value;
}

function paint() {
  form.classList.toggle("colored", prefs.highlight);
  mirror.innerHTML = prefs.highlight ? highlight(box.value) : "";
  mirror.scrollTop = box.scrollTop;
}

function setMode(on, first = false) {
  if (!first && !negative) localStorage.recomfyPrompt = box.value;
  negative = on;
  if (on) sessionStorage.recomfyNegative = "1";
  else delete sessionStorage.recomfyNegative;
  form.classList.toggle("negative", on);
  negativeButton.setAttribute("aria-pressed", on);
  box.placeholder = on ? "Чого не має бути? (порожньо — автоматично)" : "Що намалювати?";
  box.value = on ? negativeField.value : localStorage.recomfyPrompt ?? "";
  box.dispatchEvent(new Event("input"));
}

box.addEventListener("input", () => { save(); paint(); });
box.addEventListener("scroll", () => { mirror.scrollTop = box.scrollTop; });
// The negative prompt can also be edited in the base settings.
negativeField.addEventListener("input", event => {
  if (negative && event.isTrusted) { box.value = negativeField.value; box.dispatchEvent(new Event("input")); }
});
negativeButton.addEventListener("click", () => { setMode(!negative); box.focus(); });

// Ctrl/Cmd + Up/Down changes the weight of the selected text, or of the tag under the caret.
box.addEventListener("keydown", event => {
  const direction = event.code === "ArrowUp" ? 1 : event.code === "ArrowDown" ? -1 : 0;
  if (!direction || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const result = changeWeight(box.value, box.selectionStart, box.selectionEnd, direction);
  if (!result) return;
  // execCommand keeps the browser's own undo history working.
  box.setSelectionRange(0, box.value.length);
  if (!document.execCommand("insertText", false, result.text)) {
    box.value = result.text;
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }
  box.setSelectionRange(result.start, result.end);
}, true);

// Settings of the box.
function togglePanel(open) {
  panel.classList.toggle("open", open);
  gear.setAttribute("aria-expanded", open);
}
gear.addEventListener("click", () => togglePanel(!panel.classList.contains("open")));
addEventListener("pointerdown", event => {
  if (!panel.contains(event.target) && !gear.contains(event.target)) togglePanel(false);
});
addEventListener("keydown", event => { if (event.code === "Escape") togglePanel(false); });
for (const input of panel.querySelectorAll("[data-pref]")) {
  input.checked = prefs[input.dataset.pref];
  input.addEventListener("change", () => {
    prefs[input.dataset.pref] = input.checked;
    localStorage.recomfyBox = JSON.stringify(prefs);
    paint();
  });
}

setupTags(box, prefs);
setMode(negative, true);
