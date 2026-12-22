// The prompt box: up to four fields that continue each other, the negative switch,
// syntax colours, weights with Ctrl/Cmd+Up/Down, and the box settings (shown in the box itself).
import { changeWeight } from "./weights.js";
import { highlight } from "./highlight.js";
import { setupTags, attachTags } from "./tags.js";
import { setupColors } from "./colors.js";
import { fixPrompt, setupAutofix, FIX_DEFAULTS } from "./autofix.js";
import { loadWildcards } from "../dynamic.js";
import { t } from "../lang/index.js";
import { addReset } from "../reset/button.js";
import { setField } from "../reset/fields.js";

const $ = id => document.getElementById(id);
const [form, editors, splitButton, negativeButton, gear] = ["form", "editors", "split", "negative", "box-gear"].map($);
const negativeField = document.querySelector('[data-key="negative"]');
const MAX = 4;

const stored = JSON.parse(localStorage.recomfyBox ?? "{}");
// Autocorrection became on by default: a copy saved while it was off by default is switched on once.
if (!stored.fixDefault) Object.assign(stored, { autofix: true, fixDefault: true });
const DEFAULTS = { ...FIX_DEFAULTS, highlight: true, complete: true, spaces: true, escape: true, dynamic: true };
export const prefs = { ...DEFAULTS, ...stored };

let segments = JSON.parse(localStorage.recomfySegments ?? "null") ?? [""];
let negative = sessionStorage.recomfyNegative === "1";
let dragged = -1;
let lastBox = null;
let redrawColors = () => {};

const clean = text => text.trim().replace(/[,.\s]+$/, "");
// The fields are one prompt: the text of each follows the one before.
export const positivePrompt = () => segments.map(text => clean(fixPrompt(text, prefs))).filter(Boolean).join(", ");
const texts = () => negative ? [negativeField.value] : segments;

function save() {
  localStorage.recomfySegments = JSON.stringify(segments);
  delete localStorage.recomfyPrompt; // the key of the one-line prompt box
}

function paint(box) {
  const mirror = box.previousElementSibling;
  mirror.innerHTML = prefs.highlight ? highlight(box.value) : "";
  mirror.scrollTop = box.scrollTop;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<use href="#i-${name}"/>`;
  return svg;
}

function render(focus = -1) {
  const list = texts();
  form.classList.toggle("colored", prefs.highlight);
  form.classList.toggle("multi", list.length > 1);
  editors.replaceChildren(...list.map((text, i) => {
    const part = document.createElement("div");
    part.className = "seg";
    part.dataset.i = i;
    const head = document.createElement("div");
    head.className = "seg-head";
    const grip = Object.assign(document.createElement("span"), { className: "grip", title: t("Перетягни, щоб поміняти місцями") });
    grip.append(icon("grip"));
    grip.addEventListener("pointerdown", () => { part.draggable = true; });
    const close = Object.assign(document.createElement("button"), { type: "button", title: t("Закрити поле") });
    close.setAttribute("aria-label", t("Закрити поле"));
    close.append(icon("close"));
    close.addEventListener("click", () => animated(() => { segments.splice(i, 1); save(); render(Math.max(0, i - 1)); }));
    head.append(grip, close);
    const wrap = Object.assign(document.createElement("div"), { className: "editor" });
    const mirror = Object.assign(document.createElement("pre"), { className: "mirror" });
    mirror.setAttribute("aria-hidden", "true");
    const box = Object.assign(document.createElement("textarea"), { rows: 1, value: text, spellcheck: false });
    box.setAttribute("aria-label", t(negative ? "Негативний промпт" : "Промпт"));
    box.placeholder = t(negative ? "Чого не має бути? (порожньо — нічого не додається)" : i ? "Далі…" : "Що намалювати?");
    wrap.append(mirror, box);
    part.append(head, wrap);
    part.addEventListener("dragstart", event => { dragged = i; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", ""); });
    part.addEventListener("dragover", event => { if (dragged >= 0) { event.preventDefault(); part.classList.add("over"); } });
    part.addEventListener("dragleave", () => part.classList.remove("over"));
    part.addEventListener("dragend", () => { dragged = -1; part.draggable = false; for (const s of editors.children) s.classList.remove("over"); });
    part.addEventListener("drop", event => {
      event.preventDefault();
      if (dragged < 0 || dragged === i) return;
      segments.splice(i, 0, segments.splice(dragged, 1)[0]);
      dragged = -1;
      save();
      render();
    });
    return part;
  }));
  const boxes = editors.querySelectorAll("textarea");
  boxes[0].id = "prompt"; // the first field keeps the id the window check looks for
  boxes.forEach(paint);
  if (focus >= 0) boxes[Math.min(focus, boxes.length - 1)].focus();
  splitButton.disabled = negative || segments.length >= MAX;
  splitButton.title = t(negative ? "Поля є лише у звичайному промпті" : segments.length >= MAX ? "Найбільше чотири поля" : "Додати ще одне поле промпту");
  // Heights are set by app.js when it hears an input.
  editors.dispatchEvent(new Event("input"));
}

editors.addEventListener("input", event => {
  const box = event.target;
  if (!(box instanceof HTMLTextAreaElement)) return;
  const i = [...editors.children].indexOf(box.closest(".seg"));
  if (negative) {
    negativeField.value = box.value;
    negativeField.dispatchEvent(new Event("input"));
  } else {
    segments[i] = box.value;
    save();
  }
  paint(box);
});
// Autocorrection works when the caret leaves a field, so that nothing jumps while the user types.
editors.addEventListener("focusout", event => {
  const box = event.target;
  if (!(box instanceof HTMLTextAreaElement) || !prefs.autofix) return;
  const fixed = fixPrompt(box.value, prefs);
  if (fixed === box.value) return;
  box.value = fixed;
  box.dispatchEvent(new Event("input", { bubbles: true }));
});
editors.addEventListener("scroll", event => { if (event.target instanceof HTMLTextAreaElement) paint(event.target); }, true);

// Runs `change` and lets the box grow or shrink to its new height instead of jumping.
function animated(change) {
  const from = form.offsetHeight;
  form.style.transition = "none";
  form.style.height = "";
  change();
  const to = form.offsetHeight;
  if (from === to) return;
  form.style.height = `${from}px`;
  form.offsetHeight; // applies the start height
  form.style.transition = "";
  form.style.height = `${to}px`;
  const done = event => {
    if (event.target !== form) return;
    form.style.height = "";
    form.removeEventListener("transitionend", done);
  };
  form.addEventListener("transitionend", done);
}

function configure(open) {
  if (form.classList.contains("configuring") === open) return;
  animated(() => {
    form.classList.toggle("configuring", open);
    gear.setAttribute("aria-pressed", open);
    if (open) redrawColors();
  });
  if (!open) editors.querySelector("textarea")?.focus();
}

// The folded box shows the text, so the settings are left when it folds (collapse.js).
export function closeSettings() {
  form.classList.remove("configuring");
  gear.setAttribute("aria-pressed", false);
}

function setMode(on) {
  negative = on;
  if (on) sessionStorage.recomfyNegative = "1";
  else delete sessionStorage.recomfyNegative;
  form.classList.toggle("negative", on);
  negativeButton.setAttribute("aria-pressed", on);
  configure(false);
  render(0);
}

// Puts a whole prompt into the box: from an image's record, or from pasted text.
export function setPrompt(text) {
  segments = [text];
  save();
  setMode(false);
}

// All fields of the positive prompt at once, for blocks that write into the box and can take it back.
export const promptFields = () => [...segments];
export function setPromptFields(list) {
  animated(() => { segments = list.length ? [...list] : [""]; save(); setMode(false); });
}

negativeButton.addEventListener("click", () => animated(() => setMode(!negative)));
splitButton.addEventListener("click", () => {
  configure(false);
  animated(() => {
    segments.push("");
    save();
    render(segments.length - 1);
  });
});
gear.addEventListener("click", () => configure(!form.classList.contains("configuring")));

// Ctrl/Cmd + Up/Down changes the weight of the selected text, or of the tag under the caret.
function weightKeys(event) {
  const box = event.target;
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
}
editors.addEventListener("keydown", weightKeys, true);

// A prompt field for other blocks (the ADetailer passes): the same colours, weights and tag suggestions.
export function promptField({ value = "", placeholder = "", label = "", onInput = () => {} }) {
  const outer = Object.assign(document.createElement("div"), { className: "prompt-field" });
  outer.classList.toggle("colored", prefs.highlight);
  const wrap = Object.assign(document.createElement("div"), { className: "editor" });
  const mirror = Object.assign(document.createElement("pre"), { className: "mirror" });
  mirror.setAttribute("aria-hidden", "true");
  const box = Object.assign(document.createElement("textarea"), { rows: 2, value, placeholder, spellcheck: false });
  box.setAttribute("aria-label", label);
  wrap.append(mirror, box);
  outer.append(wrap);
  box.addEventListener("input", () => { paint(box); onInput(box.value); });
  box.addEventListener("scroll", () => { mirror.scrollTop = box.scrollTop; });
  box.addEventListener("keydown", weightKeys, true);
  attachTags(wrap, prefs, outer);
  paint(box);
  return outer;
}

addEventListener("keydown", event => {
  if (event.code === "Escape" && form.classList.contains("configuring")) configure(false);
});

// The tabs and switches of the box settings.
const tabs = [...document.querySelectorAll("#box-tabs [data-tab]")];
function openTab(name) {
  for (const tab of tabs) tab.setAttribute("aria-selected", tab.dataset.tab === name);
  for (const pane of document.querySelectorAll("#box-settings .tab")) pane.hidden = pane.dataset.pane !== name;
  sessionStorage.recomfyBoxTab = name;
}
for (const tab of tabs) tab.addEventListener("click", () => openTab(tab.dataset.tab));
openTab(sessionStorage.recomfyBoxTab ?? "syntax");

const saveBox = () => { localStorage.recomfyBox = JSON.stringify(prefs); };
redrawColors = setupColors(prefs, saveBox);

for (const input of document.querySelectorAll("[data-pref]")) {
  input.checked = prefs[input.dataset.pref];
  input.addEventListener("change", () => {
    prefs[input.dataset.pref] = input.checked;
    saveBox();
    form.classList.toggle("colored", prefs.highlight);
    editors.querySelectorAll("textarea").forEach(paint);
  });
}

// Each tab resets its own switches; the first one also has the colours.
for (const pane of document.querySelectorAll("#box-settings .tab"))
  addReset(pane, "Повернути типові налаштування цієї вкладки. Промпт, файли тегів і списки не змінюються.", () => {
    for (const input of pane.querySelectorAll("[data-pref]")) setField(input, DEFAULTS[input.dataset.pref]);
    if (pane.dataset.pane === "syntax") $("hl-reset").click();
  });

editors.addEventListener("focusin", event => { if (event.target instanceof HTMLTextAreaElement) lastBox = event.target; });

// The lists the user has, as buttons that put __name__ into the prompt.
loadWildcards().then(found => {
  const names = Object.keys(found).sort();
  $("wild-hint").textContent = names.length ? t("Твої списки ({0}). Натисни, щоб вставити в промпт:", names.length)
    : t("Списків ще немає. Щоб зробити перший, поклади текстовий файл hair.txt (один варіант у рядку) у папку wildcards. Тоді в промпті пиши __hair__.");
  $("wild-list").replaceChildren(...names.map(name => {
    const chip = Object.assign(document.createElement("button"), { type: "button", textContent: `__${name}__` });
    chip.addEventListener("click", () => {
      configure(false);
      const box = (lastBox?.isConnected ? lastBox : null) ?? editors.querySelector("textarea");
      box.focus();
      if (!document.execCommand("insertText", false, chip.textContent)) {
        box.setRangeText(chip.textContent, box.selectionStart, box.selectionEnd, "end");
        box.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    return chip;
  }));
});

setupTags(editors, prefs);
setupAutofix(prefs);
form.classList.toggle("negative", negative);
negativeButton.setAttribute("aria-pressed", negative);
render();
