// The card with everything known about an image: prompt, negative, settings, and the buttons.
// Used by the ⓘ overlay and by the PNG Info tab. `meta` comes from parse.js; null means "nothing found".
import { toText } from "./parse.js";
import { copy } from "./clipboard.js";
import { buildGroups } from "./groups.js";
import { t } from "../lang/index.js";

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

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// A small round button with an icon only.
function iconButton(name, label, onClick, className = "") {
  const node = button("", onClick, `tool ${className}`);
  node.title = node.ariaLabel = label;
  node.innerHTML = icon(name);
  return node;
}

function copyButton(text) {
  return iconButton("dup", t("Скопіювати текст"), async node => {
    if (!await copy(text())) return;
    node.classList.add("done");
    setTimeout(() => node.classList.remove("done"), 1000);
  });
}

// The arrow: puts this part into the generator. Dimmed when the generator has nowhere to put it yet.
function sendButton(parts, onSend, title) {
  const node = iconButton("send", parts ? title : t("Поки нема куди передати"), button => {
    onSend(parts, false);
    button.classList.add("done");
    setTimeout(() => button.classList.remove("done"), 1000);
  }, "send");
  node.disabled = !parts || !onSend;
  return node;
}

// A spoiler: closed until the user opens it.
function group(g, onSend) {
  const box = el(g.open ? "section" : "details", g.open ? "group plain" : "group");
  const head = el(g.open ? "div" : "summary", "group-head");
  head.append(el("h3", "", g.title));
  const tools = el("span", "tools");
  tools.addEventListener("click", event => event.preventDefault()); // buttons do not open or close a spoiler
  if (g.text) tools.append(copyButton(() => g.text));
  tools.append(sendButton(g.send, onSend, t("Передати в генератор")));
  head.append(tools);
  box.append(head);
  if (g.text) box.append(el("p", "text", g.text));
  else {
    const grid = el("div", "rows");
    for (const row of g.items) {
      const line = el("div", "row");
      line.append(el("span", "name", row.name), el("span", "value", row.value), sendButton(row.send, onSend, t("Передати в генератор")));
      grid.append(line);
    }
    box.append(grid);
  }
  return box;
}

// options: { onClose } shows the cross; onSend(parts, whole) is called by the arrows (whole is false) and by the
// buttons at the bottom (true). `parts` is { positive?, negative?, settings? }, as sendToGenerator takes it.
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
  for (const g of buildGroups(meta, t)) body.append(group(g, onSend));
  panel.append(body);

  const bar = el("div", "info-bar");
  const copyAll = button("", async node => {
    if (!await copy(toText(meta))) return;
    node.classList.add("done");
    setTimeout(() => node.classList.remove("done"), 1000);
  });
  copyAll.innerHTML = `${icon("dup")} `;
  copyAll.append(t("Копіювати все"));
  bar.append(copyAll);
  if (onSend) {
    const { positive, negative, settings } = meta;
    bar.append(button(t("Без промпту"), () => onSend({ settings }, true)),
      button(t("Передати все"), () => onSend({ positive, negative, settings }, true), "primary"));
  }
  panel.append(bar);
  return panel;
}
