// The lists that the choice axes pick from: what ComfyUI offers right now.
import { options } from "../workflow.js";
import { LATENT } from "../hires/graph.js";

const loaders = {
  sampler: async () => ({ names: await options("KSampler", "sampler_name") }),
  scheduler: async () => ({ names: await options("KSampler", "scheduler") }),
  vae: async () => ({ names: await options("VAELoader", "vae_name") }),
  upscaler: async () => ({ names: [LATENT, ...await options("UpscaleModelLoader", "model_name")] }),
  // Checkpoints and diffusion models; the kind tells the workflow which loader to use.
  model: async () => {
    const [checkpoints, unets] = await Promise.all([options("CheckpointLoaderSimple", "ckpt_name"), options("UNETLoader", "unet_name")]);
    const kinds = new Map([...unets.map(n => [n, "diffusion_models"]), ...checkpoints.map(n => [n, "checkpoints"])]);
    return { names: [...checkpoints, ...unets], kinds };
  },
};

const cache = new Map();
// { names: [..], kinds: Map }. A failed answer is not kept.
export function loadChoices(list) {
  if (!cache.has(list)) {
    const ask = loaders[list]().catch(() => ({ names: [] }));
    cache.set(list, ask);
    ask.then(found => { if (!found.names.length) cache.delete(list); });
  }
  return cache.get(list).then(found => ({ kinds: new Map(), ...found }));
}
