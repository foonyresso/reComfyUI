// The inpaint block of the base settings: the size in pixels the picture is worked at (the long side, 1024 by
// default) and the denoise (0.3 by default). The other settings are the same as in t2i. Remembered by options.js.
import { settings } from "../options.js";

const block = document.getElementById("inpaint");
const denoise = block.querySelector('[data-key="inpaintDenoise"]');
const out = block.querySelector("output");

export const INPAINT_SIZE = 1024;
export const INPAINT_DENOISE = 0.3;

const sync = () => { out.textContent = (Number(denoise.value) || INPAINT_DENOISE).toFixed(2); };
denoise.addEventListener("input", sync);

// After options.js has restored the fields. A slider with nothing saved shows its default.
setTimeout(() => {
  if (!settings().inpaintDenoise) denoise.value = INPAINT_DENOISE;
  sync();
});
