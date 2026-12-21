// The part of a canvas that has pixels: { x, y, w, h } or null. Remembered per canvas, because a canvas
// is never drawn on again once something else may look at it (see doc.js).
const known = new WeakMap();

export function opaqueBounds(canvas) {
  if (known.has(canvas)) return known.get(canvas);
  const { width, height } = canvas;
  const data = canvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, width, height).data;
  let x1 = width, y1 = height, x2 = -1, y2 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3]) {
        if (x < x1) x1 = x;
        if (x > x2) x2 = x;
        if (y < y1) y1 = y;
        y2 = y;
      }
  const bounds = x2 < 0 ? null : { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 };
  known.set(canvas, bounds);
  return bounds;
}
