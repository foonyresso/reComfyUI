// "Restart ComfyUI" in the General tab, only in the friend's program: the user has the computer itself.
import { t } from "../lang/index.js";

const button = document.getElementById("comfy-restart");
const state = document.getElementById("comfy-restart-state");
let sure = false;

const answers = () => fetch("/queue").then(response => response.ok).catch(() => false);
const pause = seconds => new Promise(done => setTimeout(done, seconds * 1000));

function calm(text = "Якщо генерація зависла") {
  sure = false;
  button.disabled = false;
  state.textContent = t(text);
}

button.addEventListener("click", async () => {
  if (!sure) {
    sure = true;
    state.textContent = t("Точно? Усі генерації в черзі зникнуть");
    return;
  }
  button.disabled = true;
  state.textContent = t("Перезапускаю…");
  const response = await fetch("api/restart", { method: "POST" }).catch(() => null);
  if (!response?.ok) return calm("Не вийшло. Сервер не відповідає.");
  await pause(5);
  for (let i = 0; i < 60; i++) {
    if (await answers()) return calm("ComfyUI знову працює");
    await pause(3);
  }
  calm("Не вийшло. Сервер не відповідає.");
});
document.getElementById("settings").addEventListener("opened", () => { if (!button.disabled) calm(); });
