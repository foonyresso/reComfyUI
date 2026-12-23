// Random choice that remembers: what came up lately in a category waits until most of the others had their turn.
const KEEP = 60; // remembered values per category

// "a; b; c" -> ["a", "b", "c"]. The banks are written this way to stay readable.
export const list = text => text.split(";").map(part => part.trim()).filter(Boolean);

// A short name for a value, so that the memory stays small.
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
const keyOf = option => hash(typeof option === "string" ? option : option.id);

// `memory` maps a category to the keys used lately, the newest last. It is changed in place.
export function picker(memory, rnd) {
  const chance = p => rnd() < p;
  const any = options => options[Math.floor(rnd() * options.length)];
  // The options used lately (60% of those that fit now) are left out.
  function pick(category, options) {
    if (typeof options === "string") options = list(options);
    if (!options.length) return undefined;
    const used = memory[category] ??= [];
    const keys = options.map(keyOf);
    const recent = [...used].reverse().filter(key => keys.includes(key)).slice(0, Math.floor(options.length * .6));
    const chosen = any(options.filter((_, i) => !recent.includes(keys[i])));
    const key = keyOf(chosen);
    memory[category] = [...used.filter(old => old !== key), key].slice(-KEEP);
    return chosen;
  }
  // "<shine> <eyeColour> eyes": every <name> is picked from its own list, each with its own memory.
  function tell(grammar, name) {
    return pick(`:${name}`, grammar[name]).replace(/<(\w+)>/g, (_, part) => tell(grammar, part));
  }
  return { chance, any, pick, tell };
}
