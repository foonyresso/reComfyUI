// The Files tab: files on the disk (with delete), files that can be downloaded, and the log.
import { watch, refresh, download, remove } from "../downloads/store.js";
import { size, element, link, progress } from "../downloads/parts.js";
import { t, locale } from "../lang/index.js";

const $ = id => document.getElementById(id);
const [off, here, catalog, log] = ["files-off", "files-here", "files-catalog", "files-log"].map($);
let state = false;
let asked = null; // the file whose Delete was pressed once
let note = "";

const date = text => new Date(text).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
const nameOf = key => key.startsWith("window/") ? t("Вікно програми (Electron {0})", key.slice(7).split("-")[0]) : key;
const empty = text => element("li", { textContent: text });

function fileRow(file) {
  const button = element("button", { type: "button", className: "danger",
    textContent: asked === file.key ? t("Точно видалити?") : t("Видалити з диску") });
  button.addEventListener("click", async () => {
    note = "";
    if (asked !== file.key) {
      asked = file.key;
      return draw();
    }
    asked = null;
    if (!await remove(file.key)) {
      note = t("Не вдалося видалити: файл зайнятий. Закрий вікно програми й спробуй у браузері.");
      draw();
    }
  });
  const about = element("div", {},
    element("b", { textContent: nameOf(file.key) }),
    element("span", { textContent: `${size(file.size)} · ${t(file.downloaded ? "скачано {0}" : "додано вручну {0}", date(file.time))}` }),
    element("code", { textContent: file.path }));
  if (file.url) about.append(link(file.url, file.url));
  if (file.key.startsWith("window/"))
    about.append(element("span", { textContent: t("Скачається знову, коли вікно відкриватиметься наступного разу.") }));
  return element("li", {}, about, button);
}

function catalogRow(item) {
  const button = element("button", { type: "button", textContent: t("Скачати"), disabled: item.done !== null });
  button.addEventListener("click", () => download(item.id));
  return element("li", {},
    element("div", {},
      element("b", { textContent: `${t(item.title)} — ${item.file}` }),
      element("span", { textContent: `${size(item.size)} · ${t("ліцензія {0}", item.license)}` }),
      link(item.page, item.source),
      element("span", { textContent: progress(item) })),
    button);
}

function draw() {
  off.hidden = !!state;
  if (!state) return;
  here.replaceChildren(...state.files.map(fileRow));
  if (!state.files.length) here.append(empty(t("Нічого немає.")));
  if (note) here.append(empty(note));

  catalog.replaceChildren(...state.catalog.filter(item => !item.present).map(catalogRow));
  if (!catalog.children.length) catalog.append(empty(t("Усе вже скачано.")));

  log.replaceChildren(...state.log.map(entry => element("li", {
    textContent: `${date(entry.time)} · ${t(entry.action === "downloaded" ? "скачано" : "видалено")} · ${nameOf(entry.file)}` })));
  if (!state.log.length) log.append(empty(t("Поки порожньо.")));
}

watch(next => { state = next; draw(); });
$("settings").addEventListener("opened", () => { asked = null; note = ""; refresh(); });
