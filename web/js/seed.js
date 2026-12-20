// Seed buttons: an empty field means a new random seed on every Create; the second button
// takes the seed of the picture on screen.
import { readMeta } from "./info/parse.js";

const field = document.querySelector('[data-key="seed"]');
const image = document.getElementById("image");
const fromImage = document.getElementById("seed-image");

const set = value => {
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true })); // options.js remembers it
};

document.getElementById("seed-random").addEventListener("click", () => set(""));

fromImage.addEventListener("click", async () => {
  if (image.hidden || !image.currentSrc) return;
  try {
    const response = await fetch(image.currentSrc, { cache: "no-store" });
    const seed = (await readMeta(await response.arrayBuffer()))?.settings?.seed;
    if (seed !== undefined) set(seed);
  } catch { /* no record in the file: nothing to take */ }
});
