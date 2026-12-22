// "Open with ComfyUI" is read by ComfyUI itself when it starts, so it is kept there, not in the browser.
// The other switches of the tab are plain data-key fields (options.js).
import { t } from "../lang/index.js";
import { addReset } from "../reset/button.js";
import { setField, setKeys } from "../reset/fields.js";

const autostart = document.getElementById("autostart");

async function ask(init) {
  const response = await fetch("api/autostart", init);
  if (!response.ok) throw new Error(response.status);
  return (await response.json()).enabled;
}

ask().then(enabled => { autostart.checked = enabled; autostart.disabled = false; })
  .catch(() => { autostart.closest("label").title = t("Доступно на комп'ютері з ComfyUI після його перезапуску"); });
autostart.addEventListener("change", () => {
  ask({ method: "POST", headers: { "X-reComfyUI": "1" }, body: JSON.stringify({ enabled: autostart.checked }) })
    .catch(() => { autostart.checked = !autostart.checked; });
});

addReset(document.querySelector('#settings [data-pane="general"]'), "Повернути типові загальні налаштування. Нікнейм автора не змінюється.", () => {
  setKeys({ preview: true, animations: true, updateCheck: true, format: "", quality: "", metadata: true });
  if (!autostart.disabled && !autostart.checked) setField(autostart, true);
});
