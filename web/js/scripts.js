// The Scripts panel: the list picks which script's block is shown (an element with data-script="<name>").
const panel = document.getElementById("panel-scripts");
const pick = document.getElementById("script-pick");

function show() {
  for (const block of panel.querySelectorAll("[data-script]")) block.hidden = block.dataset.script !== pick.value;
  localStorage.recomfyScript = pick.value;
}

const saved = localStorage.recomfyScript;
if ([...pick.options].some(option => option.value === saved)) pick.value = saved;
pick.addEventListener("input", show);
show();

// A script that takes over Create (the X/Y/Z plot) registers { id, run(api) }; it runs while its block is the chosen one.
// `api` is given by app.js: prompt, own, generate(prompt, own), stopped(), say(text), step(label, progress), finish(url).
// Scripts that run on their own (batch) have their own button and do not register.
const scripts = new Map();
export const register = script => scripts.set(script.id, script);
// Scripts work only in t2i (see unavailable.js): elsewhere Create makes one picture.
export const activeScript = () => document.body.dataset.mode === "t2i" ? scripts.get(pick.value) ?? null : null;
