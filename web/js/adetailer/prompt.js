// The window for the prompt of a pass: the same editor as the main prompt (colours, weights, tag suggestions).
import { promptField } from "../prompt/editor.js";
import { t } from "../lang/index.js";

const dialog = Object.assign(document.createElement("div"), { id: "ad-prompt", className: "glass", hidden: true });
dialog.setAttribute("role", "dialog");
document.body.append(dialog);
let done = null;

export function closePrompt() {
  if (dialog.hidden) return;
  dialog.hidden = true;
  dialog.replaceChildren();
  done?.();
  done = null;
}

// `onInput` gets every change; `onClose` runs when the window closes.
export function openPrompt({ title, value, placeholder, onInput, onClose }) {
  closePrompt();
  const close = Object.assign(document.createElement("button"), { type: "button", className: "ad-close", textContent: "×", title: t("Закрити") });
  close.addEventListener("click", closePrompt);
  const head = Object.assign(document.createElement("div"), { className: "ad-prompt-head" });
  head.append(Object.assign(document.createElement("h2"), { textContent: title }), close);
  const field = promptField({ value, placeholder, label: title, onInput });
  dialog.setAttribute("aria-label", title);
  dialog.replaceChildren(head, field, Object.assign(document.createElement("p"), { className: "ad-prompt-note",
    textContent: t("Порожньо: береться основний промпт. [PROMPT] вставляє основний промпт у це місце.") }));
  dialog.hidden = false;
  done = onClose;
  field.querySelector("textarea").focus();
}

addEventListener("keydown", event => { if (event.code === "Escape") closePrompt(); });
addEventListener("pointerdown", event => {
  if (!dialog.hidden && !dialog.contains(event.target) && !event.target.closest?.(".ad-prompt-button")) closePrompt();
});
