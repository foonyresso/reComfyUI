// The card for models, VAEs and LoRAs that an image was made with and this computer lacks. It stays until the user
// closes it with the cross. "Find" opens the file in our own Civitai browser (the Models tab), not in an outside browser.
import { t } from "../lang/index.js";

const NAMES = { model: "Модель", vae: "VAE", loras: "LoRA" };
let box = null;
const items = new Map();

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function draw() {
  const head = el("div", "head");
  const close = el("button", "close", "×");
  close.type = "button";
  close.title = close.ariaLabel = t("Закрити");
  close.addEventListener("click", () => { box.remove(); box = null; items.clear(); });
  head.append(el("h2", "", t("Немає на цьому комп'ютері")), close);
  const list = el("ul");
  for (const item of items.values()) {
    const row = el("li");
    const find = el("button", "find", t("Знайти"));
    find.type = "button";
    find.title = t("Відкрити на Civitai у вкладці «Моделі»");
    find.addEventListener("click", () => dispatchEvent(new CustomEvent("recomfy:models-open", { detail: { hash: item.hash, name: item.name } })));
    const text = el("div");
    text.append(el("b", "", item.name), el("small", "", t(NAMES[item.kind])));
    row.append(text, find);
    list.append(row);
  }
  box.replaceChildren(head, el("p", "", t("Цих файлів немає серед моделей ComfyUI. Їх можна знайти й завантажити тут же, у вкладці «Моделі».")), list);
}

// `missing` is a list of { kind, name, hash? }. Several calls add to the same card.
export function showMissing(missing) {
  for (const item of missing) items.set(`${item.kind}/${item.name}`, item);
  if (!box) {
    box = el("section", "missing-files");
    box.setAttribute("role", "status");
    document.body.append(box);
  }
  draw();
}
