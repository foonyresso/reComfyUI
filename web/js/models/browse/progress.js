// One download line: the name, a bar, the size and a stop button. Used in the browser's list and in the detail.
import { cancel } from "./downloads.js";
import { t } from "../../lang/index.js";

const errors = { key: "потрібен ключ Civitai", damaged: "файл пошкоджено, завантаження скасовано", network: "немає зв'язку", disk: "не вдалося записати файл", cancelled: "скасовано" };
const mb = bytes => `${Math.round(bytes / 1048576)} ${t("МБ")}`;

export function progressLine(version, job) {
  const box = document.createElement("div");
  box.className = "dl-line";
  const name = Object.assign(document.createElement("span"), { textContent: `${job.name ?? ""} ${job.version ?? ""}`.trim(), title: job.file });
  box.append(name);
  if (job.error) { box.classList.add("bad"); box.append(Object.assign(document.createElement("em"), { textContent: t(errors[job.error] ?? job.error) })); return box; }
  if (job.finished) { box.classList.add("done"); box.append(Object.assign(document.createElement("em"), { textContent: t("Готово") })); return box; }
  const bar = Object.assign(document.createElement("progress"), { max: job.total || 1, value: job.done });
  const size = Object.assign(document.createElement("em"), { textContent: `${mb(job.done)} / ${job.total ? mb(job.total) : "?"}` });
  const stop = Object.assign(document.createElement("button"), { type: "button", textContent: "×", title: t("Скасувати") });
  stop.addEventListener("click", () => cancel(version));
  box.append(bar, size, stop);
  return box;
}
