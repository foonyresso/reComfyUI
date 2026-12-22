// Size picker. A ratio chip sets the shape, a size chip sets the longer side.
// Click the active ratio again to step the longer side up to the next size where the short side is within 2% of the ratio.
import { t } from "./lang/index.js";
import { RATIO } from "./reset/values.js";

const RATIOS = [[1, 1], [4, 3], [3, 2], [8, 5], [16, 9], [21, 9]];
const LONGS = [512, 768, 1024, 1152, 1280, 1344, 1536, 2048];
const PORTRAIT_H = 56, LANDSCAPE_W = 46;
const STEP = 64, SNAP = 64, MAX = 4096, TOLERANCE = 0.02, DRIFT = 0.04;

const [wField, hField] = ["width", "height"].map(key => document.querySelector(`[data-key="${key}"]`));
const ratioBox = document.getElementById("size-ratios");
const longBox = document.getElementById("size-long");

const read = field => Number(field.value) || Number(field.placeholder) || 1024;
const write = (w, h) => {
  for (const [field, value] of [[wField, w], [hField, h]]) {
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
};

// Every side is a multiple of 64. The short side is the nearest multiple of 64 to the ratio.
const snap = value => Math.max(SNAP, Math.round(value / SNAP) * SNAP);
const shortSide = ([a, b], long) => snap(long * b / a);
// Whether that short side stays within 2% of the exact ratio (16:9 at 1024 does, at 768 it does not).
const exact = (ratio, long) => Math.abs(shortSide(ratio, long) - long * ratio[1] / ratio[0]) / (long * ratio[1] / ratio[0]) <= TOLERANCE;

// Portrait is the default: a square or an empty field counts as portrait.
const portrait = () => read(hField) >= read(wField);
// The closest long side (by 64) whose pair is within 2% of the ratio.
function nearest(ratio, long) {
  for (let d = 0; d <= MAX; d += STEP)
    for (const l of [long + d, long - d])
      if (l >= STEP && l <= MAX && exact(ratio, l)) return l;
  return long;
}
function apply(ratio, long) {
  long = snap(long);
  // A long side that cannot give a clean pair (16:9 at 512 would become 8:5) moves to the closest one that can.
  if (Math.abs(shortSide(ratio, long) - long * ratio[1] / ratio[0]) / (long * ratio[1] / ratio[0]) > DRIFT) long = nearest(ratio, long);
  const short = shortSide(ratio, long);
  chosen = ratio;
  localStorage.recomfyRatio = ratio.join(":");
  portrait() ? write(short, long) : write(long, short);
}
// The ratio the user chose stays active while the pair is within 4% of it (768x448 is still 16:9);
// otherwise the closest ratio within 2%, if any.
let chosen = RATIOS.find(r => r.join(":") === (localStorage.recomfyRatio ?? RATIO));
export function chooseRatio(name) {
  chosen = RATIOS.find(r => r.join(":") === name);
  localStorage.recomfyRatio = name;
}
const activeRatio = () => {
  const w = read(wField), h = read(hField), r = Math.max(w, h) / Math.min(w, h);
  const error = ([a, b]) => Math.abs(r - a / b) / (a / b);
  if (chosen && error(chosen) <= DRIFT) return chosen;
  const best = RATIOS.reduce((x, y) => error(y) < error(x) ? y : x);
  return error(best) <= TOLERANCE ? best : undefined;
};
const longSide = () => Math.max(read(wField), read(hField));

function mark() {
  const ratio = activeRatio(), long = longSide();
  const up = portrait();
  ratioBox.dataset.orient = up ? "portrait" : "landscape";
  for (const button of ratioBox.children) {
    const [a, b] = button.dataset.ratio.split(":");
    // The button is the rectangle of its ratio, with the label inside.
    button.textContent = up ? `${b}:${a}` : `${a}:${b}`;
    // Fixed pixel sizes: the shape is the ratio, and all six fit in the panel.
    const [w, h] = up ? [PORTRAIT_H * b / a, PORTRAIT_H] : [LANDSCAPE_W, LANDSCAPE_W * b / a];
    button.style.width = `${Math.round(w)}px`;
    button.style.height = `${Math.round(h)}px`;
  }
  for (const button of ratioBox.children) button.setAttribute("aria-pressed", ratio && button.dataset.ratio === ratio.join(":"));
  for (const button of longBox.children) button.setAttribute("aria-pressed", Number(button.dataset.long) === long);
}

for (const ratio of RATIOS) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.ratio = ratio.join(":");
  button.title = t("Пропорції. Ще раз — більший розмір з тими ж пропорціями");
  button.addEventListener("click", () => {
    const long = longSide();
    const active = activeRatio();
    if (active && active.join(":") === button.dataset.ratio) {
      let next = long + STEP;
      while (next <= MAX && !exact(ratio, next)) next += STEP;
      if (next <= MAX) apply(ratio, next);
    } else apply(ratio, nearest(ratio, snap(long))); // a new ratio: the closest clean pair
  });
  ratioBox.append(button);
}
for (const long of LONGS) {
  const button = Object.assign(document.createElement("button"), { type: "button", textContent: long });
  button.dataset.long = long;
  button.title = t("Довша сторона");
  button.addEventListener("click", () => {
    const ratio = activeRatio();
    if (ratio) apply(ratio, long);
    else {
      const w = read(wField), h = read(hField), scale = long / Math.max(w, h);
      write(snap(w * scale), snap(h * scale));
    }
  });
  longBox.append(button);
}
document.getElementById("size-swap").addEventListener("click", () => write(read(hField), read(wField)));
for (const field of [wField, hField]) field.addEventListener("input", mark);
mark();
