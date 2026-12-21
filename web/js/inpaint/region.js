// Which part of the picture an inpaint run works on, and at what size. Pure functions.
// The run cuts out the painted area (a little bigger, by the edge blur), redraws it at a bigger size, where the
// model draws more detail, and puts it back shrunk to the old size.
// Every side the model sees is a multiple of 64, at most 2368, and width × height is at most 2048 × 2048.

export const STEP = 64, MAX_SIDE = 2368, MAX_AREA = 2048 * 2048;
export const MIN_AREA = 1024 * 1024; // Auto: a small area is drawn at least with this many pixels
export const MIN_SIDE = 512;

const up = n => Math.max(STEP, Math.ceil(n / STEP) * STEP);
const down = n => Math.max(STEP, Math.floor(n / STEP) * STEP);
const nearest = n => Math.max(STEP, Math.round(n / STEP) * STEP);

// The limits: multiples of 64, a side up to 2368, the total up to 2048 × 2048 (both sides shrink alike).
export function limit(width, height) {
  let [w, h] = [Math.min(MAX_SIDE, nearest(width)), Math.min(MAX_SIDE, nearest(height))];
  if (w * h > MAX_AREA) {
    const k = Math.sqrt(MAX_AREA / (w * h));
    [w, h] = [down(w * k), down(h * k)];
  }
  return { width: w, height: h };
}

// The painted box made bigger by `by` px on every side (the edge blur), kept inside the picture.
export function grow(box, by, image) {
  const x = Math.max(0, box.x - by), y = Math.max(0, box.y - by);
  return { x, y, w: Math.min(image.width, box.x + box.w + by) - x, h: Math.min(image.height, box.y + box.h + by) - y };
}

// The size the model works at for an area of w × h. o: { auto, width, height }.
export function workSize(w, h, o) {
  if (!o.auto) return limit(Number(o.width) || 1024, Number(o.height) || 1024);
  // Auto: the area keeps its shape and is scaled up to at least MIN_AREA pixels (never down, except for the limits).
  const k = Math.max(1, Math.sqrt(MIN_AREA / (w * h)));
  return limit(Math.max(MIN_SIDE, up(w * k)), Math.max(MIN_SIDE, up(h * k)));
}

// box: { x, y, w, h } of the area to redraw (already grown by the blur); image: { width, height };
// o: { auto, width, height }. Gives { crop: { x, y, w, h } (picture pixels), width, height (the work size),
// scale (work size / crop) }.
export function region(box, image, o) {
  const [rw, rh] = [Math.min(image.width, box.w), Math.min(image.height, box.h)];
  const gen = workSize(rw, rh, o);
  // One scale for both sides: the region is as big as the work size allows to cover the area.
  const k = Math.min(gen.width / rw, gen.height / rh);
  const cw = Math.min(image.width, Math.max(rw, Math.round(gen.width / k)));
  const ch = Math.min(image.height, Math.max(rh, Math.round(gen.height / k)));
  const x = Math.min(image.width - cw, Math.max(0, Math.round(box.x + box.w / 2 - cw / 2)));
  const y = Math.min(image.height - ch, Math.max(0, Math.round(box.y + box.h / 2 - ch / 2)));
  return { crop: { x, y, w: cw, h: ch }, width: gen.width, height: gen.height, scale: gen.width / cw };
}
