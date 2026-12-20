// The arrow on a model, a VAE or a LoRA of an image's record: takes the file into the active set of the Models tab,
// and what this computer does not have is returned, for missing.js to tell the user about.
import { loadLists, inSet, toggleInSet } from "../models/store.js";
import { stem } from "./parse.js";

const KINDS = { model: ["checkpoints", "diffusion_models"], vae: ["vae"], loras: ["loras"] };

// `items` are { kind: "model" | "vae" | "loras", name, hash? }. Returns { added: [names], missing: [items] }.
export async function pull(items) {
  const lists = await loadLists();
  const added = [], missing = [];
  for (const item of items) {
    let hit = null;
    for (const kind of KINDS[item.kind]) {
      const file = (lists[kind] ?? []).find(f => stem(f).toLowerCase() === stem(item.name).toLowerCase());
      if (file) { hit = { kind, file }; break; }
    }
    if (!hit) { missing.push(item); continue; }
    if (!inSet(hit.kind, hit.file)) toggleInSet(hit.kind, hit.file);
    added.push(item.name);
  }
  return { added, missing };
}
