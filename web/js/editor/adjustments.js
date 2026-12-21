// The adjustment-layer button at the bottom of the layers panel: a click opens the list of kinds upwards,
// a choice adds the layer above the chosen one and shows its sliders in the rail's properties panel.
import { doc } from "./doc.js";
import { kinds } from "./adjust.js";
import { addAdjustment } from "./actions.js";
import { showPop } from "./rail.js";
import { t } from "../lang/index.js";

const block = document.getElementById("adjust-add");
const open = block.querySelector(".open");
const menu = block.querySelector(".menu");
const list = menu.querySelector(".kinds");
const icons = { light: "i-adj-light", hue: "i-adj-hue", mono: "i-adj-mono", invert: "i-adj-invert", gradient: "i-adj-gradient" };

function toggle(show = menu.hidden) {
  menu.hidden = !show;
  open.setAttribute("aria-expanded", show);
}

for (const [type, kind] of Object.entries(kinds)) {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("role", "menuitem");
  button.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#${icons[type]}"/></svg>`;
  button.append(t(kind.name));
  button.addEventListener("click", () => {
    toggle(false);
    if (!doc.width) return;
    addAdjustment(type);
    showPop("layer-props", true);
  });
  list.append(button);
}

open.addEventListener("click", () => toggle());
addEventListener("pointerdown", event => { if (!block.contains(event.target)) toggle(false); });
addEventListener("keydown", event => { if (event.code === "Escape") toggle(false); });
