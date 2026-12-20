// The head of the picture's info: who made it and when (as on Civitai). The reactions are under the picture, see reactions.js.
import { t, locale } from "../../lang/index.js";

function ago(date) {
  const seconds = (new Date(date) - Date.now()) / 1000;
  const units = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];
  const [unit, size] = units.find(([, size]) => Math.abs(seconds) >= size) ?? ["minute", 60];
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(Math.round(seconds / size), unit);
}

export function authorBlock(image) {
  if (!image.user) return null;
  const box = document.createElement("section");
  box.className = "image-author";
  if (image.user) {
    const who = document.createElement("div");
    who.className = "who";
    const avatar = Object.assign(document.createElement("span"), { className: "avatar", textContent: [...image.user][0].toUpperCase() });
    const name = document.createElement("b");
    name.textContent = image.user;
    const when = document.createElement("small");
    when.textContent = image.created ? `${t("Завантажено")} ${ago(image.created)}` : "";
    who.append(avatar, name, when);
    box.append(who);
  }
  return box;
}
