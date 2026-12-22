// The default generation settings: a new install starts with them and the Reset buttons bring them back.
// Taken from a picture the user made (see docs/decisions.md). An empty value means automatic. Pure.
export const BASE = { sampler: "euler", scheduler: "simple", steps: "8", cfg: "1", seed: "" };
// The model of that picture: these steps and CFG suit it, not every model.
export const MODEL = /(^|[\\/])BONYE_LUST_sem-real_0\.1\.6\.7\.safetensors$/i;
export const SIZE = { width: "896", height: "1536" };
export const RATIO = "16:9"; // the ratio button that belongs to SIZE
export const I2I = { i2iResize: "", i2iScale: "1", i2iFill: "", i2iFeather: "", i2iDenoise: "0.6" };
export const INPAINT = { inpaintAuto: "", inpaintWidth: "", inpaintHeight: "", inpaintFeather: "", inpaintDenoise: "0.3" };
export const HIRES = { hiresOn: true, hiresUpscaler: "2x-AnimeSharpV4_RCAN.safetensors", hiresScale: "1.5", hiresSteps: "8",
  hiresDenoise: "0.35", hiresCfg: "" };

// HIRES for the upscalers this computer has. Without the model Latent is used, which needs its usual, higher denoise:
// at 0.35 it leaves the picture blurred.
export function hiresFor(names) {
  const file = names.find(name => name.split(/[\\/]/).pop() === HIRES.hiresUpscaler);
  return file ? { ...HIRES, hiresUpscaler: file } : { ...HIRES, hiresUpscaler: "Latent", hiresDenoise: "" };
}

// Fills the settings of a new install. Somebody who already has settings of their own keeps them, empty ones too:
// half of this set mixed with other values would spoil their pictures.
export function fillNew(saved) {
  const all = { ...BASE, ...SIZE, ...HIRES };
  if (Object.keys(all).some(key => key in saved)) return false;
  Object.assign(saved, all);
  return true;
}
