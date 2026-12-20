// The detail of one Civitai model: its pictures, the versions to choose from, and the download button of the chosen one.
import { download, watch, jobOf } from "./downloads.js";
import { progressLine } from "./progress.js";
import { keyNotice } from "../key.js";
import { sized } from "../store.js";
import { t } from "../../lang/index.js";

const dialog = document.getElementById("civitai-detail");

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

const size = kb => kb ? `${(kb / 1024).toFixed(kb > 10240 ? 0 : 1)} ${t("МБ")}` : "";
const messages = { exists: "Файл з такою назвою вже є.", unsupported: "Цей тип моделі не можна завантажити сюди.", network: "Не вдалося зв'язатися з Civitai." };

let unwatch = () => {};

export function openDetail(model, blur) {
  if (!model.versions.length) return;
  let version = model.versions[0];
  const pictures = el("div", { className: "strip" });
  const info = el("div", { className: "facts" });
  const choose = el("select", { ariaLabel: t("Версія") });
  for (const [i, v] of model.versions.entries()) choose.append(el("option", { value: i, textContent: `${v.name}${v.baseModel ? ` · ${v.baseModel}` : ""}` }));
  const action = el("div", { className: "actions" });
  const state = el("div", { className: "state" });
  const close = el("button", { type: "button", className: "close", title: t("Закрити"), textContent: "×" });
  close.addEventListener("click", () => dialog.close());

  const draw = () => {
    pictures.replaceChildren(...version.images.filter(i => !i.video).map(i =>
      el("img", { src: sized(i.url, 700), alt: "", loading: "lazy", className: i.nsfw >= 4 && blur() ? "blur" : "" })));
    const rows = [[t("Тип"), model.type], [t("Базова модель"), version.baseModel], [t("Автор"), model.author], [t("Розмір файлу"), size(version.sizeKB)],
      [t("Формат"), version.format], [t("Завантажень"), model.downloads], [t("Вподобань"), model.likes]];
    info.replaceChildren(el("h2", { textContent: model.name }), choose, action, state,
      ...rows.filter(([, v]) => v).map(([label, v]) => el("div", { className: "fact" }, el("span", { textContent: label }), el("b", { textContent: String(v) }))),
      el("a", { href: `https://civitai.com/models/${model.id}?modelVersionId=${version.id}`, target: "_blank", rel: "noopener noreferrer", textContent: "Civitai ↗" }));
    if (model.tags.length) info.append(el("h3", { textContent: t("Теги") }), el("div", { className: "tags" }, ...model.tags.map(tag => el("span", { textContent: tag }))));
    const text = plainText(model.description);
    if (text) info.append(el("p", { className: "text", textContent: text }));
    show();
  };

  const button = el("button", { type: "button", className: "primary" });
  action.append(button);
  const show = () => {
    const job = jobOf(String(version.id));
    state.replaceChildren(...(job ? [progressLine(String(version.id), job)] : []));
    const busy = job && !job.finished && !job.error;
    button.disabled = busy || job?.finished;
    button.textContent = job?.finished ? t("Завантажено") : busy ? t("Завантажую…") : t("Завантажити");
  };
  button.addEventListener("click", async () => {
    const answer = await download(String(version.id));
    if (answer.error === "key") state.replaceChildren(keyNotice());
    else if (answer.error) state.replaceChildren(el("p", { className: "note", textContent: t(messages[answer.error] ?? messages.network) }));
  });
  choose.addEventListener("change", () => { version = model.versions[choose.value]; draw(); });
  dialog.replaceChildren(el("div", { className: "content" }, el("div", { className: "main" }, pictures), info), close);
  draw();
  dialog.showModal();
  unwatch();
  unwatch = watch(() => { if (dialog.open) show(); });
}

dialog.addEventListener("close", () => unwatch());
dialog.addEventListener("pointerdown", event => { if (event.target === dialog) dialog.close(); });
