// The arrow on a model, a VAE or a LoRA of an image's record: takes the file into the active set of the Models tab,
// and when this computer does not have it, opens the page where it can be got (Civitai, else Hugging Face).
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

// Civitai knows the file by its hash. If Civitai answers that it does not, Hugging Face is searched by name;
// with no hash, or no answer, Civitai is searched by name.
async function addressOf(item) {
  const name = encodeURIComponent(stem(item.name));
  if (item.hash) {
    try {
      const response = await fetch(`api/civitai/byhash?hash=${encodeURIComponent(item.hash)}`);
      if (response.ok) {
        const answer = await response.json();
        if (answer.found && answer.versionId) return `https://civitai.com/model-versions/${answer.versionId}`;
        if (!answer.error) return `https://huggingface.co/models?search=${name}`;
      }
    } catch { /* offline: the name search below */ }
  }
  return `https://civitai.com/search/models?query=${name}`;
}

export async function openOnline(item) {
  window.open(await addressOf(item), "_blank", "noopener,noreferrer");
}
