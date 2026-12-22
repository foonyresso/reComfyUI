// The ADetailer panel: a switch, a tab per pass (face, hands, people…) and each pass's settings with hints.
import { options } from "../workflow.js";
import { t } from "../lang/index.js";
import { download, need } from "../downloads/store.js";
import { openPrompt } from "./prompt.js";
import { match } from "./graph.js";
import { addReset } from "../reset/button.js";
import { state, save, watch, PASS, MAX_PASSES, findDetector } from "./state.js";

const panel = document.getElementById("panel-face");
const lists = { detectors: null, checkpoints: [], vaes: [], samplers: [], schedulers: [] };

const el = (tag, props = {}, ...children) => {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children.filter(c => c !== null && c !== undefined));
  return made;
};

// A small "?" whose text shows on hover and on focus.
const hint = text => el("span", { className: "ad-hint", tabIndex: 0, title: t(text), ariaLabel: t(text) }, "?");

const caption = (text, help) => el("span", { className: "ad-caption" }, t(text), help ? hint(help) : null);

const base = name => (name ?? "").split(/[\\/]/).pop();
const short = name => name ? base(name).replace(/\.pt$/i, "").replace(/_yolov\d+\w*$/i, "") : t("немає");

// What a pass looks for, as buttons, and how heavy the model is: n (light) or s (accurate).
const KINDS = [
  { id: "face", label: "Обличчя", file: size => `face_yolov8${size}.pt` },
  { id: "hand", label: "Руки", file: size => `hand_yolov8${size}.pt` },
  { id: "person", label: "Людина", file: size => `person_yolov8${size}-seg.pt` },
];
const kindOf = model => KINDS.find(k => base(model).toLowerCase().startsWith(`${k.id}_`));
const sizeOf = model => /_yolov8([nsm])/i.exec(base(model))?.[1].toLowerCase() ?? "";
// The models downloads/catalog.json can fetch.
const CATALOG = ["face-n", "face-s", "face-m", "hand-n", "hand-s", "person-n", "person-s", "person-m"].map(id => `adetailer-${id}`);
const catalogId = model => {
  const k = kindOf(model);
  const id = k && `adetailer-${k.id}-${sizeOf(model)}`;
  return CATALOG.includes(id) && base(model).toLowerCase() === k.file(sizeOf(model)) ? id : null;
};

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<use href="#i-ad-${name}"/>`;
  return svg;
}

function chip(label, iconName, pressed, onClick) {
  const button = el("button", { type: "button", className: "ad-chip", title: t(label) }, icon(iconName), el("span", {}, t(label)));
  button.setAttribute("aria-pressed", String(pressed));
  button.addEventListener("click", onClick);
  return button;
}

function targetFields(p) {
  const kind = kindOf(p.model);
  const pick = model => { p.model = model; save(); draw(); };
  const chips = el("div", { className: "ad-chips", role: "group", ariaLabel: t("Що шукати") },
    ...KINDS.map(k => chip(k.label, k.id, kind === k, () => pick(k.file(kind && sizeOf(p.model) === "n" ? "n" : "s")))),
    chip("Немає", "none", !p.model, () => pick("")));
  const size = el("div", { className: "ad-size", role: "group", ariaLabel: t("Модель") });
  for (const [value, label, help] of [["n", "Легка", "Найшвидша, трохи менш точна (yolov8n)."], ["s", "Точна", "Більша й точніша: краще бачить дрібні та повернуті (yolov8s)."]]) {
    const button = el("button", { type: "button", title: t(help) }, t(label));
    button.setAttribute("aria-pressed", String(!!kind && sizeOf(p.model) === value));
    button.disabled = !kind;
    button.addEventListener("click", () => pick(kind.file(value)));
    size.append(button);
  }
  // The user's own detectors that are none of the three kinds.
  const others = (lists.detectors ?? []).filter(n => !kindOf(n));
  let other = null;
  if (others.length) {
    const input = el("select");
    input.append(new Option("—", ""), ...others.map(n => new Option(n, n)));
    input.value = others.includes(p.model) ? p.model : "";
    input.addEventListener("input", () => { if (input.value) pick(input.value); });
    other = el("label", { className: "wide" }, caption("Інша модель", "Твої власні моделі детекту з папки ultralytics."), input);
  }
  return [el("div", { className: "wide ad-target" }, caption("Що шукати", "Обличчя, руки або людей (за контуром). Немає — цей прохід пропускається."), chips, size), other];
}

// The prompt and the negative of a pass open in a window with the full prompt editor.
function promptButton(p, key, label, placeholder) {
  const value = el("span", { className: "ad-prompt-value" });
  const show = () => { value.textContent = p[key].trim() || t(placeholder); value.classList.toggle("empty", !p[key].trim()); };
  show();
  const button = el("button", { type: "button", className: "wide ad-prompt-button" }, el("b", {}, t(label)), value);
  button.addEventListener("click", () => openPrompt({
    title: `${t(label)} · ADetailer ${state.tab + 1}`, value: p[key], placeholder: t(placeholder),
    onInput: text => { p[key] = text; save(); show(); }, onClose: show }));
  return button;
}

// Fields write straight into the pass and save; `wide` spans both columns.
function number(p, key, text, { help, min, max, step = 1, wide } = {}) {
  const input = el("input", { type: "number", min, max, step, value: p[key] });
  input.addEventListener("input", () => {
    if (input.value === "" || Number.isNaN(Number(input.value))) return;
    p[key] = Number(input.value);
    save();
  });
  return el("label", { className: wide ? "wide" : "" }, caption(text, help), input);
}

function select(p, key, text, choices, { help, wide = true, onChange } = {}) {
  const found = match(choices.map(([value]) => value).filter(Boolean), p[key]);
  if (found && found !== p[key]) p[key] = found; // "x" from an image's text is "x.safetensors" here
  const input = el("select");
  input.append(...choices.map(([value, label]) => new Option(label, value)));
  if (p[key] && !choices.some(([value]) => value === p[key])) input.append(new Option(`${p[key]} (${t("немає")})`, p[key]));
  input.value = p[key];
  input.addEventListener("input", () => { p[key] = input.value; save(); onChange?.(); });
  return el("label", { className: wide ? "wide" : "" }, caption(text, help), input);
}

function toggle(p, key, text, help, onChange) {
  const input = el("input", { type: "checkbox", role: "switch", checked: !!p[key] });
  input.addEventListener("input", () => { p[key] = input.checked; save(); onChange?.(); });
  return el("label", { className: "toggle" }, caption(text, help), input);
}

// A switch that shows its fields only while it is on.
function optional(p, key, label, help, fields) {
  const box = el("div", { className: "ad-sub" }, ...fields);
  const sync = () => { box.hidden = !p[key]; };
  sync();
  return [toggle(p, key, label, help, sync), box];
}

function group(title, open, ...fields) {
  const details = el("details", { className: "ad-group", open },
    el("summary", {}, t(title)), el("div", { className: "fields" }, ...fields.flat()));
  return details;
}

const named = list => list.map(n => [n, n]);

function passFields(p) {
  return [
    el("div", { className: "fields" }, ...targetFields(p),
      promptButton(p, "prompt", "Промпт", "як основний"),
      promptButton(p, "negative", "Негативний промпт", "як основний")),
    group("Детект", false,
      number(p, "confidence", "Поріг упевненості", { min: 0, max: 1, step: 0.01, wide: true,
        help: "Наскільки модель має бути впевнена, щоб рахувати знахідку (0–1). Менше: знаходить більше, але й зайве. Зазвичай 0.3." }),
      number(p, "topK", "Лише k найбільших", { min: 0, max: 100, wide: true,
        help: "Брати тільки стільки найбільших знахідок. 0: усі." }),
      number(p, "minRatio", "Мін. частка площі", { min: 0, max: 1, step: 0.001,
        help: "Пропускати знахідки, менші за цю частку картинки. 0.01 = 1% площі." }),
      number(p, "maxRatio", "Макс. частка площі", { min: 0, max: 1, step: 0.001,
        help: "Пропускати знахідки, більші за цю частку картинки. 1: без обмеження." })),
    group("Маска", false,
      number(p, "xOffset", "Зсув X", { min: -512, max: 512, help: "Зсунути маску вправо (+) або вліво (−) на стільки пікселів." }),
      number(p, "yOffset", "Зсув Y", { min: -512, max: 512, help: "Зсунути маску вгору (+) або вниз (−) на стільки пікселів." }),
      number(p, "dilate", "Розширити (+) / звузити (−)", { min: -128, max: 128, wide: true,
        help: "Збільшити маску на стільки пікселів (+) або зменшити (−). Трохи більша маска ховає шов." }),
      select(p, "merge", "Як об'єднувати", [["none", t("Окремо")], ["merge", t("Об'єднати")], ["merge_invert", t("Об'єднати й інвертувати")]], {
        help: "Окремо: кожна знахідка перемальовується сама. Об'єднати: усі разом за один раз. Об'єднати й інвертувати: перемальовується все, крім знайденого — з моделлю person так можна перемалювати фон." })),
    group("Перемальовування", true,
      number(p, "blur", "Розмиття маски", { min: 0, max: 64, help: "Наскільки м'який край маски, щоб не було видно шву." }),
      number(p, "denoise", "Denoise", { min: 0, max: 1, step: 0.01,
        help: "Скільки змінювати. 0: нічого, 1: малює наново. Для облич зазвичай 0.3–0.5." }),
      toggle(p, "onlyMasked", "Лише маску", "Вирізати знахідку, збільшити, перемалювати й вставити назад. Так дрібні обличчя виходять чіткими. Вимкнено: перемальовується вся картинка з маскою."),
      number(p, "padding", "Відступ навколо, px", { min: 0, max: 256, wide: true,
        help: "Скільки пікселів навколо знахідки взяти разом з нею, щоб модель бачила, що поруч." }),
      optional(p, "useSize", "Свій розмір", "До якого розміру збільшується вирізана частина. Вимкнено: розмір картинки.", [
        number(p, "width", "Ширина", { min: 64, max: 4096, step: 8 }), number(p, "height", "Висота", { min: 64, max: 4096, step: 8 })]),
      optional(p, "useSteps", "Свої кроки", "Вимкнено: кроки з базових налаштувань.", [
        number(p, "steps", "Кроки", { min: 1, max: 150, wide: true })]),
      optional(p, "useCfg", "Свій CFG", "Вимкнено: CFG з базових налаштувань.", [
        number(p, "cfg", "CFG", { min: 0, max: 30, step: 0.1, wide: true })]),
      optional(p, "useSampler", "Свій семплер і розклад", "Вимкнено: як у базових налаштуваннях.", [
        select(p, "sampler", "Семплер", [["", t("Авто")], ...named(lists.samplers)]),
        select(p, "scheduler", "Розклад (scheduler)", [["", t("Авто")], ...named(lists.schedulers)])]),
      optional(p, "useCheckpoint", "Свій чекпойнт", "Перемальовувати іншою моделлю. Вимкнено: та сама, що й основна.", [
        select(p, "checkpoint", "Чекпойнт", [["", t("Немає")], ...named(lists.checkpoints)])]),
      optional(p, "useVae", "Свій VAE", "Вимкнено: VAE основної моделі.", [
        select(p, "vae", "VAE", [["", t("Немає")], ...named(lists.vaes)])])),
  ];
}

const tabs = el("div", { className: "ad-tabs", role: "tablist" });
const body = el("div", { className: "ad-pass" });
const note = el("div", { className: "ad-note" });
const on = el("input", { type: "checkbox", role: "switch", checked: state.on });
const fields = el("fieldset", { className: "ad-fields", disabled: !state.on }, tabs, note, body);

function drawTabs() {
  const buttons = state.passes.map((p, i) => {
    const button = el("button", { type: "button", role: "tab", className: "ad-tab", ariaSelected: String(i === state.tab),
      title: p.model || t("Немає (пропустити)") }, `${i + 1}`, kindOf(p.model) ? icon(kindOf(p.model).id) : el("small", {}, short(p.model)));
    button.addEventListener("click", () => { state.tab = i; save(); draw(); });
    return button;
  });
  const add = el("button", { type: "button", className: "ad-tab ad-add", title: t("Додати прохід"), disabled: state.passes.length >= MAX_PASSES }, "+");
  add.addEventListener("click", () => { state.passes.push({ ...PASS }); state.tab = state.passes.length - 1; save(); draw(); });
  const remove = el("button", { type: "button", className: "ad-tab ad-remove", title: t("Прибрати цей прохід"), disabled: state.passes.length < 2 }, "×");
  remove.addEventListener("click", () => { state.passes.splice(state.tab, 1); save(); draw(); });
  tabs.replaceChildren(...buttons, add, remove);
}

function drawNote() {
  note.replaceChildren();
  if (lists.detectors === null) {
    note.append(el("p", { textContent: t("Перезапусти ComfyUI, щоб увімкнути ADetailer.") }));
  }
  const wanted = new Set();
  if (lists.detectors) {
    const p = state.passes[state.tab];
    const have = lists.detectors.some(n => base(n).toLowerCase() === base(p.model).toLowerCase());
    const id = catalogId(p.model);
    if (p.model && !have) {
      const fallback = findDetector(p.model, lists.detectors);
      note.append(el("p", { textContent: fallback ? t("{0} ще не скачано. Поки працює {1}.", base(p.model), base(fallback))
        : t("{0} ще не скачано. Без неї цей прохід пропускається.", base(p.model)) }));
      if (id) {
        const get = el("button", { type: "button", textContent: t("Скачати {0}", base(p.model)) });
        get.addEventListener("click", () => download(id));
        note.append(get);
      }
    }
    if (state.on) for (const pass of state.passes) {
      const pid = catalogId(pass.model);
      if (pid && !lists.detectors.some(n => base(n).toLowerCase() === base(pass.model).toLowerCase())) wanted.add(pid);
    }
  }
  note.hidden = !note.children.length;
  for (const id of CATALOG) need(id, wanted.has(id));
}

function draw() {
  drawTabs();
  drawNote();
  body.replaceChildren(...passFields(state.passes[state.tab]));
}

async function load() {
  const known = (await fetch("/object_info/ReComfyDetailer").then(r => r.json()).catch(() => ({}))).ReComfyDetailer;
  const [checkpoints, vaes, samplers, schedulers] = await Promise.all([
    options("CheckpointLoaderSimple", "ckpt_name"), options("VAELoader", "vae_name"),
    options("KSampler", "sampler_name"), options("KSampler", "scheduler")]).catch(() => [[], [], [], []]);
  Object.assign(lists, { detectors: known ? await options("ReComfyDetailer", "detector") : null, checkpoints, vaes, samplers, schedulers });
  draw();
}

on.addEventListener("input", () => { state.on = on.checked; fields.disabled = !on.checked; save(); drawNote(); });
watch(() => { if (on.checked !== state.on) { on.checked = state.on; fields.disabled = !state.on; draw(); } });
addEventListener("recomfy-files", load); // a detector was downloaded
addEventListener("recomfy:adetailer-sent", draw);

const heading = el("h2", {}, "ADetailer");
addReset(heading, "Вимкнути ADetailer і повернути типові налаштування проходів. Що шукати і промпти проходів не змінюються.", () => {
  state.on = false;
  state.passes = state.passes.map(({ model, prompt, negative }) => ({ ...PASS, model, prompt, negative }));
  save();
  draw();
});
panel.replaceChildren(heading,
  el("div", { className: "fields" }, el("label", { className: "toggle" }, t("Увімкнути"), on)), fields);
draw();
load();
