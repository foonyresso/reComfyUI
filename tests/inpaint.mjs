// node tests/inpaint.mjs: the region and the size of an inpaint run.
import assert from "node:assert/strict";
import { limit, region } from "../web/js/inpaint/region.js";

const image = { width: 3000, height: 2000 };
// Limits: multiples of 64, side up to 2368, total up to 2048 × 2048.
assert.deepEqual(limit(1000, 1000), { width: 1024, height: 1024 });
assert.deepEqual(limit(5000, 100), { width: 2368, height: 128 });
const big = limit(2368, 2368);
assert.ok(big.width * big.height <= 2048 * 2048 && big.width % 64 === 0 && big.height % 64 === 0);

// Manual: a small area keeps the size 1:1, the area stays inside the region.
let r = region({ x: 1000, y: 800, w: 100, h: 100 }, image, { width: 1024, height: 768 });
assert.deepEqual([r.width, r.height, r.crop.w, r.crop.h], [1024, 768, 1024, 768]);
assert.ok(r.crop.x <= 1000 && r.crop.x + r.crop.w >= 1100);
// Manual: an area bigger than the size shrinks the region to it.
r = region({ x: 100, y: 100, w: 1800, h: 600 }, image, { width: 1024, height: 1024 });
assert.ok(r.crop.w >= 1800 && r.width === 1024);
// Auto: a bit bigger than the area, rounded up to 64, never under 512.
r = region({ x: 500, y: 500, w: 700, h: 300 }, image, { auto: true });
assert.deepEqual([r.width, r.height], [768, 512]);
assert.ok(r.crop.w === 768 && r.crop.x <= 500 && r.crop.x + r.crop.w >= 1200);
// Auto: a huge area is limited.
r = region({ x: 0, y: 0, w: 3000, h: 2000 }, image, { auto: true });
assert.ok(r.width <= 2368 && r.height <= 2368 && r.width * r.height <= 2048 * 2048);
// A small picture: the region is the picture and stays inside it.
r = region({ x: 10, y: 10, w: 50, h: 50 }, { width: 400, height: 300 }, { auto: true });
assert.ok(r.crop.x >= 0 && r.crop.y >= 0 && r.crop.x + r.crop.w <= 400 && r.crop.y + r.crop.h <= 300);
console.log("inpaint: ok");
