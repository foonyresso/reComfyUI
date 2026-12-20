// The settings of the chosen tool, at the top of the editor's column: brush size, hardness, opacity, colour,
// the font of the text, the selection commands. Kept in prefs.js.
import { prefs, savePrefs } from "./prefs.js";
import { restyle } from "./tools/text.js";
import { selectAll, invertSelection, deselect } from "./tools/select.js";
import { fill } from "./actions.js";
import { t } from "../lang/index.js";

const box = document.getElementById("tool-options");

const names = { hand: "Рука", pointer: "Переміщення", marquee: "Прямокутне виділення", lasso: "Ласо",
  brush: "Пензель", eraser: "Гумка", text: "Текст" };
const hints = {
  hand: "Тягни картинку. Колесо миші — масштаб. Середня кнопка тягне з будь-яким інструментом.",
  pointer: "Тягни, щоб посунути шар. Стрілки посувають на 1 піксель, з Shift — на 10.",
  marquee: "Shift додає до виділення, Alt віднімає. Клік без руху знімає виділення.",
  lasso: "Обведи ділянку. Shift додає, Alt віднімає.",
  text: "Клікни, де почати текст, або на текст, щоб змінити його. Ctrl+Enter — готово.",
};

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

function colour(after) {
  const wrap = document.createElement("label");
  wrap.className = "colour";
  const input = Object.assign(document.createElement("input"), { type: "color", value: prefs.color });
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

const percent = v => `${Math.round(v * 100)}%`;

export function showOptions(tool) {
  const title = document.createElement("h2");
  title.textContent = t(names[tool] ?? "Інструмент");
  const parts = [title];
  if (tool === "brush" || tool === "eraser") {
    parts.push(slider("Розмір", "size", 1, 500, 1, v => `${v} px`), slider("Жорсткість", "hardness", 0, 1, 0.01, percent),
      slider("Непрозорість", "opacity", 0.01, 1, 0.01, percent));
    if (tool === "brush") {
      const row = document.createElement("div");
      row.className = "row";
      row.append(colour(), button("Залити", () => fill(prefs.color), "Залити виділення (або весь шар) цим кольором. Alt+Backspace"));
      parts.push(row);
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
    parts.push(font, size, bold, colour(() => restyle()));
  } else if (tool === "marquee" || tool === "lasso") {
    const row = document.createElement("div");
    row.className = "row";
    row.append(button("Усе", selectAll, "Ctrl+A"), button("Інвертувати", invertSelection, "Ctrl+Shift+I"), button("Зняти", deselect, "Ctrl+D"));
    parts.push(row);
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

for (const type of ["wheel", "pointerdown"]) box.addEventListener(type, event => event.stopPropagation());
