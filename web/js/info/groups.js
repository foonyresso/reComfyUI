// Sorts what is known about an image into groups for the card. Pure: no page needed.
// `open` groups are not spoilers: the prompts are almost always needed, so they are always shown.
// An item can carry `send`: the part of a selection (see send.js) that it puts into the generator.
// Items without `send` cannot be sent yet (the generator has no field for them).
import { passesFrom } from "../adetailer/a1111.js";

const LABELS = {
  model: "Модель", loras: "LoRA", sampler: "Семплер", scheduler: "Розклад (scheduler)", steps: "Кроки",
  cfg: "CFG", seed: "Seed", size: "Розмір", modelHash: "Хеш моделі", vae: "VAE", vaeHash: "Хеш VAE",
  denoise: "Denoise (Hires / img2img)", clipSkip: "Clip skip", time: "Час генерації", author: "Автор", created: "Створено",
  interface: "Інтерфейс",
};
const MAIN = ["sampler", "scheduler", "steps", "cfg", "seed", "size", "denoise", "clipSkip"];
const WIRED = ["sampler", "scheduler", "steps", "cfg", "seed"]; // the fields the generator has

// The A1111 keys of the Hires group that the Hires fix panel has a field for.
const HIRES_SEND = { "Hires upscale": "hiresScale", "Hires upscaler": "hiresUpscaler", "Hires steps": "hiresSteps", "Hires CFG Scale": "hiresCfg" };

// "Version" is how an interface names itself: Forge Neo writes "neo-2.32", Forge "f2.0.1v1.10.1", A1111 "v1.10.0", we "reComfyUI 1.2.3".
export function interfaceOf(version, source) {
  const text = String(version ?? "").trim();
  let found;
  if ((found = text.match(/^neo[-_ ]?(.*)$/i))) return `Forge Neo ${found[1]}`.trim();
  if ((found = text.match(/^reComfyUI\s*(.*)$/i))) return `reComfyUI ${found[1]}`.trim();
  if (/^f\d/i.test(text)) return `Forge ${text}`;
  if (/^v\d/i.test(text)) return `A1111 (WebUI) ${text}`;
  if (text) return text;
  return source === "ComfyUI" || source === "reComfyUI" ? source : "";
}

// Groups of the extra keys, by what they start with.
const PREFIXES = [["hires", "Hires fix", /^Hires/i], ["adetailer", "ADetailer", /^ADetailer/i], ["controlnet", "ControlNet", /^ControlNet/i]];

export function buildGroups(meta, label = text => text) {
  const settings = { ...meta.settings };
  if (settings.width && settings.height) settings.size = `${settings.width}×${settings.height}`;
  const item = key => {
    const out = { name: label(LABELS[key] ?? key), value: String(settings[key]) };
    if (WIRED.includes(key)) out.send = { settings: { [key]: settings[key] } };
    else if (key === "size" && meta.settings.width) out.send = { settings: { width: meta.settings.width, height: meta.settings.height } };
    return out;
  };
  const from = keys => keys.filter(key => settings[key] !== undefined).map(item);
  // Models: each file on its own row, no hashes (they only help to find the file online). The arrow takes the file
  // into the active set of the Models tab, or opens its page when it is not on this computer.
  const files = [];
  if (settings.model) files.push({ name: label(LABELS.model), value: String(settings.model), send: { pull: [{ kind: "model", name: settings.model, hash: settings.modelHash }] } });
  if (settings.vae) files.push({ name: label(LABELS.vae), value: String(settings.vae), send: { pull: [{ kind: "vae", name: settings.vae, hash: settings.vaeHash }] } });
  for (const lora of meta.loras ?? []) files.push({ name: label("LoRA"), value: lora.name, send: { pull: [{ kind: "loras", name: lora.name, hash: lora.hash }] } });
  // What made the picture: shown only, nothing to copy or send.
  const made = [["interface", interfaceOf(settings.version, meta.source)], ["created", settings.created], ["time", settings.time], ["author", settings.author]]
    .filter(([, value]) => value).map(([key, value]) => ({ name: label(LABELS[key]), value: String(value) }));
  const groups = [
    { id: "prompt", open: true, title: label("Промпт"), text: meta.positive || "", send: { positive: meta.positive } },
    { id: "negative", open: true, title: label("Негативний промпт"), text: meta.negative || "", send: { negative: meta.negative } },
    { id: "main", title: label("Основне"), items: from(MAIN) },
    { id: "models", title: label("Моделі"), items: files },
  ];
  const rest = Object.entries(meta.extra ?? {});
  for (const [id, title, pattern] of PREFIXES) {
    const items = rest.filter(([key]) => pattern.test(key)).map(([name, value]) => ({ name, value: String(value), send: HIRES_SEND[name] && { settings: { hiresOn: true, [HIRES_SEND[name]]: value } } }));
    // The denoise of the second pass is read as the image's denoise: the Hires group shows it too.
    if (id === "hires" && items.length && settings.denoise !== undefined) {
      items.push({ name: label("Denoise"), value: String(settings.denoise), send: { settings: { hiresOn: true, hiresDenoise: settings.denoise } } });
      groups.find(g => g.id === "main").items = groups.find(g => g.id === "main").items.filter(i => i.name !== label(LABELS.denoise)); // it belongs here
    }
    // The ADetailer group sends all its passes at once (the panel has a field for every key).
    if (id === "adetailer" && items.length) {
      const passes = passesFrom(Object.fromEntries(rest));
      if (passes.length) items.forEach(i => { i.send = { settings: { adetailer: passes } }; });
    }
    groups.push({ id, title, items });
  }
  groups.push({ id: "made", info: true, title: label("Створено"), items: made });
  const taken = PREFIXES.map(p => p[2]);
  groups.push({ id: "other", info: true, title: label("Інші дані"),
    items: rest.filter(([key]) => !taken.some(p => p.test(key))).map(([name, value]) => ({ name, value: String(value) })) });
  for (const group of groups) {
    // A group sends what its items send.
    if (group.items && !group.info) {
      const parts = group.items.map(i => i.send).filter(Boolean);
      const send = {};
      if (parts.some(p => p.settings)) send.settings = Object.assign({}, ...parts.map(p => p.settings));
      if (parts.some(p => p.pull)) send.pull = parts.flatMap(p => p.pull ?? []);
      if (parts.length) group.send = send;
    }
  }
  return groups.filter(g => g.text || g.items?.length);
}
