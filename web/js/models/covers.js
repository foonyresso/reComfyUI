// The two buttons of the library bar: fetch the covers that are missing, and check every model again.
// The server does the work (and keeps the list of models without a cover); this module starts it and shows the progress.
import { forgetInfos, forgetLists } from "./store.js";
import { t } from "../lang/index.js";

const box = document.querySelector("#models .covers");
const [missingButton, allButton] = box.querySelectorAll("button");
const line = box.querySelector(".line");
const header = { "X-reComfyUI": "1" };
let timer = 0;

const reasons = { key: "потрібен ключ Civitai", unknown: "Civitai не знає файл", network: "немає зв'язку з Civitai", nopicture: "у моделі на Civitai немає картинки", disk: "не вдалося записати файл" };

function show(data) {
  missingButton.disabled = allButton.disabled = data.running;
  missingButton.textContent = `${t("Оновити відсутні")}${data.missing ? ` (${data.missing})` : ""}`;
  missingButton.disabled ||= !data.missing;
  if (data.running) line.textContent = t("Обкладинки: {0} з {1}", data.done, data.total || "…");
  else {
    const why = Object.keys(data.reasons ?? {}).map(r => t(reasons[r] ?? r)).join(", ");
    line.textContent = data.missing ? t("Без обкладинки: {0}", data.missing) + (why ? ` (${why})` : "") : "";
  }
  line.hidden = !line.textContent;
}

async function refresh() {
  const data = await fetch("api/models/covers", { headers: header }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!data) return;
  show(data);
  if (data.running) timer = setTimeout(refresh, 1500);
  else if (timer) {
    timer = 0;
    // The pictures changed on the disk: the library asks for them again.
    forgetInfos();
    forgetLists();
    dispatchEvent(new Event("recomfy:covers-done"));
  }
}

async function start(mode) {
  await fetch("api/models/covers", { method: "POST", headers: header, body: JSON.stringify({ mode }) });
  timer = setTimeout(refresh, 300);
}

missingButton.addEventListener("click", () => start("missing"));
allButton.addEventListener("click", () => start("all"));
// Asked when the tab opens, which also builds the list of models without a cover on the server.
export const checkCovers = () => { timer = 0; return refresh(); };
