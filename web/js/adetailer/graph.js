// ADetailer as ComfyUI nodes: one ReComfyDetailer node per pass, each taking the image of the one before.
import { options } from "../workflow.js";
import { state, findDetector } from "./state.js";

const positive = n => n > 0 ? n : null;
// A1111 writes model names without the folder and the extension: "x" matches "sdxl/x.safetensors".
const stem = name => name.split(/[\\/]/).pop().replace(/\.[^.]+$/, "").toLowerCase();
export const match = (list, name) => name ? list.find(n => n === name) ?? list.find(n => stem(n) === stem(name)) ?? null : null;

// `ctx`: the links of the main model, clip and vae, the texts, and the first sampler's inputs.
// Returns the link of the final image.
export async function addAdetailer(graph, own, image, ctx) {
  if (!state.on) return image;
  const [detectors, checkpoints, vaes, samplers, schedulers] = await Promise.all([
    options("ReComfyDetailer", "detector"), options("CheckpointLoaderSimple", "ckpt_name"), options("VAELoader", "vae_name"),
    options("KSampler", "sampler_name"), options("KSampler", "scheduler")]);
  const first = ctx.sampler;
  const expand = own.adetailerExpand ?? (text => text);
  state.passes.forEach((p, i) => {
    const detector = findDetector(p.model, detectors);
    if (!detector) return;
    let { model, clip, vae } = ctx;
    let separate = false;
    const checkpoint = p.useCheckpoint && match(checkpoints, p.checkpoint);
    if (checkpoint) {
      graph[`adetailerModel${i}`] = { class_type: "CheckpointLoaderSimple", inputs: { ckpt_name: checkpoint } };
      [model, clip, vae] = [[`adetailerModel${i}`, 0], [`adetailerModel${i}`, 1], [`adetailerModel${i}`, 2]];
      separate = true;
    }
    const vaeName = p.useVae && match(vaes, p.vae);
    if (vaeName) {
      graph[`adetailerVae${i}`] = { class_type: "VAELoader", inputs: { vae_name: vaeName } };
      vae = [`adetailerVae${i}`, 0];
    }
    // An empty prompt keeps the main one; [PROMPT] puts the main one inside.
    const text = (own, main) => own.trim() ? expand(own).replace(/\[PROMPT\]/g, main) : main;
    const encode = (key, own, main, link) => {
      if (!own.trim() && !separate) return link;
      graph[key] = { class_type: "CLIPTextEncode", inputs: { clip, text: text(own, main) } };
      return [key, 0];
    };
    const usable = (value, list) => p.useSampler && list.includes(value);
    graph[`adetailer${i}`] = { class_type: "ReComfyDetailer", inputs: {
      image, model, vae,
      positive: encode(`adetailerPositive${i}`, p.prompt, ctx.prompt, ["positive", 0]),
      negative: encode(`adetailerNegative${i}`, p.negative, ctx.negative, ["negative", 0]),
      detector, confidence: p.confidence, top_k: Math.round(p.topK), min_ratio: p.minRatio, max_ratio: p.maxRatio,
      x_offset: Math.round(p.xOffset), y_offset: Math.round(p.yOffset), dilate_erode: Math.round(p.dilate), merge: p.merge,
      mask_blur: Math.round(p.blur), denoise: p.denoise, only_masked: p.onlyMasked, padding: Math.round(p.padding),
      width: p.useSize ? Math.round(positive(p.width) ?? 0) : 0, height: p.useSize ? Math.round(positive(p.height) ?? 0) : 0,
      seed: first.seed, steps: p.useSteps && positive(p.steps) ? Math.round(p.steps) : first.steps,
      cfg: p.useCfg && p.cfg >= 0 ? p.cfg : first.cfg,
      sampler_name: usable(p.sampler, samplers) ? p.sampler : first.sampler_name,
      scheduler: usable(p.scheduler, schedulers) ? p.scheduler : first.scheduler,
    } };
    image = [`adetailer${i}`, 0];
  });
  return image;
}
