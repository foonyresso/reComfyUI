// The wall of pictures: columns of tiles, each with a button that copies its tags.
import { t } from "../lang/index.js";

export const safeUrl = url => (typeof url === "string" && url.startsWith("https://") ? url : "");

const icon = name => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
};

export function createGrid(root, { onOpen, onCopy }) {
  root.classList.add("ideas-grid");
  const shown = [];

  function tile(item, index) {
    const box = document.createElement("div");
    box.className = "ideas-tile";
    if (item.width && item.height) box.style.aspectRatio = `${item.width} / ${item.height}`;
    const image = Object.assign(new Image(), { alt: "", loading: "lazy", decoding: "async", referrerPolicy: "no-referrer", src: safeUrl(item.thumb) });
    image.addEventListener("error", () => box.classList.add("broken"));
    const open = Object.assign(document.createElement("button"), { type: "button", className: "open", title: t("Відкрити у повному розмірі") });
    open.setAttribute("aria-label", t("Відкрити у повному розмірі"));
    open.addEventListener("click", () => onOpen(index));
    const copy = Object.assign(document.createElement("button"), { type: "button", className: "copy", title: t("Копіювати теги") });
    copy.setAttribute("aria-label", t("Копіювати теги"));
    copy.append(icon("dup"));
    if (item.tags.length) copy.append(Object.assign(document.createElement("span"), { textContent: item.tags.length }));
    copy.addEventListener("click", () => onCopy(item));
    box.append(image, open, copy);
    return box;
  }

  return {
    items: shown,
    clear() { shown.length = 0; root.replaceChildren(); },
    add(items) {
      const known = new Set(shown.map(item => item.id));
      const fresh = items.filter(item => !known.has(item.id));
      root.append(...fresh.map((item, i) => tile(item, shown.length + i)));
      shown.push(...fresh);
      return fresh.length;
    },
    columns(count) { root.style.setProperty("--cols", count); },
  };
}
