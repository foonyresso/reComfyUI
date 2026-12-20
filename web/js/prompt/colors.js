// The colours of the parts of a prompt (see highlight.js). The user's choice is kept in prefs.colors.
// Each colour is the CSS variable --hl-<kind> on <html>; a part without a choice keeps the one from the theme.
import { t } from "../lang/index.js";

export const KINDS = [
  ["text", "Теги й текст", "1girl, solo"],
  ["up", "Посилена вага", "(smile:1.2)"],
  ["down", "Послаблена вага", "(smile:0.8)"],
  ["bracket", "Дужки", "(a) [b]"],
  ["escaped", "Екрановані дужки", "\\(a\\)"],
  ["comma", "Коми й крапки", ", ."],
  ["extra", "LoRA та вставки", "<lora:name:1>"],
  ["keyword", "BREAK", "BREAK"],
  ["wild", "Списки", "__hair__"],
  ["dyn", "Випадковий вибір", "{a|b}"],
];

export function applyColors(colors) {
  for (const [kind] of KINDS) {
    if (colors[kind]) document.documentElement.style.setProperty(`--hl-${kind}`, colors[kind]);
    else document.documentElement.style.removeProperty(`--hl-${kind}`);
  }
}

const hex = rgb => "#" + (rgb.match(/\d+/g) ?? [0, 0, 0]).slice(0, 3).map(n => Number(n).toString(16).padStart(2, "0")).join("");

export function setupColors(prefs, save) {
  const list = document.getElementById("hl-colors");
  prefs.colors ??= {};
  applyColors(prefs.colors);

  function draw() {
    list.replaceChildren(...KINDS.map(([kind, name, example]) => {
      const row = Object.assign(document.createElement("div"), { className: "color-row" });
      const label = Object.assign(document.createElement("span"), { textContent: t(name) });
      const sample = Object.assign(document.createElement("code"), { className: `hl-${kind}`, textContent: example });
      const picker = Object.assign(document.createElement("input"), { type: "color", title: t("Колір") });
      picker.setAttribute("aria-label", `${t(name)}: ${t("Колір")}`);
      picker.value = prefs.colors[kind] ?? "#000000"; // the real colour is read below, once the sample is on the page
      picker.addEventListener("input", () => { prefs.colors[kind] = picker.value; applyColors(prefs.colors); save(); });
      const reset = Object.assign(document.createElement("button"), { type: "button", textContent: "↺", title: t("Як у темі") });
      reset.setAttribute("aria-label", `${t(name)}: ${t("Як у темі")}`);
      reset.hidden = !prefs.colors[kind];
      reset.addEventListener("click", () => { delete prefs.colors[kind]; applyColors(prefs.colors); save(); draw(); });
      row.append(label, sample, picker, reset);
      return row;
    }));
    for (const row of list.children) {
      const picker = row.querySelector("input");
      if (!prefs.colors[KINDS[[...list.children].indexOf(row)][0]]) picker.value = hex(getComputedStyle(row.querySelector("code")).color);
    }
  }
  draw();
  document.getElementById("hl-reset").addEventListener("click", () => {
    prefs.colors = {};
    applyColors(prefs.colors);
    save();
    draw();
  });
  return draw; // the "as in the theme" colours change with the theme, so the box settings redraw them when opened
}
