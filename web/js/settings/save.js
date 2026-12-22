// The Saving tab of the settings window: the folder. It is kept by ComfyUI (see saving/places.py).
// The switches of the tab are plain data-key fields (options.js).
import { t } from "../lang/index.js";

const input = document.getElementById("save-folder");
const note = document.getElementById("save-usual");
const state = document.getElementById("save-state");
const controls = [input, document.getElementById("save-choose"), document.getElementById("save-reset")];

function show({ folder, usual }) {
  input.value = folder;
  note.textContent = folder ? t("Усі картинки зберігаються в цю папку, за датами.")
    : t("Типові папки, за датами: txt2img — {0}; img2img та inpaint — {1}", usual.txt2img, usual.img2img);
}

async function ask(body, failed) {
  state.textContent = "";
  try {
    const response = await fetch("api/save/folder", { method: body ? "POST" : "GET",
      headers: { "X-reComfyUI": "1" }, body: body && JSON.stringify(body) });
    if (!response.ok) throw response;
    show(await response.json());
    for (const control of controls) control.disabled = false;
  } catch (error) {
    state.textContent = t(failed ?? "Доступно на комп'ютері з ComfyUI після його перезапуску");
    if (!body) for (const control of controls) control.disabled = true;
  }
}

document.getElementById("save-choose").addEventListener("click", () =>
  ask({ choose: t("Папка для картинок") }, "Не вдалося відкрити вікно вибору. Впиши шлях до папки в поле."));
document.getElementById("save-reset").addEventListener("click", () => ask({ folder: "" }, "Не вдалося зберегти налаштування."));
input.addEventListener("change", () => ask({ folder: input.value }, "Не вдалося відкрити цю папку. Впиши повний шлях."));
document.getElementById("settings").addEventListener("opened", () => ask());
