// What ComfyUI is doing right now, in words. The node names are the ones js/workflow.js and the graph modules give.
import { t } from "./lang/index.js";

const KINDS = { face: "обличчя", hand: "рука", person: "людина" };
const WAITING = [
  [/^model$|^adetailerModel/, "Завантажую модель…"],
  [/^clip$/, "Завантажую текстовий енкодер…"],
  [/^vae$|^adetailerVae/, "Завантажую VAE…"],
  [/^lora/, "Додаю LoRA…"],
  [/^positive$|^negative$|^adetailer(Positive|Negative)/, "Читаю промпт…"],
  [/^latent$/, "Готую полотно…"],
  [/^source/, "Готую картинку для i2i…"],
  [/^sampler$/, "Готую модель до генерації…"],
  [/^hiresModel$/, "Hires fix: завантажую апскейлер…"],
  [/^hiresDecode$/, "Hires fix: декодую першу картинку…"],
  [/^hiresImage$/, "Hires fix: збільшую апскейлером…"],
  [/^hiresSize$|^hiresLatent$/, "Hires fix: готую збільшену картинку…"],
  [/^hiresSampler$/, "Hires fix: готую модель…"],
  [/^decode$/, "Декодую картинку (VAE)…"],
  [/^adetailer\d/, "ADetailer: шукаю на картинці…"],
  [/^save$/, "Зберігаю картинку…"],
];

let found = null; // the ADetailer pass that is running: what it looks for, how many, which one now

// A node has started. Returns null for a node without a name here, so the line stays as it was.
export function nodeText(node) {
  found = null;
  const name = WAITING.find(([pattern]) => pattern.test(node))?.[1];
  return name ? t(name) : null;
}

function part() {
  const kind = t(KINDS[found.label] ?? found.label);
  return found.index ? t("ADetailer: {0} {1} з {2}", kind, found.index, found.total) : "ADetailer";
}

// A step inside a node: a sampler's steps, or the tiles of an upscaler.
export function stepText(node, value, max) {
  if (node === "sampler") return t("Генерація · крок {0} з {1}", value, max);
  if (node === "hiresSampler") return t("Hires fix · крок {0} з {1}", value, max);
  if (node === "hiresImage") return t("Hires fix: збільшую апскейлером… {0}%", Math.round(value / max * 100));
  if (/^adetailer\d/.test(node)) return t("{0} · крок {1} з {2}", found ? part() : "ADetailer", value, max);
  return null;
}

// The messages of ReComfyDetailer (nodes/adetailer/live.py).
export function adetailerText(data) {
  if (data.step === "start") {
    found = { label: data.label, total: data.boxes.length, index: 0 };
    return found.total ? null : t("ADetailer: нічого не знайдено");
  }
  if (data.step !== "crop" || !found) return null;
  found.index++;
  found.total = data.total ?? Math.max(found.total, found.index);
  return part();
}
