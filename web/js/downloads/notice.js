// The card at the right edge: a file that is needed is missing. It names the source, so that the user can
// look at it before pressing Download.
import { watch, download, needs } from "./store.js";
import { size, element, link, progress } from "./parts.js";
import { t } from "../lang/index.js";

const card = element("aside", { id: "missing", className: "glass", hidden: true });
card.setAttribute("aria-live", "polite");
document.body.append(card);

// Needed: required in the catalog, and there is no other file of its kind.
// Why the file is needed, by the feature that needs it.
const why = item => item.id.startsWith("adetailer-") ? "Цю модель вибрано в ADetailer. Скачайте її, будь ласка." : "Без нього не працює автодоповнення тегів. Скачайте його, будь ласка.";
const missing = state => state.catalog.find(item => (item.required || needs.has(item.id)) && !item.present
  && (needs.has(item.id) || !state.files.some(file => file.key.startsWith(`${item.folder}/`))));

watch(state => {
  const item = state && !sessionStorage.recomfyNoticeLater && missing(state);
  card.hidden = !item;
  if (!item) return;
  const get = element("button", { type: "button", className: "get", disabled: item.done !== null,
    textContent: t("Скачати автоматично") });
  get.addEventListener("click", () => download(item.id));
  const later = element("button", { type: "button", textContent: t("Не зараз") });
  later.addEventListener("click", () => { sessionStorage.recomfyNoticeLater = "1"; card.hidden = true; });
  card.replaceChildren(
    element("h2", { textContent: t("Немає файлу {0}", item.file.split("/").pop()) }),
    element("p", { textContent: t(why(item)) }),
    element("p", { className: "source", textContent: `${size(item.size)} · ${t("ліцензія {0}", item.license)}` }),
    element("p", { className: "source" }, t("Звідки:"), " ", link(item.page, item.page)),
    element("p", { className: "source", textContent: progress(item) }),
    element("div", { className: "buttons" }, get, later));
});
