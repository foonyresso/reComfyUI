// The tiles of the Models tab: a filter by kind, a search, and a tile for each file ComfyUI lists.
// A tile's picture and title come from Civitai, asked when the tile scrolls into view.
import { KINDS, loadLists, info, sized, canAdd, inSet, toggleInSet } from "./store.js";
import { keyNotice } from "./key.js";
import { openCard } from "./card.js";
import { t } from "../lang/index.js";

const root = document.querySelector("#models .library");
const bar = root.querySelector(".bar");
const notice = root.querySelector(".notice");
const tiles = root.querySelector(".tiles");
const search = root.querySelector("input[type=search]");
const blurSwitch = root.querySelector("[data-blur]");
let kind = localStorage.recomfyModelsKind ?? "checkpoints";
let lists = {};
let seen = null;

const blur = () => blurSwitch.checked;
blurSwitch.checked = localStorage.recomfyModelsBlur !== "0";
blurSwitch.addEventListener("change", () => {
  localStorage.recomfyModelsBlur = blurSwitch.checked ? "1" : "0";
  tiles.classList.toggle("blur-adult", blurSwitch.checked);
});
tiles.classList.toggle("blur-adult", blurSwitch.checked);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const baseName = name => name.replace(/\.[^.\\/]+$/, "").split(/[\\/]/).pop();

async function fill(tile, name) {
  // The first look at a big file takes a while: it is read to get its hash, then Civitai is asked.
  tile.classList.add("loading");
  const data = await info(kind, name);
  tile.classList.remove("loading");
  if (data.error === "key") {
    notice.replaceChildren(keyNotice());
    notice.hidden = false;
    tile.classList.add("locked");
    return;
  }
  if (data.error) return tile.classList.add("offline");
  if (!data.found) return tile.classList.add("unknown");
  tile.querySelector("b").textContent = data.name ?? baseName(name);
  tile.querySelector(".base").textContent = data.baseModel ?? "";
  const first = data.images.find(i => !i.video);
  if (first) {
    const img = el("img", { src: sized(first.url, 450), alt: "", loading: "lazy" });
    if (first.nsfw >= 4) { tile.classList.add("adult"); tile.querySelector(".open").append(el("span", { className: "age", textContent: "18+" })); }
    tile.querySelector(".open").prepend(img);
  }
}

// The "+" of each tile shows whether the file is in the active set.
function marks() {
  for (const tile of tiles.querySelectorAll(".tile")) {
    const add = tile.querySelector(".add");
    if (!add) continue;
    const on = inSet(kind, tile.dataset.name);
    tile.classList.toggle("active", on);
    add.textContent = on ? "✓" : "+";
    add.title = on ? t("Прибрати з активного набору") : t("Додати до активного набору");
    add.setAttribute("aria-pressed", on);
  }
}

function render() {
  const found = (lists[kind] ?? []).filter(n => n.toLowerCase().includes(search.value.trim().toLowerCase()));
  seen?.disconnect();
  seen = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { seen.unobserve(entry.target); fill(entry.target, entry.target.dataset.name); }
  }, { root: tiles, rootMargin: "300px" });
  tiles.replaceChildren(...found.map(name => {
    const open = el("button", { type: "button", className: "open", title: name }, el("span", { className: "base" }), el("b", { textContent: baseName(name) }));
    open.dataset.wait = t("Рахую хеш і шукаю на Civitai…");
    const tile = el("div", { className: "tile" }, open);
    tile.dataset.name = name;
    open.addEventListener("click", () => openCard(kind, name, blur));
    if (canAdd(kind)) {
      const add = el("button", { type: "button", className: "add" });
      add.addEventListener("click", () => toggleInSet(kind, name));
      tile.append(add);
    }
    seen.observe(tile);
    return tile;
  }));
  marks();
  if (!found.length) tiles.append(el("p", { className: "empty", textContent: search.value ? t("Нічого не знайдено.") : t("ComfyUI не бачить тут жодного файла. Поклади файли в потрібну папку моделей.") }));
}

async function start() {
  lists = await loadLists();
  const shown = KINDS.filter(([id]) => lists[id]?.length);
  if (!shown.some(([id]) => id === kind)) kind = shown[0]?.[0] ?? "checkpoints";
  bar.querySelector(".kinds").replaceChildren(...(shown.length ? shown : KINDS.slice(0, 1)).map(([id, label]) => {
    const button = el("button", { type: "button", textContent: `${t(label)} ${lists[id]?.length ?? 0}` });
    button.setAttribute("aria-pressed", id === kind);
    button.addEventListener("click", () => {
      kind = id;
      localStorage.recomfyModelsKind = id;
      for (const b of button.parentElement.children) b.setAttribute("aria-pressed", b === button);
      notice.hidden = true;
      render();
    });
    return button;
  }));
  render();
  return shown.length > 0;
}

search.addEventListener("input", render);
addEventListener("recomfy:modelset", marks);
addEventListener("recomfy:covers-done", start);
addEventListener("recomfy:civitai-key", () => { notice.hidden = true; start(); });
export const showLibrary = start;
