// Adjustment layers: what each one changes and how. They change everything under them, through their mask.
// A browser with canvas filters (Chrome, Edge, Firefox, the window) does it on the GPU; Safari gets the same
// result from the colour matrices of the CSS filter spec, pixel by pixel.
export const kinds = {
  light: { name: "Яскравість / контраст", values: { brightness: 0, contrast: 0 },
    sliders: [["brightness", "Яскравість", -100, 100], ["contrast", "Контраст", -100, 100]] },
  hue: { name: "Відтінок / насиченість", values: { hue: 0, saturation: 0, lightness: 0 },
    sliders: [["hue", "Відтінок", -180, 180], ["saturation", "Насиченість", -100, 100], ["lightness", "Світлість", -100, 100]] },
  mono: { name: "Чорно-біле", values: {}, sliders: [] },
  invert: { name: "Інверсія", values: {}, sliders: [] },
  // Not a change of what is below but a fill over it, as in Photoshop's list: its blend mode and mask apply.
  gradient: { name: "Градієнт", values: { from: "#000000", to: "#ffffff", clear: false, angle: 90 },
    colours: [["from", "Початок"], ["to", "Кінець"]], toggles: [["clear", "Кінець прозорий"]],
    sliders: [["angle", "Кут", -180, 180]] },
};

// A linear gradient across the whole picture at the given angle (0 = left to right, 90 = top to bottom).
function drawGradient({ from, to, clear, angle }, target) {
  const { width: w, height: h } = target.canvas;
  const a = angle * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
  const half = (Math.abs(dx) * w + Math.abs(dy) * h) / 2;
  const fill = target.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
  fill.addColorStop(0, from);
  fill.addColorStop(1, clear ? `${from}00` : to);
  target.fillStyle = fill;
  target.fillRect(0, 0, w, h);
}

// The adjustment as a list of CSS filter functions.
function steps({ type, ...v }) {
  if (type === "light") return [["brightness", 1 + v.brightness / 100], ["contrast", 1 + v.contrast / 100]];
  if (type === "hue") return [["hue-rotate", v.hue], ["saturate", 1 + v.saturation / 100], ["brightness", 1 + v.lightness / 100]];
  if (type === "mono") return [["grayscale", 1]];
  return [["invert", 1]];
}

export const filterText = adjust =>
  steps(adjust).map(([name, value]) => name === "hue-rotate" ? `${name}(${value}deg)` : `${name}(${value})`).join(" ");

let gpu = null;
function hasFilter() {
  if (gpu !== null) return gpu;
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.filter = "invert(1)";
  ctx.fillRect(0, 0, 1, 1);
  return gpu = ctx.getImageData(0, 0, 1, 1).data[0] < 128;
}

// 3×3 colour matrix and offset for each step, as in the Filter Effects spec.
function matrix(name, a) {
  if (name === "brightness") return [[a, 0, 0, 0, a, 0, 0, 0, a], 0];
  if (name === "contrast") return [[a, 0, 0, 0, a, 0, 0, 0, a], (0.5 - 0.5 * a) * 255];
  if (name === "invert") return [[-1, 0, 0, 0, -1, 0, 0, 0, -1], 255];
  if (name === "grayscale") a = 0;
  if (name === "saturate" || name === "grayscale") return [[
    .213 + .787 * a, .715 - .715 * a, .072 - .072 * a,
    .213 - .213 * a, .715 + .285 * a, .072 - .072 * a,
    .213 - .213 * a, .715 - .715 * a, .072 + .928 * a], 0];
  const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
  return [[
    .213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928,
    .213 - c * .213 + s * .143, .715 + c * .285 + s * .140, .072 - c * .072 - s * .283,
    .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072], 0];
}

// Draws `source` changed by the adjustment into the 2D context `target` (same size).
export function apply(adjust, source, target) {
  if (adjust.type === "gradient") return drawGradient(adjust, target);
  if (hasFilter()) {
    target.filter = filterText(adjust);
    target.drawImage(source, 0, 0);
    target.filter = "none";
    return;
  }
  const { width, height } = source;
  const data = source.getContext("2d").getImageData(0, 0, width, height);
  const px = data.data;
  for (const [name, value] of steps(adjust)) {
    const [m, add] = matrix(name, value);
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      px[i] = m[0] * r + m[1] * g + m[2] * b + add;
      px[i + 1] = m[3] * r + m[4] * g + m[5] * b + add;
      px[i + 2] = m[6] * r + m[7] * g + m[8] * b + add;
    }
  }
  target.putImageData(data, 0, 0);
}
