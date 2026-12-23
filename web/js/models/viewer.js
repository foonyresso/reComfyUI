// The big picture of a model's gallery, with everything Civitai knows about it beside it.
// The side is the same card that PNG Info uses (info/panel.js), so copying and "send to the generator" work the same.
import { createPanel } from "../info/panel.js";
import { sendToGenerator } from "../info/send.js";
import { sized } from "./store.js";
import { authorBlock } from "./image/author.js";
import { resourcesBlock } from "./image/resources.js";
import { reactionsBar } from "./image/reactions.js";
import { tagsBlock } from "./image/tags.js";
import { copy } from "../info/clipboard.js";
import { taggerButton } from "../tagger/button.js";
import { t } from "../lang/index.js";

const dialog = document.getElementById("model-viewer");
let images = [];
let index = 0;
let blur = () => false;
let modelTags = [];
let prepare = null; // an optional async function that completes a picture's record (the Ideas tab loads prompts on demand)

const KNOWN = ["prompt", "negativePrompt", "sampler", "cfgScale", "steps", "seed", "Size", "Clip skip", "clipSkip", "Model", "scheduler", "Schedule type"];

// Civitai's record of an image in the shape of parse.js, so that the panel can show it.
export function toMeta(image) {
  const m = image.meta ?? {};
  if (!m.prompt && !m.negativePrompt && !m.steps && !m.sampler) return null;
  const [width, height] = String(m.Size ?? "").split("x").map(Number);
  const settings = {
    model: m.Model, sampler: m.sampler, scheduler: m.scheduler ?? m["Schedule type"], steps: m.steps, cfg: m.cfgScale, seed: m.seed,
    width: width || image.width || undefined, height: height || image.height || undefined, clipSkip: m["Clip skip"] ?? m.clipSkip,
  };
  for (const key of Object.keys(settings)) if (settings[key] === undefined || settings[key] === "") delete settings[key];
  const extra = Object.fromEntries(Object.entries(m).filter(([key]) => !KNOWN.includes(key)));
  return { positive: m.prompt ?? "", negative: m.negativePrompt ?? "", settings, extra, source: "Civitai" };
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// The round button at the bottom right of the picture: copies the prompt.
function copyButton(text) {
  const button = el("button", { type: "button", className: "copy-prompt", title: t("Копіювати промпт") });
  button.setAttribute("aria-label", t("Копіювати промпт"));
  button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-dup"/></svg>';
  button.addEventListener("click", async () => {
    button.classList.toggle("done", await copy(text));
    setTimeout(() => button.classList.remove("done"), 1200);
  });
  return button;
}

function render() {
  const image = images[index];
  if (prepare && !image.prepared) {
    image.prepared = true;
    prepare(image).catch(() => {}).then(() => { if (images[index] === image && dialog.open) render(); });
  }
  const close = () => dialog.close();
  const picture = el("img", { src: sized(image.url, 1600), alt: "", className: image.nsfw >= 4 && blur() ? "blur" : "" });
  const stage = el("div", { className: "stage" }, picture);
  const meta = toMeta(image);
  if (meta?.positive) stage.append(copyButton(meta.positive));
  // The card of the model may be open under this window: both make way for the Tagger.
  stage.append(taggerButton(() => [sized(image.url, 1600), image.source?.thumb], () => { document.getElementById("model-card").close(); close(); }));
  const reactions = reactionsBar(image);
  if (reactions) stage.append(reactions);
  if (images.length > 1) {
    const step = delta => { index = (index + delta + images.length) % images.length; render(); };
    const prev = el("button", { type: "button", className: "step prev", title: t("Попередня"), textContent: "‹" });
    const next = el("button", { type: "button", className: "step next", title: t("Наступна"), textContent: "›" });
    prev.addEventListener("click", () => step(-1));
    next.addEventListener("click", () => step(1));
    stage.append(prev, next, el("span", { className: "count", textContent: `${index + 1} / ${images.length}` }));
  }
  const panel = createPanel(meta, {
    onClose: close,
    // The arrows and buttons of the card put things into the generator, which lives on the first tab.
    onSend: (parts, whole) => {
      const said = sendToGenerator(parts);
      if (whole) {
        document.getElementById("model-card").close();
        close();
        dispatchEvent(new CustomEvent("recomfy:view", { detail: "generate" }));
      }
      return said;
    },
  });
  // Civitai's own blocks above, then the shared card (prompt, negative, settings) that PNG Info uses.
  dialog.replaceChildren(stage, el("div", { className: "side" }, ...[authorBlock(image), tagsBlock(image.tags ?? modelTags), resourcesBlock(image)].filter(Boolean), panel));
}

export function openViewer(list, start, shouldBlur, tags = [], complete = null) {
  images = list;
  prepare = complete;
  modelTags = tags;
  index = start;
  blur = shouldBlur;
  render();
  dialog.showModal();
}

dialog.addEventListener("keydown", event => {
  if (images.length < 2 || (event.code !== "ArrowLeft" && event.code !== "ArrowRight")) return;
  index = (index + (event.code === "ArrowRight" ? 1 : -1) + images.length) % images.length;
  render();
});
dialog.addEventListener("pointerdown", event => { if (event.target === dialog) dialog.close(); });
