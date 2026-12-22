// "Save" puts the shown picture into its folder without asking; "Save as" opens the system's window there.
// A picture the server cannot reach (dropped in, or a browser on another computer) is downloaded by the browser.
import { fileOf } from "./urls.js";
import { status } from "../status.js";
import { t } from "../lang/index.js";

const save = document.getElementById("save");
const saveAs = document.getElementById("save-as");

function download(url) {
  Object.assign(document.createElement("a"), { href: url, download: fileOf(url)?.filename ?? "" }).click();
}

async function keep(url, ask) {
  const file = fileOf(url);
  if (!file) return download(url);
  const mode = document.body.dataset.mode;
  const kind = file.kind ?? (mode === "t2i" ? "txt2img" : mode === "inpaint" ? "inpaint" : "img2img");
  try {
    const response = await fetch("api/save/file", { method: "POST", headers: { "X-reComfyUI": "1" },
      body: JSON.stringify({ file, kind, ask: ask ? t("Зберегти як") : "" }) });
    if (response.status === 409) return status(t("Вікно збереження вже відкрите."));
    if (response.status === 500) return status(t("Не вдалося зберегти: {0}", (await response.json()).error), true);
    if (!response.ok) return download(url);
    const { folder, already, cancelled } = await response.json();
    if (!cancelled) status(t(already ? "Вже збережено: {0}" : "Збережено: {0}", folder));
  } catch {
    status(t("ComfyUI не відповідає. Перевір, чи він запущений."), true);
  }
}

for (const [button, ask] of [[save, false], [saveAs, true]])
  button.addEventListener("click", event => {
    event.preventDefault();
    const url = button.getAttribute("href");
    if (url) keep(url, ask);
  });
