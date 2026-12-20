// The card with everything known about an image: prompt, negative, settings, and the buttons.
// Used by the ⓘ overlay and by the PNG Info tab. `meta` comes from parse.js; null means "nothing found".
import { toText } from "./parse.js";
import { copy } from "./clipboard.js";
import { t } from "../lang/index.js";

const LABELS = {
  model: "Модель", loras: "LoRA", sampler: "Семплер", scheduler: "Розклад (scheduler)", steps: "Кроки",
  cfg: "CFG", seed: "Seed", size: "Розмір", modelHash: "Хеш моделі", vae: "VAE", vaeHash: "Хеш VAE",
  denoise: "Denoise", clipSkip: "Clip skip", time: "Час генерації", version: "Версія",
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick, className = "") {
  const node = el("button", className, label);
  node.type = "button";
  node.addEventListener("click", () => onClick(node));
  return node;
}

// A button that says "Скопійовано" for a moment.
function copyButton(label, text) {
  return button(label, async node => {
    if (!await copy(text())) return;
    node.textContent = t("Скопійовано");
    node.classList.add("done");
    setTimeout(() => { node.textContent = label; node.classList.remove("done"); }, 1200);
  }, "copy");
}

function block(title, text) {
  const part = el("section", "block");
  const head = el("div", "block-head");
  head.append(el("h3", "", title), copyButton(t("Копіювати"), () => text));
  part.append(head, el("p", "text", text));
  return part;
}

// options: { onClose } shows the cross; { onSend } shows "send to the generator".
export function createPanel(meta, { onClose, onSend } = {}) {
  const panel = el("section", "info-card");
  panel.setAttribute("aria-label", t("Інформація про картинку"));
  const head = el("div", "info-head");
  head.append(el("h2", "", t("Інформація про картинку")));
  if (meta) head.append(el("span", "source", meta.source));
  if (onClose) {
    const close = button("", onClose, "close");
    close.title = close.ariaLabel = t("Закрити");
    close.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
    head.append(close);
  }
  panel.append(head);

  const body = el("div", "info-body");
  if (!meta) {
    body.append(el("p", "empty", t("У цій картинці немає даних про створення. Вони є лише в зображеннях з ComfyUI, A1111 і reComfyUI, з даними у файлі.")));
    panel.append(body);
    return panel;
  }
  body.append(block(t("Промпт"), meta.positive || "—"), block(t("Негативний промпт"), meta.negative || "—"));

  const s = { ...meta.settings };
  if (s.width && s.height) s.size = `${s.width}×${s.height}`;
  delete s.width;
  delete s.height;
  const list = (title, entries) => {
    if (!entries.length) return;
    const grid = el("dl", "settings");
    for (const [name, value] of entries) grid.append(el("dt", "", name), el("dd", "", value));
    const part = el("section", "block");
    part.append(el("div", "block-head"), grid);
    part.firstChild.append(el("h3", "", title));
    body.append(part);
  };
  list(t("Налаштування"), Object.entries(s).map(([key, value]) => [t(LABELS[key] ?? key), String(value)]));
  list(t("Інші дані"), Object.entries(meta.extra ?? {}).map(([key, value]) => [key, String(value)]));
  panel.append(body);

  const bar = el("div", "info-bar");
  bar.append(copyButton(t("Копіювати все"), () => toText(meta)));
  if (onSend) bar.append(button(t("Передати в генератор"), () => onSend(meta), "primary"));
  panel.append(bar);
  return panel;
}
