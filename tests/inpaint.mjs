// node tests/inpaint.mjs: the region and the size of an inpaint run.
import assert from "node:assert/strict";
import { limit, grow, region } from "../web/js/inpaint/region.js";

const image = { width: 3000, height: 2000 };
// Limits: multiples of 64, side up to 2368, total up to 2048 × 2048.
assert.deepEqual(limit(1000, 1000), { width: 1024, height: 1024 });
assert.deepEqual(limit(5000, 100), { width: 2368, height: 128 });
const big = limit(2368, 2368);
assert.ok(big.width * big.height <= 2048 * 2048 && big.width % 64 === 0 && big.height % 64 === 0);

// The blur makes the area bigger and keeps it inside the picture.
assert.deepEqual(grow({ x: 10, y: 100, w: 50, h: 50 }, 32, image), { x: 0, y: 68, w: 92, h: 114 });

// Auto, a face of 654 × 764 (+ 32 px of blur on each side): the crop is the area, the work size is bigger.
let r = region(grow({ x: 1000, y: 600, w: 654, h: 764 }, 32, image), image, { auto: true });
assert.deepEqual([r.crop.w, r.crop.h].map(n => Math.abs(n - 718) < 70 || Math.abs(n - 828) < 70), [true, true]);
assert.ok(r.width * r.height >= 1024 * 1024 && r.width % 64 === 0 && r.height % 64 === 0 && r.scale > 1);
assert.ok(r.crop.x <= 968 && r.crop.x + r.crop.w >= 1686 && r.crop.y <= 568 && r.crop.y + r.crop.h >= 1396);
// Auto: an area that is already big is not scaled up.
r = region({ x: 100, y: 100, w: 1600, h: 1200 }, image, { auto: true });
assert.ok(r.scale <= 1.05 && r.crop.w >= 1600);
// Auto: a tiny area still gets a work size of at least 512 a side and 1024² in all.
r = region({ x: 500, y: 500, w: 40, h: 40 }, image, { auto: true });
assert.ok(r.width >= 512 && r.height >= 512 && r.width * r.height >= 1024 * 1024);
assert.ok(r.crop.w < 200);
// Manual: the size is as asked, the crop covers the area at one scale.
r = region({ x: 1000, y: 600, w: 718, h: 828 }, image, { width: 1024, height: 1024 });
assert.deepEqual([r.width, r.height], [1024, 1024]);
assert.ok(r.crop.w >= 718 && r.crop.h >= 828);
// An area bigger than the limits is shrunk to the limits.
r = region({ x: 0, y: 0, w: 3000, h: 2000 }, image, { auto: true });
assert.ok(r.width <= 2368 && r.height <= 2368 && r.width * r.height <= 2048 * 2048 && r.scale < 1);
// A small picture: the region stays inside it.
r = region({ x: 10, y: 10, w: 50, h: 50 }, { width: 400, height: 300 }, { auto: true });
assert.ok(r.crop.x >= 0 && r.crop.y >= 0 && r.crop.x + r.crop.w <= 400 && r.crop.y + r.crop.h <= 300);
console.log("inpaint: ok");

// The graph puts the redrawn region back into the whole picture before saving.
import { addPaste } from "../web/js/i2i/graph.js";
const graph = {};
const out = addPaste(graph, { paste: { file: "reComfyUI/full.png", crop: { x: 10, y: 20, w: 300, h: 200 } } }, ["decode", 0]);
assert.deepEqual(out, ["pasteComposite", 0]);
assert.equal(graph.pasteComposite.class_type, "ImageCompositeMasked");
assert.deepEqual([graph.pasteComposite.inputs.x, graph.pasteComposite.inputs.y], [10, 20]);
assert.deepEqual([graph.pasteSize.inputs.width, graph.pasteSize.inputs.height], [300, 200]);
console.log("inpaint graph: ok");
