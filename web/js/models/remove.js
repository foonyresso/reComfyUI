// The "Delete model" button of the card. It asks again in the same place, then the server deletes the file
// from the disk together with its info file and pictures. Nothing is moved to a bin: it is gone.
import { forgetInfos, forgetLists, inSet, toggleInSet } from "./store.js";
import { t } from "../lang/index.js";

const header = { "X-reComfyUI": "1" };

export function removeBlock(kind, name, dialog) {
  const box = document.createElement("div");
  box.className = "remove";
  const ask = Object.assign(document.createElement("button"), { type: "button", className: "danger", textContent: t("Видалити модель") });
  const sure = document.createElement("div");
  sure.className = "sure";
  sure.hidden = true;
  const message = Object.assign(document.createElement("p"), { textContent: t("Файл буде видалено з диска разом з його інфо і картинками. Це не скасувати.") });
  const yes = Object.assign(document.createElement("button"), { type: "button", className: "danger", textContent: t("Так, видалити") });
  const no = Object.assign(document.createElement("button"), { type: "button", textContent: t("Ні, залишити") });
  sure.append(message, yes, no);
  box.append(ask, sure);

  ask.addEventListener("click", () => { ask.hidden = true; sure.hidden = false; });
  no.addEventListener("click", () => { ask.hidden = false; sure.hidden = true; });
  yes.addEventListener("click", async () => {
    yes.disabled = no.disabled = true;
    const response = await fetch("api/models/delete", { method: "POST", headers: header, body: JSON.stringify({ kind, name }) }).catch(() => null);
    if (!response?.ok) {
      message.textContent = t("Не вдалося видалити: файл, мабуть, зараз використовується.");
      yes.disabled = no.disabled = false;
      return;
    }
    if (inSet(kind, name)) toggleInSet(kind, name); // it is not in the active set any more
    forgetLists();
    forgetInfos();
    dialog.close();
    dispatchEvent(new Event("recomfy:models-changed"));
  });
  return box;
}
