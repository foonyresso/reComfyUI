// Turns the chosen axes into the pictures to make. Pure functions.
import { axisById, valueText } from "./axes.js";

// Each axis is { axis: <id>, values: [..] } or null. Returns the cells with their places in the grid.
export function makePlan(axes) {
  const used = axes.map(a => a && a.values.length ? a : null);
  const size = used.map(a => a ? a.values.length : 1);
  const cells = [];
  const order = [];
  // A model or VAE axis is the outermost loop, so that ComfyUI loads each file once instead of for every picture.
  const outer = used.map((a, i) => ["model", "vae"].includes(a?.axis) ? i : -1).filter(i => i >= 0);
  const loops = [...outer, ...[0, 1, 2].filter(i => !outer.includes(i))];
  const index = [0, 0, 0];
  const walk = depth => {
    if (depth === 3) return order.push([...index]);
    for (index[loops[depth]] = 0; index[loops[depth]] < size[loops[depth]]; index[loops[depth]]++) walk(depth + 1);
  };
  walk(0);
  for (const [x, y, z] of order) cells.push({ x, y, z });
  return { size, cells, count: cells.length, used };
}

// The label of every column, row and Z sheet: [["Кроки: 20", …], …]. `name` turns an axis into its label.
export function labels(plan, name) {
  return plan.used.map(a => a ? a.values.map(v => `${name(axisById(a.axis))}: ${valueText(axisById(a.axis), v)}`) : []);
}

// The prompt, the settings and the number of the seed for one cell. `base` is { prompt, own }.
export function cellSettings(base, plan, cell, options) {
  const state = { prompt: base.prompt, own: { ...base.own } };
  if (options.keepRandom) state.own.seed = Math.floor(Math.random() * 2 ** 32);
  const place = [cell.x, cell.y, cell.z];
  let vary = 0, stride = 1;
  plan.used.forEach((a, i) => {
    if (!a) return;
    const axis = axisById(a.axis);
    axis.apply(state, a.values[place[i]], { values: a.values, kinds: options.kinds ?? new Map() });
    if (options.vary?.[i] && axis.id !== "seed") vary += place[i] * stride;
    stride *= plan.size[i];
  });
  if (vary) state.own.seed = Number(state.own.seed) + vary;
  return state;
}
