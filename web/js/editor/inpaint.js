// Filling a hole from what is around it, for the healing brush and content-aware fill.
// 1. A smooth fill: push-pull (a pyramid of ever smaller copies, so colours flow in from all sides), then a few
//    rounds of smoothing inside the hole.
// 2. Texture: a stretch of the picture next to the hole, the side with the most picture, is copied in, and
//    corrected by the difference of the two smooth fills (the hole's and the same shape over that stretch),
//    so it melts into the edges of the hole (a membrane clone, close to Poisson blending).
// Works on RGBA pixels (Uint8ClampedArray) of a w×h area and a hole (Uint8Array, 1 = fill). Changes `px` in place.
export function fillHole(px, hole, w, h) {
  const n = w * h;
  const inside = [];
  for (let i = 0; i < n; i++) if (hole[i]) inside.push(i);
  if (!inside.length) return;
  const fill = smooth(px, hole, inside, w, h);
  const [, , bw, bh] = bounds(hole, w, h);
  const known = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !hole[y * w + x] && px[(y * w + x) * 4 + 3];
  let best = null, bestScore = -1;
  for (const [dx, dy] of [[-bw, 0], [bw, 0], [0, -bh], [0, bh], [-bw, -bh], [bw, bh], [-bw, bh], [bw, -bh]]) {
    let score = 0;
    for (const i of inside) if (known(i % w + dx, ((i / w) | 0) + dy)) score++;
    if (score > bestScore) { bestScore = score; best = [dx, dy]; }
  }
  // The same shape over the stretch that is copied, and its own smooth fill.
  const shifted = new Uint8Array(n);
  const there = [];
  for (const i of inside) {
    const x = i % w + best[0], y = ((i / w) | 0) + best[1];
    if (x >= 0 && y >= 0 && x < w && y < h) { shifted[y * w + x] = 1; there.push(y * w + x); }
  }
  const copy = new Uint8ClampedArray(px);
  const fillThere = there.length ? smooth(copy, shifted, there, w, h) : null;
  for (const i of inside) {
    const x = i % w + best[0], y = ((i / w) | 0) + best[1];
    const s = known(x, y) ? y * w + x : -1;
    for (let c = 0; c < 3; c++)
      px[i * 4 + c] = s >= 0 ? px[s * 4 + c] + fill[i * 3 + c] - fillThere[s * 3 + c] : fill[i * 3 + c];
    px[i * 4 + 3] = 255;
  }
}

function smooth(px, hole, inside, w, h) {
  const n = w * h;
  const value = [new Float32Array(n * 3)];
  const weight = [new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    if (hole[i] || px[i * 4 + 3] === 0) continue;
    weight[0][i] = 1;
    for (let c = 0; c < 3; c++) value[0][i * 3 + c] = px[i * 4 + c];
  }
  const sizes = [[w, h]];
  // Pull: each level is half the size, a weighted average of the known pixels.
  while (sizes.at(-1)[0] > 1 || sizes.at(-1)[1] > 1) {
    const [pw, ph] = sizes.at(-1), cw = Math.ceil(pw / 2), ch = Math.ceil(ph / 2);
    const v = new Float32Array(cw * ch * 3), wt = new Float32Array(cw * ch);
    const pv = value.at(-1), pwt = weight.at(-1);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const i = y * pw + x, j = (y >> 1) * cw + (x >> 1), k = pwt[i];
      if (!k) continue;
      wt[j] += k;
      for (let c = 0; c < 3; c++) v[j * 3 + c] += pv[i * 3 + c] * k;
    }
    for (let j = 0; j < cw * ch; j++) if (wt[j]) {
      for (let c = 0; c < 3; c++) v[j * 3 + c] /= wt[j];
      wt[j] = Math.min(1, wt[j]);
    }
    value.push(v);
    weight.push(wt);
    sizes.push([cw, ch]);
  }
  // Push: unknown pixels take the bilinear value of the level below.
  for (let l = sizes.length - 2; l >= 0; l--) {
    const [lw, lh] = sizes[l], [cw, ch] = sizes[l + 1];
    const v = value[l], wt = weight[l], cv = value[l + 1];
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = y * lw + x;
      if (wt[i] >= 1) continue;
      const fx = Math.min(cw - 1, Math.max(0, (x - 0.5) / 2)), fy = Math.min(ch - 1, Math.max(0, (y - 0.5) / 2));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(cw - 1, x0 + 1), y1 = Math.min(ch - 1, y0 + 1);
      const ax = fx - x0, ay = fy - y0;
      for (let c = 0; c < 3; c++) {
        const up = (cv[(y0 * cw + x0) * 3 + c] * (1 - ax) + cv[(y0 * cw + x1) * 3 + c] * ax) * (1 - ay)
          + (cv[(y1 * cw + x0) * 3 + c] * (1 - ax) + cv[(y1 * cw + x1) * 3 + c] * ax) * ay;
        v[i * 3 + c] = v[i * 3 + c] * wt[i] + up * (1 - wt[i]);
      }
      wt[i] = 1;
    }
  }
  const fill = value[0];
  // Smoothing inside the hole: each pixel becomes the average of its neighbours.
  for (let round = 0; round < 40; round++)
    for (const i of inside) {
      const x = i % w, y = (i / w) | 0;
      const l = x > 0 ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y > 0 ? i - w : i, d = y < h - 1 ? i + w : i;
      for (let c = 0; c < 3; c++) fill[i * 3 + c] = (fill[l * 3 + c] + fill[r * 3 + c] + fill[u * 3 + c] + fill[d * 3 + c]) / 4;
    }
  return fill;
}

export function bounds(hole, w, h) {
  let x1 = w, y1 = h, x2 = -1, y2 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (hole[y * w + x]) {
    if (x < x1) x1 = x;
    if (x > x2) x2 = x;
    if (y < y1) y1 = y;
    y2 = y;
  }
  return x2 < 0 ? [0, 0, 0, 0] : [x1, y1, x2 - x1 + 1, y2 - y1 + 1];
}
