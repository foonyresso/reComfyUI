// The Models tab's data: the model files ComfyUI lists, what Civitai says about each, and the active set
// (checkpoint, VAE, text encoder, LoRAs) that the generator uses. The set is kept in localStorage.
export const KINDS = [
  ["checkpoints", "Чекпоінти"], ["diffusion_models", "Diffusion-моделі"], ["loras", "LoRA"], ["vae", "VAE"],
  ["text_encoders", "Текст-енкодери"], ["embeddings", "Embeddings"], ["controlnet", "ControlNet"], ["upscale_models", "Апскейлери"],
];

let lists = null;
const infos = new Map();

export function forgetLists() { lists = null; }
export function forgetInfos() { infos.clear(); locals.clear(); }
export async function loadLists() {
  // A failed answer is not kept, so that the next opening of the tab asks again (the server may have been restarting).
  if (!lists) lists = await fetch("api/models").then(r => r.ok ? r.json() : null).catch(() => null);
  return lists ?? {};
}

// {found: false}, {error: "key" | "network"} or the details. Asks one file at a time, so that hashing does not pile up.
let queue = Promise.resolve();
// What is already on the disk beside the model (its info file and picture): quick, no hashing and no Civitai.
// Tiles and layers ask this, so that opening the tab never waits for a big file or for the network.
const locals = new Map();
export function localInfo(kind, name) {
  const id = `${kind}/${name}`;
  if (!locals.has(id)) {
    locals.set(id, fetch(`api/civitai/info?local=1&kind=${encodeURIComponent(kind)}&name=${encodeURIComponent(name)}`)
      .then(r => r.ok ? r.json() : { error: "network" }).catch(() => ({ error: "network" })));
    locals.get(id).then(answer => { if (answer.error) locals.delete(id); });
  }
  return locals.get(id);
}

// The card's way: what lies beside the file, else its hash (read once) and then Civitai. `step` is told which part is
// running ("hash" or "civitai"), so that the card can say what it waits for.
export async function infoSteps(kind, name, step) {
  const near = await localInfo(kind, name);
  if (near.found && !near.partial) return near;
  step("hash");
  await fetch(`api/civitai/hash?kind=${encodeURIComponent(kind)}&name=${encodeURIComponent(name)}`).catch(() => {});
  step("civitai");
  return info(kind, name);
}

// The whole answer for the card: the same, and if nothing is beside the model, its hash is asked of Civitai.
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

// The pictures of a model version: {versionImages, images} or {error}.
export const loadGallery = version => fetch(`api/civitai/gallery?version=${encodeURIComponent(version)}`)
  .then(r => r.ok ? r.json() : { error: "network" }).catch(() => ({ error: "network" }));

// A smaller picture for a tile: Civitai address has the width in it.
// A local preview is made smaller by the server (and remembered there).
export const sized = (url, width) => url.startsWith("api/") ? `${url}&width=${width}` : url.replace(/width=\d+|original=true/, `width=${width}`);

const EMPTY = { checkpoint: null, vae: null, textEncoder: null, loras: [] };
export function activeSet() {
  try { return { ...EMPTY, ...JSON.parse(localStorage.recomfyModelSet) }; } catch { return { ...EMPTY }; }
}
export function saveSet(set) {
  localStorage.recomfyModelSet = JSON.stringify(set);
  dispatchEvent(new CustomEvent("recomfy:modelset", { detail: set }));
}

const SINGLE = { checkpoints: "checkpoint", diffusion_models: "checkpoint", vae: "vae", text_encoders: "textEncoder" };
export const canAdd = kind => kind in SINGLE || kind === "loras";

export function inSet(kind, name, set = activeSet()) {
  if (kind === "loras") return set.loras.some(l => l.name === name);
  if (kind === "checkpoints" || kind === "diffusion_models") return set.checkpoint?.kind === kind && set.checkpoint.name === name;
  return set[SINGLE[kind]] === name;
}

// The "+" on a tile and the card's button: adds a file to the set, or takes it out again.
export function toggleInSet(kind, name) {
  const set = activeSet();
  const on = inSet(kind, name, set);
  if (kind === "loras") set.loras = on ? set.loras.filter(l => l.name !== name) : [...set.loras, { name, weight: 1 }];
  else if (SINGLE[kind] === "checkpoint") set.checkpoint = on ? null : { kind, name };
  else set[SINGLE[kind]] = on ? null : name;
  saveSet(set);
  return !on;
}
