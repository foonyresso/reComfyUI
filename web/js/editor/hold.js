// Keys held for a moment's other tool: Space is the hand, Alt is the eyedropper. The chosen tool does not
// change, so letting go brings it back. Alt keeps its own meaning where a tool has one: the selections take
// away from the selection, the clone stamp takes its source.
import { editorActive } from "./keys.js";

const view = document.querySelector("#editor .view");
const subtracts = ["marquee", "lasso", "wand"];
const textField = "textarea, select, [contenteditable], input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=color])";
let space = false;
let alt = false;

// What is held now: "hand", "pick", "source" (the clone stamp) or "".
export function holding(altKey = alt) {
  if (space) return "hand";
  const tool = document.body.dataset.tool;
  if (!altKey || subtracts.includes(tool)) return "";
  return tool === "stamp" ? "source" : "pick";
}

function set(nextSpace, nextAlt) {
  if (space === nextSpace && alt === nextAlt) return;
  space = nextSpace;
  alt = nextAlt;
  document.body.dataset.hold = space ? "hand" : ""; // canvas.js and canvas.css: the hand moves the picture
  dispatchEvent(new Event("recomfy:hold"));
}

const isAlt = event => event.code === "AltLeft" || event.code === "AltRight";

addEventListener("keydown", event => {
  if (!editorActive() || event.target.closest?.(textField)) return;
  if (event.code === "Space" && !event.ctrlKey && !event.metaKey) {
    event.preventDefault(); // or a focused button is pressed
    set(true, alt);
  } else if (isAlt(event)) {
    event.preventDefault();
    set(space, true);
  }
});
addEventListener("keyup", event => {
  if (event.code === "Space" && space) {
    event.preventDefault();
    set(false, alt);
  } else if (isAlt(event) && alt) {
    event.preventDefault(); // or a browser moves the focus to its menu
    set(space, false);
  }
});
// The key may be let go in another window.
addEventListener("blur", () => set(false, false));
// Alt pressed or let go while the page had no keyboard: the pointer tells.
view.addEventListener("pointermove", event => set(space, event.altKey));
// A click on the picture leaves the prompt, so that Space and the letters are shortcuts again.
view.addEventListener("pointerdown", () => {
  const field = document.activeElement;
  if (field?.matches(textField) && !field.matches("#editor .type")) field.blur();
});
