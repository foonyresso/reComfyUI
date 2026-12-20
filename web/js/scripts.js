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
