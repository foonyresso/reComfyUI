// The filter bar of the Civitai browser: search text, type, base model, sort and 18+. Calls `changed` when any of them does.
import { t } from "../../lang/index.js";

export const TYPES = [["", "Усі типи"], ["Checkpoint", "Чекпоінти"], ["LORA,LoCon,DoRA", "LoRA"], ["TextualInversion", "Embeddings"], ["VAE", "VAE"], ["Controlnet", "ControlNet"], ["Upscaler", "Апскейлери"]];
const BASES = ["", "SD 1.5", "SDXL 1.0", "Pony", "Illustrious", "Flux.1 D", "Flux.1 S", "SD 3.5", "SD 3", "Qwen", "Wan Video 14B t2v"];
const SORTS = [["Most Downloaded", "Найбільш завантажувані"], ["Highest Rated", "Найвище оцінені"], ["Newest", "Найновіші"], ["Most Liked", "Найбільш вподобані"]];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function select(key, options, label) {
  const box = el("select", { ariaLabel: t(label) });
  for (const [value, text] of options) box.append(el("option", { value, textContent: t(text) }));
  box.value = localStorage[`recomfyCivitai-${key}`] ?? "";
  if (box.selectedIndex < 0) box.selectedIndex = 0; // a remembered value that is no longer offered
  return box;
}

export function mountFilters(root, changed) {
  const text = el("input", { type: "search", placeholder: t("Пошук на Civitai"), ariaLabel: t("Пошук на Civitai") });
  const type = select("type", TYPES, "Тип");
  const base = select("base", BASES.map(b => [b, b || "Усі базові моделі"]), "Базова модель");
  const sort = select("sort", SORTS, "Сортування");
  const nsfw = el("input", { type: "checkbox", role: "switch", checked: localStorage["recomfyCivitai-nsfw"] === "1" });
  const adult = el("label", { className: "toggle" }, t("Показувати 18+"), nsfw);
  const picks = { type, base, sort };
  for (const [key, box] of Object.entries(picks)) box.addEventListener("change", () => { localStorage[`recomfyCivitai-${key}`] = box.value; changed(); });
  nsfw.addEventListener("change", () => { localStorage["recomfyCivitai-nsfw"] = nsfw.checked ? "1" : "0"; changed(); });
  let wait = 0;
  text.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(changed, 450); });
  text.addEventListener("keydown", event => { if (event.key === "Enter") { clearTimeout(wait); changed(); } });
  root.append(text, type, base, sort, adult);
  return () => ({ query: text.value.trim(), types: type.value, base: base.value, sort: sort.value, nsfw: nsfw.checked ? "1" : "0" });
}
