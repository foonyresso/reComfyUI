// "Surprise me": invents one character and writes the prompt. No language model: chance, word lists, rules that keep the
// parts together and a memory of what came up lately. Pure: tests/surprise.mjs runs it with plain Node.
//
// The structure is the user's: one line for each group (look, clothes, accessories, pose, camera, place, light), written in
// sentences by sentences.js. The camera, the hairstyle and what the body is busy with are always told; short prompts
// leave other groups out.
// What keeps the results apart (see docs/decisions.md): a length from a dozen words to two hundred, a focus that decides
// what is told and what is left out, a motif of the character's own, phrases put together from small pieces, and several
// variants at each press, of which the one least like the last results is taken.
import { star } from "./star.js";
import { anybody } from "./anybody.js";
import { makeKit, outline } from "./write.js";

export const GLAMOUR = .72; // the share of striking game-like characters; the rest is anybody at all
const VARIANTS = 6;
const COMPARED = 20; // results the new one is compared with

// Words that every prompt has say nothing about likeness.
const COMMON = new Set("with from the and over one under 1girl 1boy 1other woman man figure build body eyes hair viewer light".split(" "));
const stems = text => [...new Set((text.toLowerCase().match(/[a-z1-9]{3,}/g) ?? []).filter(word => !COMMON.has(word)).map(word => word.replace(/s$/, "").slice(0, 7)))];

export function surprise(memory = {}, rnd = Math.random) {
  const glamour = rnd() < GLAMOUR;
  const chosen = outline(memory, rnd);
  const past = (memory._words ?? []).map(text => new Set(text.split(" ")));
  let best;
  for (let i = 0; i < VARIANTS; i++) {
    const own = structuredClone(memory);
    const kit = makeKit(own, rnd, chosen);
    const { parts, plan } = (glamour ? star : anybody)(kit, chosen);
    const text = kit.compose(parts, plan);
    const mine = stems(text);
    // A word from the latest results weighs more than the same word long ago.
    const likeness = mine.reduce((sum, word) => sum + past.reduce((all, words, age) => all + (words.has(word) ? (age + 1) / past.length : 0), 0), 0) / mine.length;
    if (!best || likeness < best.likeness) best = { likeness, text, mine, own, plan: { ...chosen, ...plan, palette: kit.palette.id, motif: kit.motif.id } };
  }
  Object.assign(memory, best.own, { _words: [...(memory._words ?? []), best.mine.join(" ")].slice(-COMPARED) });
  return { text: best.text, plan: best.plan };
}
