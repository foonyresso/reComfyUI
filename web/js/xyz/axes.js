// What an axis of the plot can change. `name` is the Ukrainian text (the panel puts it through t()).
// type: "int", "float", "text", "order" (see values.js) or "choice" (picked from a list, named by `list`).
// apply(cell, value, helpers): `cell` is { prompt, own }, a copy made for one picture.
// Axes the workflow cannot honour yet (sigma, eta, var. seed…) are not here.

const random = () => Math.floor(Math.random() * 2 ** 32);
const own = key => (cell, value) => { cell.own[key] = value; };

// "Prompt S/R": the first value is searched for in the prompt and in the negative prompt, and each value replaces it.
function searchReplace(cell, value, { values }) {
  const [search] = values;
  if (!search) return;
  cell.prompt = cell.prompt.replaceAll(search, value);
  if (cell.own.negative) cell.own.negative = cell.own.negative.replaceAll(search, value);
}

// "Prompt order": the words in `order` are taken out of the prompt where they stand and put back in this order.
export function reorder(prompt, order) {
  const found = order.map(token => [prompt.indexOf(token), token]).sort((a, b) => a[0] - b[0]);
  const parts = [];
  let rest = prompt;
  for (const [, token] of found) {
    const at = rest.indexOf(token);
    if (at < 0) continue; // a word that is not in the prompt stays out
    parts.push(rest.slice(0, at));
    rest = rest.slice(at + token.length);
  }
  const present = order.filter(token => prompt.includes(token));
  return parts.map((part, i) => part + present[i]).join("") + rest;
}

export const AXES = [
  { id: "seed", name: "Seed", type: "int", min: -1, hint: "-1 = випадковий",
    apply: (cell, v) => { cell.own.seed = v < 0 ? random() : v; } },
  { id: "steps", name: "Кроки", type: "int", min: 1, max: 150, apply: own("steps") },
  { id: "cfg", name: "CFG", type: "float", min: 0, max: 30, apply: own("cfg") },
  { id: "sampler", name: "Семплер", type: "choice", list: "sampler", apply: own("sampler") },
  { id: "scheduler", name: "Розклад (scheduler)", type: "choice", list: "scheduler", apply: own("scheduler") },
  { id: "model", name: "Модель", type: "choice", list: "model",
    apply: (cell, v, { kinds }) => { cell.own.axisModel = { kind: kinds.get(v), name: v }; } },
  { id: "vae", name: "VAE", type: "choice", list: "vae", apply: own("axisVae") },
  { id: "clipSkip", name: "Clip skip", type: "int", min: 1, max: 12, apply: own("clipSkip") },
  { id: "replace", name: "Prompt S/R", type: "text", hint: "перше значення шукається у промпті", apply: searchReplace },
  { id: "order", name: "Порядок слів у промпті", type: "order", hint: "слова з промпту через кому",
    apply: (cell, v) => { cell.prompt = reorder(cell.prompt, v); } },
  { id: "width", name: "Ширина", type: "int", min: 64, max: 8192, apply: own("width") },
  { id: "height", name: "Висота", type: "int", min: 64, max: 8192, apply: own("height") },
  { id: "hiresUpscaler", name: "Hires: апскейлер", type: "choice", list: "upscaler", apply: own("hiresUpscaler") },
  { id: "hiresScale", name: "Hires: збільшення", type: "float", min: 1, max: 4, apply: own("hiresScale") },
  { id: "hiresSteps", name: "Hires: кроки", type: "int", min: 1, max: 150, apply: own("hiresSteps") },
  { id: "hiresDenoise", name: "Hires: denoise", type: "float", min: 0.01, max: 1, apply: own("hiresDenoise") },
  { id: "hiresCfg", name: "Hires: CFG", type: "float", min: 0, max: 30, apply: own("hiresCfg") },
];

export const axisById = id => AXES.find(a => a.id === id) ?? null;

// The text under a picture's row or column: "Кроки: 20".
export const valueText = (axis, value) => Array.isArray(value) ? value.join(", ") : String(value);
