// Copying tags, and the small "copied" note.
import { insertion } from "../prompt/tagfile.js";
import { t } from "../lang/index.js";

// The same switches as the prompt box (spaces instead of "_", escaped brackets).
const prefs = () => ({ spaces: true, escape: true, ...JSON.parse(localStorage.recomfyBox ?? "{}") });

export const oneTag = (item, tag) => item.raw ? tag.name : insertion(tag.name, prefs());
export const allTags = item => item.raw ? item.prompt : item.tags.map(tag => oneTag(item, tag)).join(", ");

let note;
let timer = 0;
function flash(text) {
  note ??= Object.assign(document.createElement("div"), { className: "ideas-toast", role: "status" });
  note.textContent = text;
  document.body.append(note);
  note.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => note.classList.remove("show"), 1400);
}

copyText.empty = () => flash(t("У цієї картинки немає тегів"));

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    if (!ok) return flash(t("Не вдалося скопіювати"));
  }
  flash(t("Теги скопійовано"));
}
