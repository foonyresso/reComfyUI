// Picks a model and builds the ComfyUI workflow, so the user never sees the nodes.
import { t } from "./lang/index.js";
import { activeSet } from "./models/store.js";
import { takeLoraTags, mergeLoras } from "./prompt/loras.js";
import { addHires } from "./hires/graph.js";
import { addAdetailer } from "./adetailer/graph.js";
import { addSource, addPaste } from "./i2i/graph.js";
import { BASE, MODEL } from "./reset/values.js";

export const SIZE = 1024;

// Model files that come without a text encoder and VAE. First match wins, so the first one is the default model.
const FAMILIES = [
  { match: MODEL, clip: /qwen_3_06b/i, clipType: "stable_diffusion", vae: /qwen_image_vae/i,
    steps: Number(BASE.steps), cfg: Number(BASE.cfg), sampler: BASE.sampler, scheduler: BASE.scheduler },
  { match: /anima.*turbo/i, clip: /qwen_3_06b/i, clipType: "stable_diffusion", vae: /qwen_image_vae/i,
    steps: 8, cfg: 1.4, sampler: "euler_ancestral", scheduler: "beta" },
  { match: /anima/i, clip: /qwen_3_06b/i, clipType: "stable_diffusion", vae: /qwen_image_vae/i,
    steps: 30, cfg: 4, sampler: "er_sde", scheduler: "beta" },
  { match: /z.?image|zturbo/i, clip: /qwen_?3_4b.*safetensors/i, clipType: "lumina2", vae: /flux1ae|z-image|^ae\./i,
    steps: 9, cfg: 1, sampler: "euler", scheduler: "beta" },
];

// Regular all-in-one checkpoints.
const CHECKPOINT = { steps: 25, cfg: 6, sampler: "euler_ancestral", scheduler: "normal" };

export async function options(node, input) {
  const response = await fetch(`/object_info/${node}`);
  if (!response.ok) return [];
  const spec = (await response.json())[node]?.input?.required?.[input] ?? [];
  return Array.isArray(spec[0]) ? spec[0] : spec[1]?.options ?? [];
}

// What the user picked in the Models tab ("Auto" is an empty choice) wins over the automatic pick.
async function findModel(chosen, tagLoras = []) {
  const [unets, clips, vaes, checkpoints, loras] = await Promise.all([
    options("UNETLoader", "unet_name"), options("CLIPLoader", "clip_name"),
    options("VAELoader", "vae_name"), options("CheckpointLoaderSimple", "ckpt_name"), options("LoraLoader", "lora_name"),
  ]);
  const extra = { loras: mergeLoras(chosen.loras.filter(l => loras.includes(l.name)), tagLoras, loras), vae: vaes.includes(chosen.vae) ? chosen.vae : null };
  const pick = chosen.checkpoint;
  if (pick?.kind === "checkpoints" && checkpoints.includes(pick.name))
    return { ...CHECKPOINT, name: pick.name, checkpoint: pick.name, ...extra };
  if (pick?.kind === "diffusion_models" && unets.includes(pick.name)) {
    const family = FAMILIES.find(f => f.match.test(pick.name)) ?? { ...CHECKPOINT, clipType: "stable_diffusion", clip: /$^/, vae: /$^/ };
    const clip = clips.includes(chosen.textEncoder) ? chosen.textEncoder : clips.find(n => family.clip.test(n));
    const vae = extra.vae ?? vaes.find(n => family.vae.test(n));
    if (!clip || !vae) throw new Error(t("Для цієї моделі вибери текст-енкодер і VAE у вкладці «Моделі»."));
    return { ...family, name: pick.name, unet: pick.name, clip, vae, loras: extra.loras };
  }
  for (const family of FAMILIES) {
    const unet = unets.find(n => family.match.test(n));
    const clip = clips.find(n => family.clip.test(n));
    const vae = extra.vae ?? vaes.find(n => family.vae.test(n));
    if (unet && clip && vae) return { ...family, name: unet, unet, clip, vae, loras: extra.loras };
  }
  if (checkpoints.length) return { ...CHECKPOINT, name: checkpoints[0], checkpoint: checkpoints[0], ...extra };
  throw new Error(t("Не знайшов моделі, з якою вмію працювати. Поклади модель у папку ComfyUI."));
}

async function knowsInput(node, input) {
  const spec = (await (await fetch(`/object_info/${node}`)).json())[node]?.input ?? {};
  return input in (spec.required ?? {}) || input in (spec.optional ?? {});
}

// Our own node saves WebP/JPEG/PNG with a quality and the metadata. Until ComfyUI is restarted
// it does not know the node yet, and then the plain PNG saving is used.
// Which folder the picture goes to and whether it is saved by itself (the Saving tab).
function keeping(own) {
  if (!own.i2i) return { kind: "txt2img", keep: own.saveT2i ?? true };
  if (document.body.dataset.mode === "inpaint") return { kind: "inpaint", keep: own.saveInpaint ?? true };
  return { kind: "img2img", keep: own.saveI2i ?? true };
}

async function saveNode(own, images) {
  const prefix = "";
  if (!(await options("ReComfySave", "format")).length) return { class_type: "SaveImage", inputs: { images, filename_prefix: "reComfyUI/img" } };
  const quality = Math.min(100, Math.max(1, Math.round(Number(own.quality) || 100)));
  const inputs = { images, filename_prefix: prefix, format: own.format || "webp", quality, metadata: own.metadata ?? true };
  // The author is only sent when the running node knows it (ComfyUI has not been restarted since the update otherwise).
  if (own.author?.trim() && await knowsInput("ReComfySave", "author")) inputs.author = own.author.trim();
  if (await knowsInput("ReComfySave", "kind")) Object.assign(inputs, keeping(own));
  return { class_type: "ReComfySave", inputs };
}

// `own` holds what the user typed in the base settings. An empty field keeps the model's own value.
export async function buildWorkflow(prompt, own = {}) {
  const tagged = takeLoraTags(prompt), negative = takeLoraTags(own.negative);
  prompt = tagged.text;
  // The X/Y/Z plot (and other scripts) may swap the model or the VAE for one picture.
  const chosen = { ...activeSet() };
  if (own.axisModel) chosen.checkpoint = own.axisModel;
  if (own.axisVae) chosen.vae = own.axisVae;
  const m = await findModel(chosen, tagged.loras);
  const number = (key, fallback) => own[key] ? Number(own[key]) : fallback;
  const graph = {};
  let model, clip, vae;
  if (m.checkpoint) {
    graph.model = { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: m.checkpoint } };
    [model, clip, vae] = [["model", 0], ["model", 1], ["model", 2]];
  } else {
    graph.model = { class_type: "UNETLoader", inputs: { unet_name: m.unet, weight_dtype: "default" } };
    graph.clip = { class_type: "CLIPLoader", inputs: { clip_name: m.clip, type: m.clipType } };
    graph.vae = { class_type: "VAELoader", inputs: { vae_name: m.vae } };
    [model, clip, vae] = [["model", 0], ["clip", 0], ["vae", 0]];
  }
  if (m.checkpoint && m.vae) {
    graph.vae = { class_type: "VAELoader", inputs: { vae_name: m.vae } };
    vae = ["vae", 0];
  }
  m.loras.forEach((lora, i) => {
    graph[`lora${i}`] = { class_type: "LoraLoader", inputs: { model, clip, lora_name: lora.name, strength_model: lora.weight, strength_clip: lora.weight } };
    [model, clip] = [[`lora${i}`, 0], [`lora${i}`, 1]];
  });
  // Clip skip 2 means the second layer from the end; 1 is the normal way.
  if (Number(own.clipSkip) > 1) {
    graph.clipSkip = { class_type: "CLIPSetLastLayer", inputs: { clip, stop_at_clip_layer: -Math.round(Number(own.clipSkip)) } };
    clip = ["clipSkip", 0];
  }
  graph.positive = { class_type: "CLIPTextEncode", inputs: { clip, text: prompt } };
  graph.negative = { class_type: "CLIPTextEncode", inputs: { clip, text: negative.text } };
  // i2i (`own.i2i`, made by i2i/prepare.js) starts from the source picture, t2i from an empty latent.
  let start = { latent: ["latent", 0], denoise: 1 };
  const size = own.i2i ? { width: own.i2i.width, height: own.i2i.height } : { width: number("width", SIZE), height: number("height", SIZE) };
  if (own.i2i) start = addSource(graph, own.i2i, vae);
  else graph.latent = { class_type: m.clipType === "lumina2" ? "EmptySD3LatentImage" : "EmptyLatentImage", inputs: { ...size, batch_size: 1 } };
  graph.sampler = { class_type: "KSampler", inputs: {
    model, positive: ["positive", 0], negative: ["negative", 0], latent_image: start.latent,
    seed: own.seed === undefined || own.seed === "" ? Math.floor(Math.random() * 2 ** 48) : Number(own.seed), steps: number("steps", m.steps), cfg: number("cfg", m.cfg),
    sampler_name: own.sampler || m.sampler, scheduler: own.scheduler || m.scheduler, denoise: start.denoise } };
  graph.decode = { class_type: "VAEDecode", inputs: { samples: await addHires(graph, own, { vae, ...size }), vae } };
  const image = await addAdetailer(graph, own, ["decode", 0], { model, clip, vae, sampler: graph.sampler.inputs,
    prompt, negative: graph.negative.inputs.text });
  // Inpaint: only the region was redrawn; it goes back into the whole picture before saving.
  const saved = own.i2i?.paste ? addPaste(graph, own.i2i, image) : image;
  // `noSave`: the picture is only shown (ComfyUI keeps it in its temporary folder), such as a cell of a plot.
  graph.save = own.noSave ? { class_type: "PreviewImage", inputs: { images: saved } } : await saveNode(own, saved);
  return graph;
}
