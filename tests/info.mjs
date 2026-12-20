// node tests/info.mjs: reads of image metadata (web/js/info/parse.js).
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { readMeta, toText } from "../web/js/info/parse.js";

const crc = (() => {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  return bytes => { let c = ~0; for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
})();
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
  return Buffer.concat([size, body, sum]);
};
const png = (...chunks) => Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ...chunks, chunk("IEND", Buffer.alloc(0))]);
const text = (key, value) => chunk("tEXt", Buffer.from(`${key}\0${value}`, "latin1"));
const itxt = (key, value) => chunk("iTXt", Buffer.concat([Buffer.from(`${key}\0`), Buffer.from([0, 0, 0, 0]), Buffer.from(value)]));
const ztxt = (key, value) => chunk("zTXt", Buffer.concat([Buffer.from(`${key}\0`), Buffer.from([0]), deflateSync(Buffer.from(value))]));
const buffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);

// A1111 text
const a1111 = "1girl, (red:1.2)\nsecond line\nNegative prompt: bad hands, blurry\nSteps: 28, Sampler: Euler a, Schedule type: Karras, CFG scale: 6.5, Seed: 123, Size: 832x1216, Model: foo, Lora hashes: \"a: 1, b: 2\"";
for (const file of [png(text("parameters", a1111)), png(ztxt("parameters", a1111)), png(itxt("parameters", a1111))]) {
  const meta = await readMeta(buffer(file));
  assert.equal(meta.source, "A1111");
  assert.equal(meta.positive, "1girl, (red:1.2)\nsecond line");
  assert.equal(meta.negative, "bad hands, blurry");
  assert.deepEqual(meta.settings, { model: "foo", sampler: "Euler a", scheduler: "Karras", steps: 28, cfg: 6.5, seed: 123, width: 832, height: 1216, loras: "a: 1, b: 2" });
}

// ComfyUI graph plus our own chunk
const graph = {
  model: { class_type: "UNETLoader", inputs: { unet_name: "m.safetensors" } },
  positive: { class_type: "CLIPTextEncode", inputs: { text: "a cat", clip: ["clip", 0] } },
  negative: { class_type: "CLIPTextEncode", inputs: { text: "ugly", clip: ["clip", 0] } },
  latent: { class_type: "EmptyLatentImage", inputs: { width: 1024, height: 768, batch_size: 1 } },
  sampler: { class_type: "KSampler", inputs: { model: ["model", 0], positive: ["positive", 0], negative: ["negative", 0], latent_image: ["latent", 0], seed: 7, steps: 9, cfg: 1, sampler_name: "euler", scheduler: "beta", denoise: 1 } },
};
let meta = await readMeta(buffer(png(text("prompt", JSON.stringify(graph)))));
assert.equal(meta.source, "ComfyUI");
assert.equal(meta.positive, "a cat");
assert.equal(meta.negative, "ugly");
assert.deepEqual(meta.settings, { model: "m.safetensors", sampler: "euler", scheduler: "beta", steps: 9, cfg: 1, seed: 7, width: 1024, height: 768 });
meta = await readMeta(buffer(png(text("prompt", JSON.stringify(graph)), text("recomfy", JSON.stringify({ positive: "a {cat|dog}", negative: "", settings: { seed: 7 } })))));
assert.equal(meta.source, "reComfyUI");
assert.equal(meta.positive, "a {cat|dog}");
assert.equal(meta.negative, "ugly");

// Round trip through the text, and an image with no record
assert.equal((await readMeta(buffer(png(text("parameters", toText(meta)))))).positive, "a {cat|dog}");
assert.equal(await readMeta(buffer(png())), null);
assert.equal(await readMeta(new Uint8Array([1, 2, 3]).buffer), null);
console.log("info: ok");
