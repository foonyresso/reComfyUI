// The Generation screen takes pictures and text too: a picture replaces the one on screen,
// and text goes into the prompt box.
import { setTarget } from "./input.js";
import { closeInfo } from "./overlay.js";

const image = document.getElementById("image");
const empty = document.getElementById("empty");
const editors = document.getElementById("editors");
const status = document.getElementById("status");
let url = null;

export function showPicture(blob) {
  closeInfo();
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(blob);
  image.dataset.size = "";
  image.src = url;
  image.hidden = false;
  empty.hidden = true;
  for (const link of document.querySelectorAll("[data-image]")) link.href = url;
}

export const generationTarget = {
  image: showPicture,
  text(text) {
    const box = editors.querySelector("textarea");
    box.focus(); // opens the folded box too
    if (!document.execCommand("insertText", false, text)) {
      box.setRangeText(text, box.selectionStart, box.selectionEnd, "end");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    }
  },
  error(message) {
    status.textContent = message;
    status.classList.add("error");
  },
};

setTarget(generationTarget);
