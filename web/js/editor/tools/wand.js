// The magic wand (W): selects the pixels of a similar colour around the click (or all of them in the picture
// with "Суміжні" off). It looks at all visible layers. Shift adds, Alt takes away.
import { doc, makeCanvas } from "../doc.js";
import { flatten } from "../render.js";
import { prefs } from "../prefs.js";
import { selectPixels } from "./select.js";

export function wandSelect(p, mode) {
  const { width, height } = doc;
  const x0 = Math.floor(p.x), y0 = Math.floor(p.y);
  if (x0 < 0 || y0 < 0 || x0 >= width || y0 >= height) return;
  const source = flatten();
  const px = source.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, width, height).data;
  const start = (y0 * width + x0) * 4;
  const [r, g, b, a] = [px[start], px[start + 1], px[start + 2], px[start + 3]];
  const limit = prefs.tolerance;
  const like = i => Math.max(Math.abs(px[i] - r), Math.abs(px[i + 1] - g), Math.abs(px[i + 2] - b), Math.abs(px[i + 3] - a)) <= limit;
  const out = new ImageData(width, height);
  const o = out.data;
  const mark = i => { o[i] = o[i + 1] = o[i + 2] = o[i + 3] = 255; };
  if (!prefs.contiguous) {
    for (let i = 0; i < px.length; i += 4) if (like(i)) mark(i);
  } else {
    // Scanline flood fill.
    const seen = new Uint8Array(width * height);
    const stack = [[x0, y0]];
    while (stack.length) {
      const [sx, y] = stack.pop();
      let x = sx;
      while (x > 0 && !seen[y * width + x - 1] && like((y * width + x - 1) * 4)) x--;
      let up = false, down = false;
      for (; x < width; x++) {
        const k = y * width + x;
        if (seen[k] || !like(k * 4)) break;
        seen[k] = 1;
        mark(k * 4);
        if (y > 0) {
          const ok = !seen[k - width] && like((k - width) * 4);
          if (ok && !up) stack.push([x, y - 1]);
          up = ok;
        }
        if (y < height - 1) {
          const ok = !seen[k + width] && like((k + width) * 4);
          if (ok && !down) stack.push([x, y + 1]);
          down = ok;
        }
      }
    }
  }
  const shape = makeCanvas();
  shape.getContext("2d").putImageData(out, 0, 0);
  selectPixels(shape, 0, 0, mode);
}

export const wand = {
  down(p, event) { wandSelect(p, event.shiftKey ? "add" : event.altKey ? "remove" : "new"); },
};
