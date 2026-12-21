// Copying tags, and the small "copied" note.
import { insertion } from "../prompt/tagfile.js";
import { cleanPrompt, keepTags } from "../tags/banned.js";
import { t } from "../lang/index.js";

// The same switches as the prompt box (spaces instead of "_", escaped brackets).
const prefs = () => ({ spaces: true, escape: true, ...JSON.parse(localStorage.recomfyBox ?? "{}") });

// What is copied or sent on: the tags of a picture without the banned ones (settings, "Теги"). A site that gives a
// title and keywords instead of tags (`item.text`) is copied as that text.
export const allTags = item => item.raw
  ? cleanPrompt(item.prompt)
  : item.text
    ? cleanPrompt(item.text)
    : keepTags(item.tags.map(tag => tag.name)).map(name => insertion(name, prefs())).join(", ");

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
