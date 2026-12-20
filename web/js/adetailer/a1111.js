// The ADetailer keys of A1111's text ("ADetailer model", "ADetailer model 2nd", …) as passes of the panel. Pure.
import { PASS } from "./state.js";

const ORDINAL = /^ADetailer (.+?)(?: (\d+)(?:st|nd|rd|th))?$/;
const MERGE = { "None": "none", "Merge": "merge", "Merge and Invert": "merge_invert" };
const yes = value => String(value).toLowerCase() === "true";
const KEYS = {
  "model": ["model", String], "prompt": ["prompt", String], "negative prompt": ["negative", String],
  "confidence": ["confidence", Number], "mask only top k largest": ["topK", Number],
  "mask min ratio": ["minRatio", Number], "mask max ratio": ["maxRatio", Number],
  "x offset": ["xOffset", Number], "y offset": ["yOffset", Number], "dilate erode": ["dilate", Number],
  "mask merge invert": ["merge", v => MERGE[v] ?? "none"], "mask blur": ["blur", Number],
  "denoising strength": ["denoise", Number], "inpaint only masked": ["onlyMasked", yes], "inpaint padding": ["padding", Number],
  "use inpaint width height": ["useSize", yes], "inpaint width": ["width", Number], "inpaint height": ["height", Number],
  "use separate steps": ["useSteps", yes], "steps": ["steps", Number],
  "use separate CFG scale": ["useCfg", yes], "CFG scale": ["cfg", Number],
  "use separate sampler": ["useSampler", yes], "sampler": ["sampler", String], "scheduler": ["scheduler", String],
  "use separate checkpoint": ["useCheckpoint", yes], "checkpoint": ["checkpoint", String],
  "use separate VAE": ["useVae", yes], "VAE": ["vae", String],
};

export function passesFrom(extra) {
  const passes = [];
  for (const [key, value] of Object.entries(extra ?? {})) {
    const m = ORDINAL.exec(key);
    const known = m && KEYS[m[1]];
    if (!known) continue;
    const index = m[2] ? Number(m[2]) - 1 : 0;
    passes[index] ??= { ...PASS };
    passes[index][known[0]] = known[1](value);
  }
  return passes.filter(p => p?.model && p.model !== "None");
}
