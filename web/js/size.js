// Size picker. A ratio chip sets the shape, a size chip sets the longer side.
// Click the active ratio again to step the longer side up to the next size that fits in 1%.
import { t } from "./lang/index.js";

const RATIOS = [[1, 1], [4, 3], [3, 2], [8, 5], [16, 9], [21, 9]];
const LONGS = [512, 768, 1024, 1152, 1280, 1344, 1536, 2048];
const PORTRAIT_H = 56, LANDSCAPE_W = 46;
const STEP = 64, SHORT_STEP = 8, MAX = 4096, TOLERANCE = 0.01;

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

// The short side for a long side (a multiple of 64): a multiple of 8 within 1% of the ratio, or null.
function fit([a, b], long) {
  const exact = long * b / a;
  const short = Math.max(SHORT_STEP, Math.round(exact / SHORT_STEP) * SHORT_STEP);
  return Math.abs(short - exact) / exact <= TOLERANCE ? short : null;
}
// Any long side works as a fallback: the short side rounds to 8.
const loose = ([a, b], long) => Math.max(8, Math.round(long * b / a / 8) * 8);

function nearest(ratio, long) {
  for (let d = 0; d <= MAX; d += STEP)
    for (const l of [long + d, long - d])
      if (l >= STEP && l <= MAX && fit(ratio, l)) return l;
  return long;
}

// Portrait is the default: a square or an empty field counts as portrait.
const portrait = () => read(hField) >= read(wField);
function apply(ratio, long) {
  const short = fit(ratio, long) ?? loose(ratio, long);
  portrait() ? write(short, long) : write(long, short);
}
const activeRatio = () => {
  const w = read(wField), h = read(hField), r = Math.max(w, h) / Math.min(w, h);
  return RATIOS.find(([a, b]) => Math.abs(r - a / b) / (a / b) <= TOLERANCE);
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
      while (next <= MAX && !fit(ratio, next)) next += STEP;
      if (next <= MAX) apply(ratio, next);
    } else apply(ratio, nearest(ratio, long));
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
      write(Math.round(w * scale / 8) * 8, Math.round(h * scale / 8) * 8);
    }
  });
  longBox.append(button);
}
document.getElementById("size-swap").addEventListener("click", () => write(read(hField), read(wField)));
for (const field of [wField, hField]) field.addEventListener("input", mark);
mark();
