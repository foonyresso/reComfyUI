// The result tiles of the Civitai browser, and the button that loads more. A click on a tile opens the detail.
import { search } from "./api.js";
import { openDetail } from "./detail.js";
import { keyNotice } from "../key.js";
import { sized } from "../store.js";
import { lazyTiles } from "../../tiles/lazy.js";
import { loadNearEnd } from "../../tiles/more.js";
import { t } from "../../lang/index.js";

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function mountResults(root, getFilters, blur) {
  let next = null;
  let round = 0; // a late answer to an older search is dropped
  let loading = false;
  const lazy = lazyTiles(root);
  // More results come by themselves when the scroll gets near the end.
  const nearEnd = loadNearEnd(root, () => { if (next && !loading) load(true); });

  function tile(model) {
    const first = model.versions.flatMap(v => v.images).find(i => !i.video);
    const open = el("button", { type: "button", className: "open", title: model.name });
    open.append(el("span", { className: "base", textContent: model.versions[0]?.baseModel ?? "" }), el("b", { textContent: model.name }));
    const box = el("div", { className: "tile" }, open);
    if (first) {
      open.prepend(el("img", { src: sized(first.url, 450), alt: "", loading: "lazy" }));
      if (first.nsfw >= 4) { box.classList.add("adult"); open.append(el("span", { className: "age", textContent: "18+" })); }
    }
    box.append(el("span", { className: "type", textContent: model.type }));
    open.addEventListener("click", () => openDetail(model, blur));
    return box;
  }

  function say(text, ...extra) {
    root.replaceChildren(el("p", { className: "empty", textContent: text }), ...extra);
  }

  async function load(more) {
    const mine = ++round;
    const params = { ...getFilters() };
    if (more && next) params.cursor = next;
    if (!more) say(t("Шукаю…"));
    else loading = true;
    loading = true;
    const answer = await search(params);
    if (mine !== round) return;
    loading = false;
    root.querySelector(".status")?.remove();
    if (!more) { lazy.clear(); root.replaceChildren(); }
    if (answer.error === "key") return say(t("Civitai просить ключ для цього пошуку."), keyNotice());
    if (answer.error) return say(t("Не вдалося зв'язатися з Civitai."));
    next = answer.next;
    const tiles = answer.items.map(tile);
    tiles.forEach((box, i) => lazy.watch(box, i));
    root.append(...tiles);
    if (!root.children.length) return say(t("Нічого не знайдено."));
    if (next) root.append(el("p", { className: "status", textContent: t("Завантаження…") }));
    nearEnd();
  }
  return () => load(false);
}
