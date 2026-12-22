// Tools that cannot be used right now: their icon is grey and does nothing. Every such rule is here.
import { show } from "./menus.js";
import { choose } from "./toolbar.js";
import { running, subscribe } from "./batch/run.js";
import { t } from "./lang/index.js";

const editing = () => document.body.dataset.mode !== "t2i"; // i2i and inpaint

const RULES = [
  { find: '#rail [data-panel="hires"]', off: editing, why: "Hires fix не працює в i2i та inpaint" },
  // The batch ignores the source picture, and the X/Y/Z table would land in the layers. A batch that is still
  // running keeps the icon, so that it can be stopped.
  { find: '#rail [data-panel="scripts"]', off: () => editing() && !running(), why: "Скрипти не працюють в i2i та inpaint" },
  { find: '#rail [data-panel="control"]', off: () => true, why: "ControlNet ще не працює" },
  // In inpaint the active layer is the mask, there is nothing to clone into.
  { find: '#toolbar [data-tool="stamp"]', off: () => document.body.dataset.mode === "inpaint", why: "Клон-штамп не працює в inpaint" },
  { find: '#toolbar [data-tool="shape"]', off: () => true, why: "Фігура ще не працює" },
].map(rule => ({ ...rule, button: document.querySelector(rule.find) }));

for (const rule of RULES) rule.title = rule.button.title;

function update() {
  for (const { button, off, why, title } of RULES) {
    button.disabled = off();
    button.title = button.disabled ? t(why) : title;
    if (!button.disabled) continue;
    if (button.getAttribute("aria-expanded") === "true") show(null);
    if (button.dataset.tool && document.body.dataset.tool === button.dataset.tool) choose("hand");
  }
}

addEventListener("recomfy:mode", update);
subscribe(update);
update();
