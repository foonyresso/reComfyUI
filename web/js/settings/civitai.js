// The Civitai tab of the settings window: the key field. The key is stored by ComfyUI, never shown again.
import { keyIsSet, saveKey, KEY_PAGE } from "../models/key.js";
import { t } from "../lang/index.js";

const input = document.getElementById("civitai-key");
const state = document.getElementById("civitai-state");
const link = document.getElementById("civitai-link");
link.href = KEY_PAGE;

async function refresh() {
  const set = await keyIsSet();
  state.textContent = set ? t("Ключ збережено") : t("Ключа немає");
  input.placeholder = set ? "••••••••••••" : "";
  document.getElementById("civitai-clear").hidden = !set;
}

document.getElementById("civitai-save").addEventListener("click", async () => {
  if (!input.value.trim()) return;
  await saveKey(input.value);
  input.value = "";
  refresh();
  dispatchEvent(new Event("recomfy:civitai-key"));
});
document.getElementById("civitai-clear").addEventListener("click", async () => {
  await saveKey("");
  refresh();
  dispatchEvent(new Event("recomfy:civitai-key"));
});
document.getElementById("settings").addEventListener("opened", refresh);
