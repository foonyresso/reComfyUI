// A picture in full size with its tags. Arrow keys go to the neighbours, Escape closes.
import { oneTag, allTags, copyText } from "./copy.js";
import { safeUrl } from "./grid.js";
import { t } from "../lang/index.js";

const TYPE_NAMES = { 1: "artist", 3: "copyright", 4: "character" };

export function createViewer(parent, items) {
  const root = Object.assign(document.createElement("div"), { className: "ideas-viewer", hidden: true });
  root.innerHTML = `
    <button type="button" class="back" aria-label="${t("Закрити")}"></button>
    <figure><img alt="" referrerpolicy="no-referrer"></figure>
    <aside>
      <div class="actions">
        <button type="button" class="primary" data-act="copy">${t("Копіювати всі теги")}</button>
        <a data-act="page" target="_blank" rel="noopener noreferrer">${t("Відкрити на сайті")}</a>
        <a data-act="original" target="_blank" rel="noopener noreferrer">${t("Оригінал")}</a>
      </div>
      <p class="hint">${t("Натисни на тег, щоб скопіювати лише його.")}</p>
      <div class="tags"></div>
    </aside>
    <button type="button" class="step prev" aria-label="${t("Попередня")}">‹</button>
    <button type="button" class="step next" aria-label="${t("Наступна")}">›</button>
    <button type="button" class="close" aria-label="${t("Закрити")}">×</button>`;
  parent.append(root);
  const image = root.querySelector("img");
  const tags = root.querySelector(".tags");
  const page = root.querySelector('[data-act="page"]');
  const original = root.querySelector('[data-act="original"]');
  let index = 0;

  async function show(at) {
    index = Math.max(0, Math.min(items.length - 1, at));
    const item = items[index];
    image.src = safeUrl(item.full);
    page.href = safeUrl(item.page);
    original.href = safeUrl(item.original);
    root.querySelector(".prev").hidden = index === 0;
    root.querySelector(".next").hidden = index >= items.length - 1;
    if (item.ensure && !item.prompt) { // Civitai gives the prompt on request
      tags.replaceChildren();
      try { await item.ensure(); } catch { /* no tags then */ }
      if (items[index] !== item || root.hidden) return;
    }
    tags.replaceChildren(...[...item.tags, ...(item.artists ?? [])].map(tag => {
      const chip = Object.assign(document.createElement("button"), { type: "button", textContent: tag.name.replace(/_/g, " ") });
      chip.className = TYPE_NAMES[tag.type] ?? "general";
      if (tag.type === 1) chip.title = t("Художник");
      chip.addEventListener("click", () => copyText(oneTag(item, tag)));
      return chip;
    }));
  }
  const close = () => { root.hidden = true; image.removeAttribute("src"); };

  root.addEventListener("click", event => {
    if (event.target.matches(".back, .close")) close();
    else if (event.target.matches(".prev")) show(index - 1);
    else if (event.target.matches(".next")) show(index + 1);
    else if (event.target.matches('[data-act="copy"]')) { const text = allTags(items[index]); if (text) copyText(text); else copyText.empty(); }
  });
  // Capture phase: Escape closes only the picture, not the tab behind it.
  addEventListener("keydown", event => {
    if (root.hidden) return;
    if (event.code === "Escape") close();
    else if (event.code === "ArrowLeft") show(index - 1);
    else if (event.code === "ArrowRight") show(index + 1);
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  return { open(at) { root.hidden = false; show(at); }, get isOpen() { return !root.hidden; } };
}
