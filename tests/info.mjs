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
  assert.deepEqual(meta.settings, { model: "foo", sampler: "Euler a", scheduler: "Karras", steps: 28, cfg: 6.5, seed: 123, width: 832, height: 1216 });
  assert.deepEqual(meta.loras, [{ name: "a", hash: "1" }, { name: "b", hash: "2" }]);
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

// JPEG with an EXIF UserComment (UTF-16, as A1111 writes it) and WebP with ComfyUI's tags
const tiffOf = entries => { // little endian, one table, values after it
  const head = 8, table = 2 + entries.length * 12 + 4;
  let tail = head + table; const parts = [];
  const rows = entries.map(([tag, type, data]) => {
    const row = Buffer.alloc(12); row.writeUInt16LE(tag, 0); row.writeUInt16LE(type, 2); row.writeUInt32LE(data.length, 4);
    row.writeUInt32LE(tail, 8); parts.push(data); tail += data.length; return row;
  });
  const top = Buffer.alloc(head + 2); top.write("II"); top.writeUInt16LE(42, 2); top.writeUInt32LE(8, 4); top.writeUInt16LE(entries.length, 8);
  return Buffer.concat([top, ...rows, Buffer.alloc(4), ...parts]);
};
const comment = Buffer.concat([Buffer.from("UNICODE\0"), Buffer.from(a1111, "utf16le")]);
const exifJpeg = tiffOf([[0x010e, 2, Buffer.from("recomfy_time:12.5\0")], [0x9286, 1, comment]]);
const app1 = Buffer.concat([Buffer.from("Exif\0\0"), exifJpeg]);
const len = Buffer.alloc(2); len.writeUInt16BE(app1.length + 2);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1]), len, app1, Buffer.from([0xff, 0xd9])]);
meta = await readMeta(buffer(jpg));
assert.equal(meta.positive, "1girl, (red:1.2)\nsecond line");
assert.equal(meta.settings.steps, 28);
assert.equal(meta.settings.time, "12.5 s");
const tags = tiffOf([[0x010f, 2, Buffer.from("prompt:" + JSON.stringify(graph) + "\0")]]);
const riff = Buffer.alloc(12); riff.write("RIFF"); riff.write("WEBP", 8);
const exifChunk = Buffer.concat([Buffer.from("EXIF"), Buffer.from(new Uint32Array([tags.length]).buffer), tags, tags.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
meta = await readMeta(buffer(Buffer.concat([riff, exifChunk])));
assert.equal(meta.source, "ComfyUI");
assert.equal(meta.positive, "a cat");
assert.equal(await readMeta(buffer(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))), null);
{
  const text2 = "x\nSteps: 8, Sampler: euler, Model hash: abc123, VAE: ae, Denoising strength: 0.5, Clip skip: 2, Foo: bar, Lora hashes: \"l: 1f\"";
  const m = await readMeta(buffer(png(text("parameters", text2), text("recomfy_time", "12.5"))));
  assert.equal(m.settings.modelHash, "abc123");
  assert.equal(m.settings.vae, "ae");
  assert.equal(m.settings.clipSkip, "2");
  assert.equal(m.settings.time, "12.5 s");
  assert.deepEqual(m.extra, { Foo: "bar" });
}
{
  const { buildGroups } = await import("../web/js/info/groups.js");
  const g = buildGroups({ positive: "p", negative: "", settings: { steps: 8, width: 64, height: 32, modelHash: "x" },
    extra: { "Hires steps": "5", "ADetailer model": "face", Foo: "1" } });
  assert.deepEqual(g.map(x => x.id), ["prompt", "main", "hires", "adetailer", "other"]);
  assert.deepEqual(g[1].send, { settings: { steps: 8, width: 64, height: 32 } });
  const { interfaceOf } = await import("../web/js/info/groups.js");
  assert.equal(interfaceOf("neo-2.32"), "Forge Neo 2.32");
  assert.equal(interfaceOf("reComfyUI 1.2.3"), "reComfyUI 1.2.3");
  assert.equal(interfaceOf("", "ComfyUI"), "ComfyUI");
  // Models: each LoRA on its own row, no hashes; "made" group is shown only, without anything to send
  const m2 = buildGroups({ positive: "", negative: "", settings: { model: "m", modelHash: "abc", created: "2026-01-02 03:04:05", time: "9 s", author: "me", version: "neo-2.32" },
    loras: [{ name: "L1", hash: "h1" }, { name: "L2", hash: "h2" }] });
  const models = m2.find(x => x.id === "models");
  assert.deepEqual(models.items.map(i => i.value), ["m", "L1", "L2"]);
  assert.equal(models.send.pull.length, 3);
  const made = m2.find(x => x.id === "made");
  assert.equal(made.send, undefined);
  assert.deepEqual(made.items.map(i => i.value), ["Forge Neo 2.32", "2026-01-02 03:04:05", "9 s", "me"]);
}
console.log("info: ok");
