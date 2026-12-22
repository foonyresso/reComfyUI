// Pictures arrive by Ctrl/Cmd+V or by dragging (from a folder or another page). Which screen gets them
// is decided by the target: { image(blob), text(string), error(message) }. The screens set it when they open.
import { t } from "../lang/index.js";

let target = null;
export const setTarget = next => { target = next; };

const isImage = file => file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(file.name);
const typing = element => element?.closest?.("input, textarea, select, [contenteditable]");

// The first picture in a transfer: a file, or the address of one dragged from a web page.
async function pick(transfer) {
  const file = [...transfer.files].find(isImage);
  if (file) return file;
  const address = transfer.getData("text/uri-list").split("\n").find(line => line && !line.startsWith("#"))
    ?? transfer.getData("text/html").match(/<img[^>]+src=["']([^"']+)/i)?.[1];
  if (!address) {
    target?.error?.(t("Це не картинка."));
    return null;
  }
  try {
    const response = await fetch(address);
    const blob = await response.blob();
    if (blob.type.startsWith("image/")) return blob;
  } catch { /* blocked by the other site */ }
  target?.error?.(t("Цей сайт не дає забрати картинку. Збережи її в файл і перетягни файл."));
  return null;
}

const hasPicture = transfer => [...transfer.items].some(item => item.kind === "file" || item.type === "text/uri-list");

addEventListener("dragover", event => {
  if (!target || !hasPicture(event.dataTransfer)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  document.body.classList.add("dropping");
});
addEventListener("dragleave", event => { if (!event.relatedTarget) document.body.classList.remove("dropping"); });
addEventListener("drop", async event => {
  document.body.classList.remove("dropping");
  if (!target || !hasPicture(event.dataTransfer)) return;
  event.preventDefault();
  const blob = await pick(event.dataTransfer);
  if (blob) target.image(blob);
});

addEventListener("paste", async event => {
  if (!target) return;
  const file = [...event.clipboardData.files].find(isImage);
  if (file) {
    event.preventDefault();
    return target.image(file);
  }
  // Text goes into the prompt, unless the user is typing somewhere already.
  const text = event.clipboardData.getData("text/plain");
  if (text && !typing(event.target)) {
    event.preventDefault();
    target.text?.(text);
  }
});
