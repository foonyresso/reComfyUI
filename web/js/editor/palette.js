// The colours to pick from: white and black, then the colours of the picture from the most common down.
// Counted on a small copy of all visible layers, a while after the picture last changed.
import { events } from "./doc.js";
import { flatten } from "./render.js";
import { doc } from "./doc.js";
import { prefs, savePrefs } from "./prefs.js";
import { t } from "../lang/index.js";

const COUNT = 30;
let colours = ["#ffffff", "#000000"];
const views = new Set();

const hex = (r, g, b) => "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
const parse = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 30;

function count() {
  if (!doc.width) return ["#ffffff", "#000000"];
  const k = Math.min(1, 160 / Math.max(doc.width, doc.height));
  const small = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(doc.width * k)), height: Math.max(1, Math.round(doc.height * k)) });
  const ctx = small.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(flatten(), 0, 0, small.width, small.height);
  const px = ctx.getImageData(0, 0, small.width, small.height).data;
  // Colours close to each other are counted together (16 steps a channel), the average stands for them.
  const bins = new Map();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const key = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | px[i + 2] >> 4;
    const bin = bins.get(key) ?? bins.set(key, [0, 0, 0, 0]).get(key);
    bin[0] += px[i]; bin[1] += px[i + 1]; bin[2] += px[i + 2]; bin[3]++;
  }
  const picked = [[255, 255, 255], [0, 0, 0]];
  for (const [r, g, b, n] of [...bins.values()].sort((a, b) => b[3] - a[3])) {
    const rgb = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    if (picked.some(p => near(p, rgb))) continue;
    picked.push(rgb);
    if (picked.length >= COUNT) break;
  }
  return picked.map(rgb => hex(...rgb));
}

function draw(view) {
  view.replaceChildren(...colours.map(colour => {
    const swatch = document.createElement("button");
    swatch.type = "button";
    swatch.style.background = colour;
    swatch.title = colour;
    swatch.setAttribute("aria-label", t("Колір {0}", colour));
    swatch.classList.toggle("chosen", colour === prefs.color);
    swatch.addEventListener("click", () => setColour(colour));
    return swatch;
  }));
}

const listeners = new Set();
export const onColour = listener => listeners.add(listener);

export function setColour(colour) {
  prefs.color = colour;
  savePrefs();
  for (const view of views) if (view.isConnected) draw(view); else views.delete(view);
  for (const listener of listeners) listener(colour);
}

// A grid of swatches that stays up to date while it is on the page.
export function paletteView() {
  const view = document.createElement("div");
  view.className = "palette";
  views.add(view);
  draw(view);
  return view;
}

let timer = 0;
events.addEventListener("change", event => {
  if (event.detail === "stroke" || event.detail === "selection") return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    colours = count();
    for (const view of views) if (view.isConnected) draw(view); else views.delete(view);
  }, 700);
});
