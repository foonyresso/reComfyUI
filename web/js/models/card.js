// The card of one model: Overview and Gallery on the left, the facts and licence on the right.
import { infoSteps, loadGallery, sized, toggleInSet, inSet, canAdd } from "./store.js";
import { keyNotice } from "./key.js";
import { openViewer } from "./viewer.js";
import { removeBlock } from "./remove.js";
import { positivePrompt, setPrompt } from "../prompt/editor.js";
import { t, locale } from "../lang/index.js";

const dialog = document.getElementById("model-card");

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Civitai descriptions are HTML written by strangers: only the text is taken, never the markup.
function plainText(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  doc.querySelectorAll("p, li, br, h1, h2, h3, h4").forEach(n => n.append("\n"));
  return doc.body.textContent.replace(/\n{3,}/g, "\n\n").trim();
}

// [allowed, text]: green when the model allows it. Civitai leaves a flag out when it is not restricted.
function licence(data) {
  const l = data.license, can = new Set(l.commercial);
  const free = l.credit !== false, derive = l.derivatives !== false, other = l.different !== false;
  return [
    [free, free ? "Не треба вказувати автора" : "Треба вказувати автора моделі"],
    [can.has("Image"), can.has("Image") ? "Можна заробляти гроші на картинках, зроблених цією моделлю" : "Не можна заробляти гроші на картинках цієї моделі"],
    [can.has("RentCivit"), can.has("RentCivit") ? "Можна генерувати на сайті Civitai" : "Не можна генерувати на сайті Civitai"],
    [can.has("Rent"), can.has("Rent") ? "Можна використовувати в платних онлайн-сервісах генерації" : "Не можна використовувати в платних онлайн-сервісах генерації"],
    [can.has("Sell"), can.has("Sell") ? "Можна продавати саму модель чи її змішування" : "Не можна продавати саму модель чи її змішування"],
    [derive, derive ? "Можна публікувати змішування з цією моделлю" : "Не можна публікувати змішування з цією моделлю"],
    [other, other ? "Змішування можуть мати інші умови" : "Змішування мають лишатися на тих самих умовах"],
  ].map(([good, text]) => ({ good, text }));
}

function row(label, value) {
  return value == null || value === "" ? null : el("div", { className: "fact" }, el("span", { textContent: t(label) }), el("b", { textContent: String(value) }));
}

function overview(data, blur) {
  const pane = el("div", { className: "overview" });
  const strip = el("div", { className: "strip" });
  const pictures = data.images.filter(i => !i.video);
  pictures.slice(0, 12).forEach((image, i) => {
    const picture = el("img", { src: sized(image.url, 1000), alt: "", loading: "lazy", className: image.nsfw >= 4 && blur() ? "blur" : "" });
    picture.addEventListener("click", () => openViewer(pictures, i, blur, data.tags));
    strip.append(picture);
  });
  pane.append(strip);
  const text = plainText(data.description);
  if (text) pane.append(el("p", { className: "text", textContent: text }));
  if (data.tags.length) pane.append(el("div", { className: "tags" }, ...data.tags.map(tag => el("span", { textContent: tag }))));
  return pane;
}

function gallery(data, blur) {
  const pane = el("div", { className: "gallery" });
  const pictures = data.images.filter(i => !i.video);
  for (const [i, image] of pictures.entries()) {
    const copy = el("button", { type: "button", title: t("Копіювати промпт"), textContent: "⧉", hidden: !image.meta.prompt });
    copy.addEventListener("click", event => { event.stopPropagation(); navigator.clipboard?.writeText(image.meta.prompt); });
    const picture = el("img", { src: sized(image.url, 700), alt: "", loading: "lazy", className: image.nsfw >= 4 && blur() ? "blur" : "" });
    picture.addEventListener("click", () => openViewer(pictures, i, blur, data.tags));
    pane.append(el("figure", {}, picture, copy));
  }
  return pane;
}

function side(kind, name, data, known = true) {
  const box = el("aside", { className: "facts" });
  box.append(el("h2", { textContent: data.name ?? name }), el("p", { className: "file", textContent: `${kind} · ${name}` }));
  const actions = el("div", { className: "actions" });
  if (canAdd(kind)) {
    const label = () => inSet(kind, name) ? t("Прибрати з активного набору") : t("Додати до активного набору");
    const add = el("button", { type: "button", className: "primary", textContent: label() });
    add.addEventListener("click", () => { toggleInSet(kind, name); add.textContent = label(); });
    actions.append(add);
  }
  if (data.modelId) actions.append(el("a", { href: `https://civitai.com/models/${data.modelId}${data.versionId ? `?modelVersionId=${data.versionId}` : ""}`, target: "_blank", rel: "noopener noreferrer", textContent: "Civitai ↗" }));
  box.append(actions);
  if (data.words?.length) {
    box.append(el("h3", { textContent: t("Тригер-слова (натисни, щоб додати в промпт)") }));
    box.append(el("div", { className: "words" }, ...data.words.map(word => {
      const chip = el("button", { type: "button", textContent: word });
      chip.addEventListener("click", () => { const now = positivePrompt(); setPrompt(now ? `${now}, ${word}` : word); });
      return chip;
    })));
  }
  box.append(removeBlock(kind, name, dialog));
  if (!known) return box;
  if (!data.license) { if (data.modelId) box.append(el("p", { className: "note", textContent: t("Умови ліцензії дивись на сторінці моделі на Civitai.") })); }
  else box.append(el("h3", { textContent: t("Ліцензія") }),
    el("div", { className: "licence" }, ...licence(data).map(r => el("p", { className: r.good ? "good" : "bad", textContent: t(r.text) }))),
    el("p", { className: "note", textContent: t("Дані з Civitai: перед комерційним використанням перевір сторінку моделі.") }));
  box.append(el("h3", { textContent: t("Деталі") }));
  return finish(box, data);
}

function finish(box, data) {
  const size = data.sizeKB ? `${(data.sizeKB / 1024).toFixed(data.sizeKB > 10240 ? 0 : 1)} ${t("МБ")}` : null;
  const date = data.published ? new Date(data.published).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" }) : null;
  box.append(...[row("Тип", data.type), row("Базова модель", data.baseModel), row("Версія", data.version), row("Статус", data.status === "Published" ? t("Опубліковано") : data.status),
    row("Опубліковано", date), row("Автор", data.author), row("Розмір файлу", size), row("Формат", data.format),
    row("Завантажень", data.downloads), row("Вподобань", data.likes)].filter(Boolean));
  if (data.tags.length) box.append(el("h3", { textContent: t("Теги") }), el("div", { className: "tags" }, ...data.tags.map(tag => el("span", { textContent: tag }))));
  return box;
}

export async function openCard(kind, name, blur) {
  const progress = el("div", { className: "progress" }, el("span", { className: "spinner" }), el("p", { textContent: t("Читаю дані моделі…") }), el("i"));
  const content = el("div", { className: "content" }, progress);
  const close = el("button", { type: "button", className: "close", title: t("Закрити"), textContent: "×" });
  close.addEventListener("click", () => dialog.close());
  dialog.replaceChildren(content, close);
  dialog.showModal();
  const steps = { hash: "Рахую хеш файла (великий файл читається довго, але лише раз)…", civitai: "Шукаю на Civitai…" };
  const data = await infoSteps(kind, name, step => { progress.querySelector("p").textContent = t(steps[step]); });
  if (!dialog.open) return;
  if (data.error === "key") return content.replaceChildren(el("h2", { textContent: name }), keyNotice());
  if (data.error) return content.replaceChildren(el("h2", { textContent: name }), el("p", { className: "note", textContent: t("Не вдалося зв'язатися з Civitai.") }));
  if (!data.found) {
    const unknown = { name, license: { commercial: [] }, tags: [], words: [], images: [] };
    const box = side(kind, name, unknown, false);
    return content.replaceChildren(el("p", { className: "note", textContent: t("Civitai не знає цього файла: він, мабуть, не звідти.") }), box);
  }
  const tabs = el("div", { className: "tabs", role: "tablist" });
  const panes = { overview: overview(data, blur), gallery: gallery(data, blur) };
  const main = el("div", { className: "main" }, tabs);
  for (const [id, label] of [["overview", "Огляд"], ["gallery", "Галерея"]]) {
    const tab = el("button", { type: "button", role: "tab", textContent: t(label) });
    tab.addEventListener("click", () => {
      for (const [other, pane] of Object.entries(panes)) pane.hidden = other !== id;
      for (const b of tabs.children) b.setAttribute("aria-selected", b === tab);
    });
    tabs.append(tab);
    main.append(panes[id]);
    panes[id].hidden = id !== "overview";
    tab.setAttribute("aria-selected", id === "overview");
  }
  content.replaceChildren(main, side(kind, name, data));
  // The pictures people made with the model (with authors, reactions and data) come from Civitai on their own.
  if (data.versionId) loadGallery(data.versionId).then(found => {
    if (!dialog.open) return;
    // The pictures of other people need the key for some models: ask for it here, where it is wanted.
    if (found.error === "key") return panes.overview.prepend(keyNotice());
    // The Overview is the model's own pictures, in the order its author gave (as on the site); the Gallery is what others made.
    const own = found.versionImages?.length ? found.versionImages : data.images;
    const others = found.images?.length ? found.images : own;
    for (const [id, make, images] of [["overview", overview, own], ["gallery", gallery, others]]) {
      const next = make({ ...data, images }, blur);
      next.hidden = panes[id].hidden;
      panes[id].replaceWith(next);
      panes[id] = next;
    }
  });
}

dialog.addEventListener("pointerdown", event => { if (event.target === dialog) dialog.close(); });
