// The Models tab's data: the model files ComfyUI lists, what Civitai says about each, and the active set
// (checkpoint, VAE, text encoder, LoRAs) that the generator uses. The set is kept in localStorage.
export const KINDS = [
  ["checkpoints", "Чекпоінти"], ["diffusion_models", "Diffusion-моделі"], ["loras", "LoRA"], ["vae", "VAE"],
  ["text_encoders", "Текст-енкодери"], ["embeddings", "Embeddings"], ["controlnet", "ControlNet"], ["upscale_models", "Апскейлери"],
];

let lists = null;
const infos = new Map();

export async function loadLists() {
  if (!lists) lists = await fetch("api/models").then(r => r.json()).catch(() => ({}));
  return lists;
}

// {found: false}, {error: "key" | "network"} or the details. Asks one file at a time, so that hashing does not pile up.
let queue = Promise.resolve();
export function info(kind, name) {
  const id = `${kind}/${name}`;
  if (!infos.has(id)) {
    const ask = queue.then(() => fetch(`api/civitai/info?kind=${encodeURIComponent(kind)}&name=${encodeURIComponent(name)}`))
      .then(r => r.ok ? r.json() : { error: "network" }).catch(() => ({ error: "network" }));
    queue = ask.then(() => {});
    infos.set(id, ask);
    ask.then(answer => { if (answer.error) infos.delete(id); });
  }
  return infos.get(id);
}

// A smaller picture for a tile: Civitai address has the width in it.
export const sized = (url, width) => url.replace(/width=\d+/, `width=${width}`);

const EMPTY = { checkpoint: null, vae: null, textEncoder: null, loras: [] };
export function activeSet() {
  try { return { ...EMPTY, ...JSON.parse(localStorage.recomfyModelSet) }; } catch { return { ...EMPTY }; }
}
export function saveSet(set) {
  localStorage.recomfyModelSet = JSON.stringify(set);
  dispatchEvent(new CustomEvent("recomfy:modelset", { detail: set }));
}

// Adds a file to the set by its kind; the card's button calls this.
export function addToSet(kind, name) {
  const set = activeSet();
  if (kind === "checkpoints" || kind === "diffusion_models") set.checkpoint = { kind, name };
  else if (kind === "vae") set.vae = name;
  else if (kind === "text_encoders") set.textEncoder = name;
  else if (kind === "loras" && !set.loras.some(l => l.name === name)) set.loras.push({ name, weight: 1 });
  else return false;
  saveSet(set);
  return true;
}
export const canAdd = kind => ["checkpoints", "diffusion_models", "vae", "text_encoders", "loras"].includes(kind);
