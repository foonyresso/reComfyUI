// The sizes of an i2i run. Pure functions.
// Every side the model sees is a multiple of 64.

export const STEP = 64;
export const round64 = n => Math.max(STEP, Math.round(n / STEP) * STEP);
export const ceil64 = n => Math.max(STEP, Math.ceil(n / STEP) * STEP);
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// What the run will do with a picture of source.width × source.height.
// o: { by: bool, scale: 0.5..4, width, height (when not `by`), fill: bool, feather: px }
export function plan(source, o) {
  const scale = clamp(Number(o.scale) || 1, 0.5, 4);
  let width, height;
  if (o.by) {
    // Filling the edges rounds up, so that the picture is never cut; a plain resize takes the nearest size.
    const snap = o.fill ? ceil64 : round64;
    [width, height] = [snap(source.width * scale), snap(source.height * scale)];
  } else {
    [width, height] = [round64(o.width || source.width), round64(o.height || source.height)];
  }
  if (!o.fill) return { width, height, fill: false };
  // The picture keeps its shape: a smaller one stays as it is, a bigger one shrinks to fit. By is exact.
  const fit = o.by ? scale : Math.min(1, width / source.width, height / source.height);
  const inner = { width: Math.min(width, Math.round(source.width * fit)), height: Math.min(height, Math.round(source.height * fit)) };
  const left = Math.floor((width - inner.width) / 2), top = Math.floor((height - inner.height) / 2);
  const pad = { left, top, right: width - inner.width - left, bottom: height - inner.height - top };
  // Nothing to fill: it is a plain resize.
  if (!(pad.left || pad.top || pad.right || pad.bottom)) return { width, height, fill: false };
  return { width, height, fill: true, inner, pad, feather: Math.max(0, Math.round(Number(o.feather) || 0)) };
}
