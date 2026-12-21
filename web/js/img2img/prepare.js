// Before an i2i workflow is built: takes the source, puts it into ComfyUI and works out the sizes.
// The result goes into the settings of that one run as `own.i2i`.
import { settings } from "../options.js";
import { getSource, sendSource } from "./source.js";
import { INPAINT_SIZE, INPAINT_DENOISE } from "../inpaint/panel.js";
import { plan, clamp } from "./plan.js";

export async function prepareI2i(own = settings()) {
  const source = await getSource();
  const sent = await sendSource(source);
  const inpaint = document.body.dataset.mode === "inpaint";
  // Inpaint: the long side of the picture becomes the size in pixels, the shape is kept.
  const k = (Number(own.inpaintSize) || INPAINT_SIZE) / Math.max(source.width, source.height);
  const run = inpaint ? plan(source, { by: false, width: source.width * k, height: source.height * k }) : plan(source, {
    by: own.i2iResize === "by", scale: own.i2iScale || 1,
    width: Number(own.width), height: Number(own.height),
    fill: own.i2iFill === "fill", feather: own.i2iFeather ?? 40,
  });
  return { ...run, file: sent.file, mask: sent.mask, sourceWidth: source.width, sourceHeight: source.height,
    denoise: inpaint ? clamp(Number(own.inpaintDenoise) || INPAINT_DENOISE, 0.01, 1) : clamp(Number(own.i2iDenoise) || 0.6, 0.01, 1) };
}
