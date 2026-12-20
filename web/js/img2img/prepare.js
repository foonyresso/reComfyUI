// Before an i2i workflow is built: takes the source, puts it into ComfyUI and works out the sizes.
// The result goes into the settings of that one run as `own.i2i`.
import { settings } from "../options.js";
import { getSource, sendSource } from "./source.js";
import { plan, clamp } from "./plan.js";

export async function prepareI2i(own = settings()) {
  const source = await getSource();
  const sent = await sendSource(source);
  const run = plan(source, {
    by: own.i2iResize === "by", scale: own.i2iScale || 1,
    width: Number(own.width), height: Number(own.height),
    fill: own.i2iFill === "fill", feather: own.i2iFeather ?? 40,
  });
  return { ...run, file: sent.file, mask: sent.mask, sourceWidth: source.width, sourceHeight: source.height,
    denoise: clamp(Number(own.i2iDenoise) || 0.6, 0.01, 1) };
}
