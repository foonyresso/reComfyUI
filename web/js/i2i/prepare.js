// Before an i2i workflow is built: takes the source, puts it into ComfyUI and works out the sizes.
// The result goes into the settings of that one run as `own.i2i`.
import { settings } from "../options.js";
import { getSource, sendSource } from "./source.js";
import { INPAINT_DENOISE } from "../inpaint/panel.js";
import { plan, clamp } from "./plan.js";

export async function prepareI2i(own = settings()) {
  const inpaint = document.body.dataset.mode === "inpaint";
  // Inpaint: the editor crops a region around the painted area and says what size to work at (inpaint/region.js).
  const source = await getSource(inpaint ? { auto: own.inpaintAuto === "auto", width: own.inpaintWidth, height: own.inpaintHeight, feather: own.inpaintFeather === undefined || own.inpaintFeather === "" ? 32 : Number(own.inpaintFeather) } : null);
  const sent = await sendSource(source);
  const run = inpaint ? { width: source.gen.width, height: source.gen.height, fill: false,
    paste: { file: sent.full, crop: source.crop } } : plan(source, {
    by: own.i2iResize === "by", scale: own.i2iScale || 1,
    width: Number(own.width), height: Number(own.height),
    fill: own.i2iFill === "fill", feather: own.i2iFeather ?? 40,
  });
  return { ...run, file: sent.file, mask: sent.mask, sourceWidth: source.width, sourceHeight: source.height,
    denoise: inpaint ? clamp(Number(own.inpaintDenoise) || INPAINT_DENOISE, 0.01, 1) : clamp(Number(own.i2iDenoise) || 0.6, 0.01, 1) };
}
