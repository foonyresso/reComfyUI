// The X/Y/Z plot in the Scripts panel: three axes, each with what it changes and its values, and the plot's options.
import { t } from "../lang/index.js";
import { addReset } from "../reset/button.js";
import { setField } from "../reset/fields.js";
import { register } from "../scripts.js";
import { AXES, axisById } from "./axes.js";
import { parseValues, splitList, joinList, MAX_VALUES } from "./values.js";
import { makePlan } from "./plan.js";
import { loadChoices } from "./choices.js";
import { runPlot } from "./run.js";

const KEY = "recomfyXyz";
const DEFAULTS = { axes: [0, 1, 2].map(() => ({ axis: "", text: "", picks: {} })), legend: true, subImages: true,
  subGrids: false, keepRandom: false, vary: [false, false, false], margin: 0 };
const saved = (() => { try { return JSON.parse(localStorage[KEY]); } catch { return {}; } })();
const state = { ...DEFAULTS, ...saved, axes: DEFAULTS.axes.map((d, i) => ({ ...d, ...saved.axes?.[i] })) };
const store = () => { localStorage[KEY] = JSON.stringify(state); };

const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
};

const pane = document.getElementById("xyz");
const count = make("output", { className: "xyz-count wide" });

const PLACEHOLDER = { int: "20, 30, 40  ·  10-50 (+10)  ·  10-50 [5]", float: "5, 6.5, 8  ·  4-8 (+1)  ·  1-7 [4]",
  text: "cat, dog, fox", order: "слово, слово, слово" };
const ERRORS = { number: "Не число: {0}", whole: "Потрібне ціле число: {0}", step: "Крок не може бути 0: {0}", many: "Забагато значень: {0}",
  count: "Кількість має бути від 1: {0}", tokens: "Для порядку слів — не більше 6 слів", range: "Поза межами {0}…{1}: {2}" };

// Reads one axis block: { axis, values } and, if something is wrong, the text for the line under it.
async function read(index) {
  const own = state.axes[index], axis = axisById(own.axis);
  if (!axis) return { axis: null };
  if (axis.type === "choice") {
    const { names } = await loadChoices(axis.list);
    const values = names.filter(name => own.picks[axis.id]?.[name]);
    return { axis, values, error: values.length ? "" : t("Познач хоча б одне значення.") };
  }
  const parsed = parseValues(own.text, axis.type);
  if (parsed.error) return { axis, values: [], error: t(ERRORS[parsed.error], parsed.at, MAX_VALUES) };
  if (!parsed.values.length) return { axis, values: [], error: t("Впиши значення.") };
  const flat = parsed.values.flat();
  if (axis.min !== undefined || axis.max !== undefined) {
    const bad = flat.find(v => typeof v === "number" && (v < (axis.min ?? -Infinity) || v > (axis.max ?? Infinity)));
    if (bad !== undefined) return { axis, values: [], error: t(ERRORS.range, axis.min ?? "…", axis.max ?? "…", bad) };
  }
  return { axis, values: parsed.values, error: "" };
}

const blocks = [];
let refreshing = 0;
async function refresh() {
  const turn = ++refreshing;
  const reads = await Promise.all(blocks.map((_, i) => read(i)));
  if (turn !== refreshing) return;
  reads.forEach((r, i) => { blocks[i].error.textContent = r.error ?? ""; blocks[i].error.hidden = !r.error; });
  const plan = makePlan(reads.map(r => r.axis && !r.error ? { axis: r.axis.id, values: r.values } : null));
  const used = reads.some(r => r.axis && !r.error);
  count.textContent = used ? t("Картинок: {0}", plan.count) : "";
  count.hidden = !used;
}

function axisBlock(index) {
  const own = state.axes[index];
  const select = make("select", {}, new Option(t("Немає"), ""), ...AXES.map(a => new Option(t(a.name), a.id)));
  const values = make("div", { className: "xyz-values" });
  const error = make("p", { className: "xyz-error note", hidden: true });
  const block = make("div", { className: "wide xyz-axis" },
    make("label", {}, t(`Вісь ${"XYZ"[index]}`), select), values, error);
  blocks.push({ error });

  async function fill() {
    values.replaceChildren();
    values.hidden = !own.axis;
    const axis = axisById(own.axis);
    if (!axis) return;
    if (axis.type !== "choice") {
      const input = make("input", { type: "text", placeholder: t(PLACEHOLDER[axis.type]), title: axis.hint ? t(axis.hint) : "",
        value: own.text, spellcheck: false });
      input.addEventListener("input", () => { own.text = input.value; store(); refresh(); });
      values.append(make("label", {}, t("Значення"), input));
      return;
    }
    const { names } = await loadChoices(axis.list);
    if (own.axis !== axis.id) return; // another axis was picked while the list loaded
    const picks = own.picks[axis.id] ??= {};
    const list = make("div", { className: "xyz-list" });
    const boxes = names.map(name => {
      const box = make("input", { type: "checkbox", checked: !!picks[name] });
      box.addEventListener("input", () => { picks[name] = box.checked; store(); refresh(); });
      list.append(make("label", { className: "xyz-pick", title: name }, box, make("span", {}, name)));
      return [name, box];
    });
    const all = on => () => { for (const [name, box] of boxes) box.checked = picks[name] = on; store(); refresh(); };
    values.append(
      make("div", { className: "xyz-tools" }, t("Значення"),
        make("button", { type: "button", onclick: all(true) }, t("Усі")), make("button", { type: "button", onclick: all(false) }, t("Жодного"))),
      names.length ? list : make("p", { className: "note" }, t("ComfyUI не показав список.")));
  }
  select.value = own.axis;
  select.addEventListener("input", () => { own.axis = select.value; store(); fill().then(refresh); });
  fill().then(refresh);
  return block;
}

const usual = []; // [field, its default], for the Reset button
const toggle = (label, key, index) => {
  const input = make("input", { type: "checkbox", role: "switch", checked: index === undefined ? state[key] : state[key][index] });
  input.addEventListener("input", () => { if (index === undefined) state[key] = input.checked; else state[key][index] = input.checked; store(); });
  usual.push([input, index === undefined ? DEFAULTS[key] : false]);
  return make("label", { className: "toggle" }, label, input);
};

const margin = make("input", { type: "number", min: 0, max: 500, step: 1, value: state.margin, placeholder: "0" });
margin.addEventListener("input", () => { state.margin = Math.min(500, Math.max(0, Math.round(Number(margin.value) || 0))); store(); });

pane.append(
  axisBlock(0), axisBlock(1), axisBlock(2), count,
  toggle(t("Підписи"), "legend"),
  toggle(t("Зберігати кожну картинку"), "subImages"),
  toggle(t("Окремі таблиці для Z"), "subGrids"),
  toggle(t("Випадковий seed у кожній"), "keepRandom"),
  toggle(t("Інший seed по X"), "vary", 0), toggle(t("Інший seed по Y"), "vary", 1), toggle(t("Інший seed по Z"), "vary", 2),
  make("label", { className: "wide" }, t("Відступ між картинками, px"), margin),
  make("p", { className: "note wide" }, t("Тут усе малюється кнопкою «Створити», а не «Запустити»: кожна картинка окремо, потім збирається таблиця.")));

addReset(pane, "Прибрати осі й повернути типові налаштування таблиці. Вписані значення осей не стираються.", () => {
  for (const select of pane.querySelectorAll(".xyz-axis > label > select")) setField(select, "");
  for (const [field, value] of [...usual, [margin, "0"]]) setField(field, value);
});

register({
  id: "xyz",
  async run(api) {
    const reads = await Promise.all(blocks.map((_, i) => read(i)));
    const bad = reads.find(r => r.error);
    if (bad) throw new Error(t("Вісь {0}: {1}", t(bad.axis.name), bad.error));
    const kinds = new Map();
    for (const r of reads) if (r.axis?.list === "model") for (const [k, v] of (await loadChoices("model")).kinds) kinds.set(k, v);
    const axes = reads.map(r => r.axis ? { axis: r.axis.id, values: r.values } : null);
    await runPlot(api, { ...state, axes, kinds });
  },
});
