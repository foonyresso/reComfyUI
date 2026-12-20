// The PNG Info screen: a drop zone with the picture, and the card with its record beside it.
// A tab bar can mount it with openPngInfo() / closePngInfo(); until then entry.js has a button.
import { readMeta } from "./parse.js";
import { createPanel } from "./panel.js";
import { setTarget } from "./input.js";
import { generationTarget } from "./generation.js";
import { sendToGenerator } from "./send.js";
import { closeInfo } from "./overlay.js";
import { t } from "../lang/index.js";

const layer = document.getElementById("pnginfo");
const zone = layer.querySelector(".zone");
const picture = layer.querySelector("img");
const side = layer.querySelector(".side");
const picker = layer.querySelector("input[type=file]");
let url = null;
let token = 0;

async function load(blob) {
  const mine = ++token;
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(blob);
  picture.src = url;
  zone.classList.add("filled");
  side.replaceChildren(Object.assign(document.createElement("p"), { className: "hint", textContent: t("Читаю…") }));
  const meta = await readMeta(await blob.arrayBuffer()).catch(() => null);
  if (mine !== token) return;
  side.replaceChildren(createPanel(meta, { onSend: data => { sendToGenerator(data); closePngInfo(); } }));
}

const target = {
  image: load,
  text() {},
  error(message) { side.replaceChildren(Object.assign(document.createElement("p"), { className: "hint error", textContent: message })); },
};

export function openPngInfo() {
  closeInfo();
  layer.hidden = false;
  setTarget(target);
}

export function closePngInfo() {
  layer.hidden = true;
  setTarget(generationTarget);
}

zone.addEventListener("click", () => picker.click());
picker.addEventListener("change", () => { if (picker.files[0]) load(picker.files[0]); picker.value = ""; });
layer.querySelector("[data-close]").addEventListener("click", closePngInfo);
addEventListener("keydown", event => { if (event.code === "Escape" && !layer.hidden) closePngInfo(); });
