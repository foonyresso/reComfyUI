// node tests/img2img.mjs: the sizes of an i2i run.
import assert from "node:assert/strict";
import { plan, round64, ceil64 } from "../web/js/img2img/plan.js";

const src = { width: 1000, height: 600 };
// Resize to: the nearest multiples of 64.
assert.deepEqual(plan(src, { width: 1024, height: 640 }), { width: 1024, height: 640, fill: false });
assert.deepEqual(plan(src, { width: 1000, height: 600 }), { width: 1024, height: 576, fill: false });
// An empty size means the picture's own.
assert.deepEqual(plan(src, {}), { width: 1024, height: 576, fill: false });
// Resize by: the factor is kept between 0.5 and 4.
assert.deepEqual(plan(src, { by: true, scale: 2 }), { width: 1984, height: 1216, fill: false });
assert.equal(plan(src, { by: true, scale: 99 }).width, round64(4000));
assert.equal(plan(src, { by: true, scale: 0.1 }).width, round64(500));
// Fill the edges: a smaller picture stays as it is and the rest is padded.
const small = plan({ width: 500, height: 500 }, { width: 1024, height: 1024, fill: true, feather: 40 });
assert.deepEqual(small.pad, { left: 262, top: 262, right: 262, bottom: 262 });
assert.deepEqual(small.inner, { width: 500, height: 500 });
assert.equal(small.feather, 40);
// A bigger picture shrinks to fit and fills the other side.
const big = plan({ width: 2000, height: 1000 }, { width: 1024, height: 1024, fill: true });
assert.deepEqual(big.inner, { width: 1024, height: 512 });
assert.deepEqual(big.pad, { left: 0, top: 256, right: 0, bottom: 256 });
// Nothing to fill is a plain resize.
assert.equal(plan({ width: 1024, height: 1024 }, { width: 1024, height: 1024, fill: true }).fill, false);
// By + fill rounds the size up, so the picture is not cut.
const by = plan({ width: 1000, height: 600 }, { by: true, scale: 1, fill: true });
assert.equal(by.width, ceil64(1000));
assert.equal(by.pad.left + by.inner.width + by.pad.right, by.width);
console.log("img2img: ok");
