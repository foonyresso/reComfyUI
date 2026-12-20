// Makes the pictures of the plot one after another, then draws the grid and saves it.
import { t } from "../lang/index.js";
import { axisById } from "./axes.js";
import { makePlan, labels, cellSettings } from "./plan.js";
import { drawPlot, toBlob } from "./grid.js";

const pad = n => String(n).padStart(2, "0");
const MIME = { webp: "image/webp", jpeg: "image/jpeg", png: "image/png" };

// The grid goes to ComfyUI's output folder, beside the pictures, in a folder of its own for each day.
async function save(blob, suffix) {
  const now = new Date();
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const name = `${day}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}${suffix}.${blob.type.split("/")[1].replace("jpeg", "jpg")}`;
  const form = new FormData();
  form.append("image", blob, name);
  form.append("type", "output");
  form.append("subfolder", `reComfyUI/xyz-plots/${day}`);
  const response = await fetch("/upload/image", { method: "POST", body: form });
  if (!response.ok) throw new Error(response.status);
  const file = await response.json();
  return `/view?${new URLSearchParams({ filename: file.name, subfolder: file.subfolder, type: "output" })}`;
}

// Words of the prompt that a Prompt S/R or Prompt order axis needs must be in it, or every picture would be the same.
function checkPrompt(config, prompt, negative) {
  for (const a of config.axes) {
    if (a?.axis === "replace" && a.values[0] && !prompt.includes(a.values[0]) && !negative.includes(a.values[0]))
      throw new Error(t("Prompt S/R: «{0}» немає в промпті.", a.values[0]));
    if (a?.axis === "order") {
      const missing = a.values[0].find(word => !prompt.includes(word));
      if (missing !== undefined) throw new Error(t("Порядок слів: «{0}» немає в промпті.", missing));
    }
  }
}

// config: { axes: [x, y, z] ({ axis, values } or null), legend, subImages, subGrids, keepRandom, vary: [x, y, z], margin, kinds }
// api: from app.js (prompt, own, generate, stopped, say, scale, finish).
export async function runPlot(api, config) {
  const plan = makePlan(config.axes);
  if (!plan.count || plan.used.every(a => !a)) throw new Error(t("Вибери хоча б одну вісь і її значення."));
  checkPrompt(config, api.prompt, api.own.negative ?? "");
  const [nx, ny, nz] = plan.size;
  const sheets = Array.from({ length: nz }, () => Array.from({ length: ny }, () => Array(nx).fill(null)));
  const base = { prompt: api.prompt, own: { ...api.own } };
  base.own.seed = Number(base.own.seed) >= 0 && base.own.seed !== "" ? Number(base.own.seed) : Math.floor(Math.random() * 2 ** 32);

  let made = 0, stopped = false;
  for (const [i, cell] of plan.cells.entries()) {
    if (api.stopped()) { stopped = true; break; }
    api.step(`${i + 1}/${plan.count}`, part => (i + part) / plan.count);
    const state = cellSettings(base, plan, cell, config);
    state.own.noSave = !config.subImages;
    const result = await api.generate(state.prompt, state.own);
    if (result.stopped) { stopped = true; break; }
    sheets[cell.z][cell.y][cell.x] = result.url;
    made++;
  }
  if (!made) return api.finish(null);

  api.say(t("Збираю таблицю…"));
  const text = labels(plan, a => t(a.name));
  const names = { x: text[0], y: text[1], z: text[2] };
  const format = api.own.format in MIME ? api.own.format : "webp";
  const quality = Math.min(100, Math.max(1, Number(api.own.quality) || 80)) / 100;
  const options = { legend: config.legend, margin: config.margin };
  const grid = async (picked, label) => toBlob(await drawPlot(picked, label, options), MIME[format], quality);

  let saved = true;
  const keep = async (blob, suffix) => {
    try { return await save(blob, suffix); } catch { saved = false; return URL.createObjectURL(blob); }
  };
  if (config.subGrids && nz > 1)
    for (let z = 0; z < nz; z++) await keep(await grid([sheets[z]], { x: names.x, y: names.y, z: [names.z[z]] }), `_${z + 1}`);
  const url = await keep(await grid(sheets, names), "");
  api.finish(url, { stopped, saved });
}
