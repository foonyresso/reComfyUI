// Reads how an image was made (PNG, JPEG and WebP). Pure functions, no page needed (tests/info.mjs runs them in Node).
// Understands: our own "recomfy" chunk, ComfyUI's "prompt" graph, and the "parameters" text of A1111 and Forge.

import { exifText } from "./exif.js";

const decoder = text => new TextDecoder(text);
const latin = bytes => decoder("latin1").decode(bytes);

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// The text chunks of a PNG, as { keyword: text }.
export async function pngText(buffer) {
  const bytes = new Uint8Array(buffer);
  const out = {};
  if (bytes.length < 8 || latin(bytes.subarray(1, 4)) !== "PNG") return out;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = view.getUint32(at);
    const type = latin(bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + size);
    at += 12 + size;
    if (type === "IEND") break;
    if (!["tEXt", "iTXt", "zTXt"].includes(type)) continue;
    const zero = data.indexOf(0);
    if (zero < 1) continue;
    const key = latin(data.subarray(0, zero));
    try {
      if (type === "tEXt") out[key] = latin(data.subarray(zero + 1));
      else if (type === "zTXt") out[key] = decoder("utf-8").decode(await inflate(data.subarray(zero + 2)));
      else {
        // iTXt: flag, method, language\0, translated keyword\0, text
        const packed = data[zero + 1] === 1;
        let at2 = zero + 3;
        at2 = data.indexOf(0, at2) + 1;
        at2 = data.indexOf(0, at2) + 1;
        const body = data.subarray(at2);
        out[key] = decoder("utf-8").decode(packed ? await inflate(body) : body);
      }
    } catch { /* a broken chunk is skipped */ }
  }
  return out;
}

// A file name without its folder and extension, as A1111 writes model and LoRA names.
export const stem = name => String(name).split(/[\\/]/).pop().replace(/\.(safetensors|ckpt|pt|pth|bin|gguf)$/i, "");

const json = text => { try { return JSON.parse(text); } catch { return null; } };

// ComfyUI's "prompt" chunk: follow the sampler back to its two text nodes.
function fromGraph(graph) {
  const nodes = Object.values(graph ?? {}).filter(n => n && typeof n === "object" && n.class_type);
  const sampler = nodes.find(n => "sampler_name" in n.inputs);
  if (!sampler) return null;
  const node = link => Array.isArray(link) ? graph[link[0]] : null;
  // Conditioning nodes pass the text on, so go through them until a node with a text turns up.
  const text = (link, depth = 0) => {
    const found = node(link);
    if (!found || depth > 8) return "";
    if (typeof found.inputs.text === "string") return found.inputs.text;
    for (const key of ["conditioning", "conditioning_1", "conditioning_to"])
      if (found.inputs[key]) { const result = text(found.inputs[key], depth + 1); if (result) return result; }
    return "";
  };
  const i = sampler.inputs;
  const latent = node(i.latent_image);
  const settings = {
    sampler: i.sampler_name, scheduler: i.scheduler, steps: i.steps, cfg: i.cfg,
    seed: i.seed ?? i.noise_seed, width: latent?.inputs.width, height: latent?.inputs.height,
  };
  const model = nodes.find(n => n.inputs.ckpt_name || n.inputs.unet_name);
  if (model) settings.model = model.inputs.ckpt_name ?? model.inputs.unet_name;
  if (typeof i.denoise === "number" && i.denoise !== 1) settings.denoise = i.denoise;
  const vae = nodes.find(n => typeof n.inputs.vae_name === "string");
  if (vae) settings.vae = vae.inputs.vae_name;
  const skip = nodes.find(n => "stop_at_clip_layer" in n.inputs);
  if (skip) settings.clipSkip = -skip.inputs.stop_at_clip_layer;
  const loras = nodes.filter(n => typeof n.inputs.lora_name === "string").map(n => ({ name: stem(n.inputs.lora_name) }));
  return { positive: text(i.positive), negative: text(i.negative), settings, loras };
}

// "Steps: 20, Sampler: Euler a, Model: x, Lora hashes: "a: 1, b: 2"" -> pairs, honouring quotes.
function pairs(line) {
  const out = {};
  const pattern = /\s*([\w][\w \/-]*?):\s*("(?:[^"\\]|\\.)*"|[^,]*)(?:,|$)/g;
  for (let m; (m = pattern.exec(line));) out[m[1].trim()] = m[2].trim().replace(/^"(.*)"$/s, "$1");
  return out;
}

// The "parameters" text: prompt, "Negative prompt: ...", then a line of "Key: value, ..." pairs.
function fromParameters(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  let last = lines.length - 1;
  while (last > 0 && !/^Steps: /.test(lines[last])) last--;
  const hasSettings = /^Steps: /.test(lines[last] ?? "");
  const body = (hasSettings ? lines.slice(0, last) : lines).join("\n");
  const cut = body.search(/(^|\n)Negative prompt: /);
  const positive = (cut < 0 ? body : body.slice(0, cut)).trim();
  const negative = cut < 0 ? "" : body.slice(cut).replace(/^\s*Negative prompt: /, "").trim();
  const found = hasSettings ? pairs(lines[last]) : {};
  const [width, height] = (found.Size ?? "").split("x").map(Number);
  const settings = {
    model: found.Model, sampler: found.Sampler, scheduler: found["Schedule type"], steps: found.Steps && Number(found.Steps),
    cfg: found["CFG scale"] && Number(found["CFG scale"]), seed: found.Seed && Number(found.Seed),
    width: width || undefined, height: height || undefined,
    created: found.Created, author: found.Author, modelHash: found["Model hash"], vae: found.VAE, vaeHash: found["VAE hash"], denoise: found["Denoising strength"],
    clipSkip: found["Clip skip"], version: found.Version,
  };
  // Everything else in the line is kept and shown as it is.
  // "Lora hashes" is "name: hash, name: hash": each LoRA on its own, with the hash kept only for finding it online.
  const loras = (found["Lora hashes"] ?? "").split(/,\s*/).filter(Boolean).map(pair => {
    const at = pair.lastIndexOf(": ");
    return at < 0 ? { name: pair } : { name: pair.slice(0, at), hash: pair.slice(at + 2) };
  });
  const known = new Set(["Created", "Author", "Steps", "Sampler", "Schedule type", "CFG scale", "Seed", "Size", "Model", "Lora hashes", "Model hash",
    "VAE", "VAE hash", "Denoising strength", "Clip skip", "Version"]);
  const extra = Object.fromEntries(Object.entries(found).filter(([key]) => !known.has(key)));
  return { positive, negative, settings, extra, loras };
}

const clean = settings => Object.fromEntries(Object.entries(settings)
  .filter(([, v]) => v !== undefined && v !== null && v !== "" && !Number.isNaN(v)));

// The text of an image file -> { positive, negative, settings, source }, or null when it has no record.
export async function readMeta(buffer) {
  const chunks = await pngText(buffer);
  return fromChunks(Object.keys(chunks).length ? chunks : exifText(buffer));
}

export function fromChunks(chunks) {
  const own = json(chunks.recomfy ?? "");
  const graph = json(chunks.prompt ?? "");
  const found = (graph && fromGraph(graph)) || (chunks.parameters && fromParameters(chunks.parameters)) || null;
  if (!found && !own) return null;
  // Our PNG has both: the graph for the main settings, the A1111 text for the rest (Hires fix, ADetailer).
  if (graph && found && chunks.parameters) found.extra = { ...fromParameters(chunks.parameters).extra, ...found.extra };
  const meta = { positive: "", negative: "", ...found, settings: { ...found?.settings } };
  // Our own chunk keeps the prompt as typed, with {a|b} and __wildcards__, not as it was expanded.
  if (own) {
    meta.positive = own.positive || meta.positive;
    meta.negative = own.negative || meta.negative; // empty there means "automatic": the real one is kept
    Object.assign(meta.settings, own.settings);
  }
  meta.settings = clean(meta.settings);
  meta.extra = clean(meta.extra ?? {});
  const time = chunks.recomfy_time;
  if (time !== undefined && !Number.isNaN(Number(time))) meta.settings.time = `${Number(time)} s`;
  meta.source = own ? "reComfyUI" : graph ? "ComfyUI" : "A1111";
  return meta;
}

// The A1111 text, which also pastes back into other tools.
const LABELS = { steps: "Steps", sampler: "Sampler", scheduler: "Schedule type", cfg: "CFG scale", seed: "Seed", model: "Model" };
export function toText(meta) {
  const s = meta.settings;
  const parts = Object.entries(LABELS).filter(([k]) => s[k] !== undefined).map(([k, label]) => `${label}: ${s[k]}`);
  if (s.width && s.height) parts.push(`Size: ${s.width}x${s.height}`);
  return [meta.positive, meta.negative && `Negative prompt: ${meta.negative}`, parts.join(", ")].filter(Boolean).join("\n");
}
