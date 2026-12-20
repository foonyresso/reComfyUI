// The Civitai key: the settings field, and the notice that asks for it where it is needed.
// The key lives on the server (Python), and the page can only set or clear it.
import { t } from "../lang/index.js";

export const KEY_PAGE = "https://civitai.com/user/account/security";
const header = { "X-reComfyUI": "1" };

export const keyIsSet = () => fetch("api/civitai/key", { headers: header }).then(r => r.json()).then(d => d.set).catch(() => false);
export const saveKey = key => fetch("api/civitai/key", { method: "POST", headers: header, body: JSON.stringify({ key }) }).then(r => r.json());

// Opens the settings window on its Civitai tab.
export function openKeySettings() {
  sessionStorage.recomfySettingsTab = "civitai";
  document.getElementById("gear").click();
  document.querySelector('#settings [data-tab="civitai"]')?.click();
  document.getElementById("civitai-key")?.focus();
}

// A line for a place that needs the key: why, the page where it is made (the system browser), and the settings.
export function keyNotice() {
  const box = document.createElement("div");
  box.className = "key-notice";
  const text = document.createElement("span");
  text.textContent = t("Для цього потрібен ключ Civitai. Введи його в налаштуваннях.");
  const get = Object.assign(document.createElement("a"), { href: KEY_PAGE, target: "_blank", rel: "noopener noreferrer", textContent: t("Де взяти ключ") });
  const set = Object.assign(document.createElement("button"), { type: "button", textContent: t("Відкрити налаштування") });
  set.addEventListener("click", openKeySettings);
  box.append(text, get, set);
  return box;
}
