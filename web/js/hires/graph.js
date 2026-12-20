// Hires fix as ComfyUI nodes: enlarge the first pass, then sample it again with a lower denoise.
// Returns the link that the final VAEDecode should read.
import { options } from "../workflow.js";

export const LATENT = "Latent";
// Multiples of 32: the final size is the same for every upscaler.
const round64 = n => Math.max(64, Math.round(n / 64) * 64);

// The size of the picture that will be finished: the first pass, or the enlarged one when Hires fix is on.
export function finalSize(own, width, height) {
  if (!own.hiresOn || own.i2i) return { width, height };
  const scale = Math.min(4, Math.max(1, Number(own.hiresScale) || 2));
  return { width: round64(width * scale), height: round64(height * scale) };
}

export async function addHires(graph, own, { vae, width, height }) {
  const first = graph.sampler.inputs;
  if (!own.hiresOn || own.i2i) return ["sampler", 0];
  const size = finalSize(own, width, height);
  const models = await options("UpscaleModelLoader", "model_name");
  let latent;
  if (models.includes(own.hiresUpscaler)) {
    graph.hiresModel = { class_type: "UpscaleModelLoader", inputs: { model_name: own.hiresUpscaler } };
    graph.hiresDecode = { class_type: "VAEDecode", inputs: { samples: ["sampler", 0], vae } };
    graph.hiresImage = { class_type: "ImageUpscaleWithModel", inputs: { upscale_model: ["hiresModel", 0], image: ["hiresDecode", 0] } };
    graph.hiresSize = { class_type: "ImageScale", inputs: { image: ["hiresImage", 0], upscale_method: "lanczos", ...size, crop: "disabled" } };
    graph.hiresLatent = { class_type: "VAEEncode", inputs: { pixels: ["hiresSize", 0], vae } };
    latent = ["hiresLatent", 0];
  } else {
    graph.hiresLatent = { class_type: "LatentUpscale", inputs: { samples: ["sampler", 0], upscale_method: "bislerp", ...size, crop: "disabled" } };
    latent = ["hiresLatent", 0];
  }
  const number = (value, fallback) => Number(value) > 0 ? Number(value) : fallback;
  graph.hiresSampler = { class_type: "KSampler", inputs: {
    ...first, latent_image: latent, steps: Math.round(number(own.hiresSteps, first.steps)), cfg: number(own.hiresCfg, first.cfg),
    denoise: Math.min(1, number(own.hiresDenoise, 0.5)) } };
  return ["hiresSampler", 0];
}
