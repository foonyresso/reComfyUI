// The "open in a window" button. Shown only in a browser on the computer where ComfyUI runs.
import { t } from "./lang/index.js";

const button = document.getElementById("window");
const label = button.textContent;

if (!navigator.userAgent.includes("reComfyUIWindow")) {
  fetch("api/desktop").then(r => r.ok ? r.json() : {}).then(a => { button.hidden = !a.available; }).catch(() => {});
}

button.addEventListener("click", async () => {
  button.disabled = true;
  button.textContent = t("Відкриваю…");
  const slow = setTimeout(() => { button.textContent = t("Завантажую вікно, це лише вперше…"); }, 3000);
  let ok = false;
  try {
    ok = (await (await fetch("api/desktop", { method: "POST", headers: { "X-reComfyUI": "1" } })).json()).ok;
  } catch { /* shown below */ }
  clearTimeout(slow);
  button.disabled = false;
  button.textContent = ok ? label : t("Не вийшло. Спробувати ще раз");
});
