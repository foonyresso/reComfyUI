// The round button that sends a picture to the Tagger. It lies on the pictures of the Ideas wall and of the viewer.
import { t } from "../lang/index.js";

// `addresses()` gives the picture's addresses, the best one first; `before` runs first (the viewer closes itself).
export function taggerButton(addresses, before = () => {}) {
  const button = Object.assign(document.createElement("button"), { type: "button", className: "to-tagger", title: t("Відкрити в тагері") });
  button.setAttribute("aria-label", t("Відкрити в тагері"));
  button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-tag"/></svg>';
  button.addEventListener("click", () => {
    before();
    dispatchEvent(new CustomEvent("recomfy:tag", { detail: addresses().filter(Boolean) }));
  });
  return button;
}
