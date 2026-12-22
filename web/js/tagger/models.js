// The choice of the model at the side, each with its download button while its files are not on the disk.
import { watch, download, refresh } from "../downloads/store.js";
import { size, element, progress } from "../downloads/parts.js";
import { t } from "../lang/index.js";
import { MODELS, model, setPrefs } from "./prefs.js";

let state = null; // as downloads/store.js gives it; false when ComfyUI does not say

const items = one => one.files.map(id => state && state.catalog.find(item => item.id === id));
export const ready = (one = model()) => items(one).every(item => item?.present);
// This ComfyUI does not know the tagger yet: it was not restarted after the update.
export const known = () => state === null || items(model()).every(Boolean);

// Asks again each time the tab opens, and while it is open until ComfyUI knows the tagger: the page may be older than
// the last restart of ComfyUI, and would go on asking for a restart that has been done.
let timer = 0;
export async function lookForModels() {
  stopLooking();
  const mine = timer = setTimeout(() => {}, 0);
  await refresh();
  if (mine === timer && !known()) timer = setTimeout(lookForModels, 3000);
}
export function stopLooking() { clearTimeout(timer); timer = 0; }

function row(one, choose) {
  const input = element("input", { type: "radio", name: "tagger-model", checked: one === model() });
  input.addEventListener("change", () => { setPrefs({ model: one.id }); choose(); });
  const made = element("div", { className: "tagger-model" },
    element("label", {}, input, element("b", { textContent: one.name }), element("small", { textContent: t(one.about) })));
  const missing = items(one).filter(item => item && !item.present);
  if (!missing.length) return made;
  const busy = missing.find(item => item.done !== null);
  const get = element("button", { type: "button", disabled: !!busy,
    textContent: busy ? progress(busy) : t("Скачати ({0})", size(missing.reduce((sum, item) => sum + item.size, 0))) });
  get.addEventListener("click", () => missing.forEach(item => download(item.id)));
  made.append(get);
  const broken = missing.find(item => item.error);
  if (broken && !busy) made.append(element("small", { className: "error", textContent: progress(broken) }));
  return made;
}

// `changed(chosen)`: true when the user picked another model, false when files came or went.
export function mountModels(place, changed) {
  const draw = () => {
    const focused = place.contains(document.activeElement) && document.activeElement.type === "radio";
    place.replaceChildren(...MODELS.map(one => row(one, () => { draw(); changed(true); })));
    if (focused) place.querySelector("input:checked")?.focus();
  };
  let last = "";
  watch(next => {
    state = next;
    const now = JSON.stringify(MODELS.map(one => items(one).map(item => item && [item.present, item.done, item.error])));
    if (now === last) return; // nothing new: do not take the button from under the mouse
    last = now;
    draw();
    changed(false);
  });
  draw();
}
