// The Saving tab of the settings window: a folder for each kind of generation, kept by ComfyUI (see saving/places.py).
// The switches of the tab are plain data-key fields (options.js).
import { t } from "../lang/index.js";
import { addReset } from "../reset/button.js";
import { setKeys } from "../reset/fields.js";

const rows = [...document.querySelectorAll(".save-kind")].map(row => ({
  kind: row.dataset.kind,
  input: row.querySelector(".save-folder input"),
  choose: row.querySelector("[data-choose]"),
  reset: row.querySelector("[data-reset]"),
}));
const state = document.getElementById("save-state");
const controls = rows.flatMap(row => [row.input, row.choose, row.reset]);

async function ask(body, failed) {
  state.textContent = "";
  try {
    const response = await fetch("api/save/folder", { method: body ? "POST" : "GET",
      headers: { "X-reComfyUI": "1" }, body: body && JSON.stringify(body) });
    const { folders, usual } = response.ok ? await response.json() : {};
    if (!folders) throw new Error(response.status); // also a ComfyUI that was not restarted since the update
    for (const { kind, input } of rows) {
      input.value = folders[kind];
      input.placeholder = usual[kind];
      input.title = folders[kind] || usual[kind];
    }
    for (const control of controls) control.disabled = false;
  } catch {
    state.textContent = t(failed ?? "Доступно на комп'ютері з ComfyUI після його перезапуску");
    if (!body) for (const control of controls) control.disabled = true;
  }
}

for (const { kind, input, choose, reset } of rows) {
  choose.addEventListener("click", () =>
    ask({ kind, choose: t("Папка для картинок") }, "Не вдалося відкрити вікно вибору. Впиши шлях до папки в поле."));
  reset.addEventListener("click", () => ask({ kind, folder: "" }, "Не вдалося зберегти налаштування."));
  input.addEventListener("change", () => ask({ kind, folder: input.value }, "Не вдалося відкрити цю папку. Впиши повний шлях."));
}
document.getElementById("settings").addEventListener("opened", () => ask());

addReset(document.querySelector('#settings [data-pane="save"]'), "Увімкнути автозбереження для всіх режимів. Папки не змінюються: у кожної є кнопка «Типова».",
  () => setKeys({ saveT2i: true, saveI2i: true, saveInpaint: true }));
