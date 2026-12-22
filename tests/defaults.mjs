// node tests/defaults.mjs: the default generation settings.
import assert from "node:assert/strict";
import { HIRES, hiresFor, fillNew } from "../web/js/reset/values.js";

// The upscaler is found in a subfolder too; without it Latent with its own denoise.
assert.equal(hiresFor(["x.pth", `sub\\${HIRES.hiresUpscaler}`]).hiresUpscaler, `sub\\${HIRES.hiresUpscaler}`);
assert.equal(hiresFor([HIRES.hiresUpscaler]).hiresDenoise, "0.35");
assert.deepEqual([hiresFor(["x.pth"]).hiresUpscaler, hiresFor([]).hiresDenoise], ["Latent", ""]);

// A new install gets the whole set with a random seed; somebody's own settings are not touched.
const fresh = { preview: false };
assert.ok(fillNew(fresh));
assert.deepEqual([fresh.steps, fresh.cfg, fresh.width, fresh.seed, fresh.hiresOn, fresh.preview], ["8", "1", "896", "", true, false]);
const own = { steps: "" };
assert.equal(fillNew(own), false);
assert.deepEqual(own, { steps: "" });
console.log("defaults: ok");
