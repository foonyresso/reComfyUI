// The wall of pictures: columns of tiles, each with a button that copies its tags and one that sends it to the Tagger.
import { t } from "../lang/index.js";
import { lazyTiles } from "../tiles/lazy.js";
import { taggerButton } from "../tagger/button.js";

const safeUrl = url => (typeof url === "string" && (url.startsWith("https://") || url.startsWith("api/")) ? url : "");

const icon = name => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
};

export function createGrid(root, { onOpen, onCopy, scroller }) {
  root.classList.add("ideas-grid");
  const lazy = lazyTiles(scroller);
  const shown = [];
  const known = new Set(); // ids and file hashes of what is on the wall
  const boxes = [];
  let count = 4;
  let heights = [];
  let cols = [];

  // Masonry by hand: each new tile goes under the shortest column, so tiles that arrive later always land at the bottom.
  function layout(list) {
    for (const box of list) {
      const at = heights.indexOf(Math.min(...heights));
      cols[at].append(box);
      heights[at] += box.ratio;
    }
  }
  function rebuild() {
    cols = Array.from({ length: count }, () => Object.assign(document.createElement("div"), { className: "ideas-col" }));
    heights = cols.map(() => 0);
    root.replaceChildren(...cols);
    layout(boxes);
  }

  function tile(item, index) {
    const box = document.createElement("div");
    box.className = "ideas-tile";
    box.ratio = item.width && item.height ? item.height / item.width : 1.3;
    if (item.width && item.height) box.style.aspectRatio = `${item.width} / ${item.height}`;
    const image = Object.assign(new Image(), { alt: "", loading: "lazy", decoding: "async", referrerPolicy: "no-referrer", src: safeUrl(item.thumb) });
    image.addEventListener("error", () => box.classList.add("broken"));
    const open = Object.assign(document.createElement("button"), { type: "button", className: "open", title: t("Відкрити у повному розмірі") });
    open.setAttribute("aria-label", t("Відкрити у повному розмірі"));
    open.addEventListener("click", () => onOpen(index));
    const copy = Object.assign(document.createElement("button"), { type: "button", className: "copy", title: t("Копіювати теги") });
    copy.setAttribute("aria-label", t("Копіювати теги"));
    copy.append(icon("dup"));
    copy.addEventListener("click", () => {
      copy.classList.add("done");
      setTimeout(() => copy.classList.remove("done"), 1000);
      onCopy(item);
    });
    const site = Object.assign(document.createElement("span"), { className: "site", textContent: item.site ?? "" });
    box.append(image, open, taggerButton(() => [item.full, item.thumb]), copy, site);
    return box;
  }

  return {
    items: shown,
    clear() { shown.length = 0; known.clear(); boxes.length = 0; lazy.clear(); rebuild(); },
    add(items) {
      // The same file on two sites (same md5) is shown once.
      const fresh = items.filter(item => {
        if (known.has(item.id) || (item.md5 && known.has(item.md5))) return false;
        known.add(item.id);
        if (item.md5) known.add(item.md5);
        return true;
      });
      const made = fresh.map((item, i) => tile(item, shown.length + i));
      made.forEach((box, i) => lazy.watch(box, i));
      boxes.push(...made);
      layout(made);
      shown.push(...fresh);
      return fresh.length;
    },
    columns(value) { const n = Number(value); if (n === count && cols.length) return; count = n; rebuild(); },
  };
}
