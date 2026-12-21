// Which part of the picture an inpaint run works on, and at what size. Pure functions.
// The run crops a region around the painted area, redraws it at width × height and puts it back on its place.
// Every side the model sees is a multiple of 64, at most 2368, and width × height is at most 2048 × 2048.

export const STEP = 64, MAX_SIDE = 2368, MAX_AREA = 2048 * 2048;
export const MIN_AUTO = 512; // the auto size is never smaller: models draw badly on tiny pictures
export const PAD = 32;       // the region is a little bigger than the painted area (px of the picture on each side)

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

// box: { x, y, w, h } of the painted area; image: { width, height }; o: { auto, width, height }.
// Gives { crop: { x, y, w, h } (in picture pixels), width, height } (the size the model works at).
export function region(box, image, o) {
  const rw = Math.min(image.width, box.w + 2 * PAD), rh = Math.min(image.height, box.h + 2 * PAD);
  let gen = o.auto
    ? limit(Math.max(MIN_AUTO, up(rw)), Math.max(MIN_AUTO, up(rh)))
    : limit(Number(o.width) || 1024, Number(o.height) || 1024);
  // Small area: the region is as big as the size (1:1). Big area: the region grows and is shrunk to the size.
  const k = Math.max(1, rw / gen.width, rh / gen.height);
  let [cw, ch] = [Math.round(gen.width * k), Math.round(gen.height * k)];
  // A picture smaller than the region: the region is the picture, the size follows it.
  if (cw > image.width || ch > image.height) {
    [cw, ch] = [Math.min(cw, image.width), Math.min(ch, image.height)];
    gen = limit(cw / k, ch / k);
  }
  const x = Math.min(image.width - cw, Math.max(0, Math.round(box.x + box.w / 2 - cw / 2)));
  const y = Math.min(image.height - ch, Math.max(0, Math.round(box.y + box.h / 2 - ch / 2)));
  return { crop: { x, y, w: cw, h: ch }, width: gen.width, height: gen.height };
}
