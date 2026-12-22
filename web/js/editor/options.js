// The settings of the chosen tool, at the top of the editor's column: brush size, hardness, opacity, colour,
// the font of the text, the selection commands. Kept in prefs.js.
import { prefs, savePrefs, defaults } from "./prefs.js";
import { addReset } from "../reset/button.js";
import { restyle } from "./tools/text.js";
import { selectAll, invertSelection, deselect } from "./tools/select.js";
import { fill } from "./actions.js";
import { contentAwareFill } from "./repair.js";
import { applyCrop, resetCrop } from "./tools/crop.js";
import { paletteView, onColour } from "./palette.js";
import { t } from "../lang/index.js";

const box = document.getElementById("tool-options");

const names = { hand: "Рука", transform: "Трансформація", marquee: "Прямокутне виділення", lasso: "Ласо",
  brush: "Пензель", eraser: "Гумка", text: "Текст", wand: "Чарівна паличка", heal: "Відновлювальний пензель", stamp: "Клон-штамп", crop: "Кадрування" };
const hints = {
  hand: "Тягни картинку. Колесо миші — масштаб. Середня кнопка тягне з будь-яким інструментом.",
  transform: "Тягни всередині рамки, щоб посунути. Кут масштабує (Shift — без пропорцій), бік — в один бік, поза рамкою — поворот. Краї й центр прилипають до країв картинки та інших шарів (Ctrl — ні). Enter — готово, Esc — скасувати. Стрілки посувають на 1 піксель, з Shift — на 10.",
  marquee: "Shift додає до виділення, Alt віднімає. Клік без руху знімає виділення.",
  lasso: "Обведи ділянку. Shift додає, Alt віднімає.",
  crop: "Тягни краї чи кути рамки, всередині — посунути, поза нею — нова рамка. Краї прилипають (Ctrl — ні). Enter — обрізати, Esc — скинути.",
  wand: "Клікни по кольору, щоб виділити схожі. Shift додає, Alt віднімає.",
  heal: "Проведи по цятці чи дефекту: відпусти, і місце заповниться тим, що навколо. Дивиться на всі видимі шари, пише в активний.",
  stamp: "Alt+клік задає джерело, далі мазок копіює звідти. [ і ] міняють розмір. Бере з активного шару й тих, що під ним, пише в активний.",
  text: "Клікни, де почати текст, або на текст, щоб змінити його. Ctrl+Enter — готово.",
};

// What the Reset button of a tool brings back. The colour stays: it is a choice for the picture, not a setting.
const STROKE = ["size", "hardness", "opacity"];
const OWN = { heal: ["size"], stamp: [...STROKE, "aligned"], wand: ["tolerance", "contiguous"], brush: STROKE, eraser: STROKE,
  text: ["font", "fontSize", "bold"] };

function slider(label, key, min, max, step, show = v => v) {
  const wrap = document.createElement("label");
  const out = document.createElement("output");
  const input = Object.assign(document.createElement("input"), { type: "range", min, max, step, value: prefs[key] });
  out.textContent = show(prefs[key]);
  input.addEventListener("input", () => {
    prefs[key] = Number(input.value);
    out.textContent = show(prefs[key]);
    savePrefs();
  });
  wrap.append(t(label), out, input);
  return wrap;
}

// The colour field; a colour taken from the palette or the eyedropper shows in it too.
const inputs = new Set();
let afterColour = null;
onColour(colour => {
  for (const input of inputs) if (input.isConnected) input.value = colour; else inputs.delete(input);
  afterColour?.();
});
function colour(after) {
  const wrap = document.createElement("label");
  wrap.className = "colour";
  const input = Object.assign(document.createElement("input"), { type: "color", value: prefs.color });
  inputs.add(input);
  afterColour = after ?? null;
  input.addEventListener("input", () => { prefs.color = input.value; savePrefs(); });
  input.addEventListener("change", () => after?.());
  wrap.append(t("Колір"), input);
  return wrap;
}

function button(label, action, title = "") {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: t(label), title: t(title) });
  b.addEventListener("click", action);
  return b;
}

// What can be done with a selection; the same for every selection tool.
function selectionButtons() {
  const row = document.createElement("div");
  row.className = "row";
  row.append(button("Усе", selectAll, "Ctrl+A"), button("Інвертувати", invertSelection, "Ctrl+Shift+I"), button("Зняти", deselect, "Ctrl+D"),
    button("Заповнити за вмістом", contentAwareFill, "Заповнити виділене тим, що навколо, на новому шарі. Shift+Backspace"));
  return row;
}

const percent = v => `${Math.round(v * 100)}%`;

export function showOptions(tool) {
  afterColour = null;
  const title = document.createElement("h2");
  title.textContent = t(names[tool] ?? "Інструмент");
  if (OWN[tool]) addReset(title, "Повернути типові налаштування цього інструмента. Колір не змінюється.", () => {
    for (const key of OWN[tool]) prefs[key] = defaults[key];
    savePrefs();
    showOptions(tool);
    if (tool === "text") restyle();
  });
  const parts = [title];
  if (tool === "crop") {
    const row = document.createElement("div");
    row.className = "row";
    row.append(button("Обрізати", applyCrop, "Enter"), button("Скинути", resetCrop, "Esc"));
    parts.push(row);
  } else if (tool === "heal") {
    parts.push(slider("Розмір", "size", 1, 500, 1, v => `${v} px`));
  } else if (tool === "stamp") {
    const aligned = document.createElement("label");
    aligned.className = "toggle";
    const check = Object.assign(document.createElement("input"), { type: "checkbox", role: "switch", checked: prefs.aligned });
    check.addEventListener("change", () => { prefs.aligned = check.checked; savePrefs(); });
    aligned.append(t("Вирівняний"), check);
    parts.push(slider("Розмір", "size", 1, 500, 1, v => `${v} px`), slider("Жорсткість", "hardness", 0, 1, 0.01, percent),
      slider("Непрозорість", "opacity", 0.01, 1, 0.01, percent), aligned);
  } else if (tool === "wand") {
    const contiguous = document.createElement("label");
    contiguous.className = "toggle";
    const check = Object.assign(document.createElement("input"), { type: "checkbox", role: "switch", checked: prefs.contiguous });
    check.addEventListener("change", () => { prefs.contiguous = check.checked; savePrefs(); });
    contiguous.append(t("Суміжні"), check);
    parts.push(slider("Допуск", "tolerance", 0, 255, 1), contiguous, selectionButtons());
  } else if (tool === "brush" || tool === "eraser") {
    parts.push(slider("Розмір", "size", 1, 500, 1, v => `${v} px`), slider("Жорсткість", "hardness", 0, 1, 0.01, percent),
      slider("Непрозорість", "opacity", 0.01, 1, 0.01, percent));
    if (tool === "brush") {
      const row = document.createElement("div");
      row.className = "row";
      row.append(colour(), button("Залити", () => fill(prefs.color), "Залити виділення (або весь шар) цим кольором. Alt+Backspace"));
      parts.push(row, paletteView());
    }
    const hint = document.createElement("p");
    hint.textContent = t("[ і ] міняють розмір. На масці чорне ховає, біле і гумка показують.");
    parts.push(hint);
  } else if (tool === "text") {
    const font = document.createElement("label");
    const select = document.createElement("select");
    for (const [value, name] of [["sans-serif", "Без засічок"], ["serif", "Із засічками"], ["monospace", "Моноширинний"], ["cursive", "Рукописний"]])
      select.append(new Option(t(name), value));
    select.value = prefs.font;
    select.addEventListener("change", () => { prefs.font = select.value; savePrefs(); restyle(); });
    font.append(t("Шрифт"), select);
    const size = slider("Розмір", "fontSize", 8, 400, 1, v => `${v} px`);
    size.querySelector("input").addEventListener("change", () => restyle());
    const bold = document.createElement("label");
    bold.className = "toggle";
    const check = Object.assign(document.createElement("input"), { type: "checkbox", role: "switch", checked: prefs.bold });
    check.addEventListener("change", () => { prefs.bold = check.checked; savePrefs(); restyle(); });
    bold.append(t("Жирний"), check);
    parts.push(font, size, bold, colour(() => restyle()), paletteView());
  } else if (tool === "marquee" || tool === "lasso") {
    parts.push(selectionButtons());
  }
  if (hints[tool]) {
    const hint = document.createElement("p");
    hint.textContent = t(hints[tool]);
    parts.push(hint);
  }
  box.replaceChildren(...parts);
}

// A size changed by [ and ] shows here too.
export function refreshOptions() {
  const tool = document.body.dataset.tool;
  showOptions(tool);
}

