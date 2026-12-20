// The Civitai browser inside the Models tab: the "Civitai" button swaps the library for it, "back" swaps it back.
import { mountFilters } from "./filters.js";
import { mountResults } from "./results.js";
import { watch } from "./downloads.js";
import { progressLine } from "./progress.js";
import { keyIsSet, keyNotice } from "../key.js";

const library = document.querySelector("#models .library");
const browser = document.querySelector("#models .browser");
const open = library.querySelector("[data-browse]");
const back = browser.querySelector("[data-back]");
const blurSwitch = library.querySelector("[data-blur]");
const list = browser.querySelector(".downloads");
const results = browser.querySelector(".results");
let loaded = false;

const getFilters = mountFilters(browser.querySelector(".filters"), () => find());
const find = mountResults(results, () => getFilters(), () => blurSwitch.checked);

// What is being downloaded stays on the screen while the user looks for the next model.
watch(jobs => {
  list.replaceChildren(...Object.entries(jobs).map(([version, job]) => progressLine(version, job)));
  list.hidden = !list.children.length;
});

function show(on) {
  library.hidden = on;
  browser.hidden = !on;
  localStorage.recomfyModelsBrowse = on ? "1" : "0";
  if (on && !loaded) { loaded = true; find(); }
  if (on) keyIsSet().then(set => { browser.querySelector(".key").replaceChildren(...(set ? [] : [keyNotice()])); });
}
open.addEventListener("click", () => show(true));
back.addEventListener("click", () => show(false));
addEventListener("recomfy:civitai-key", () => { if (!browser.hidden) { show(true); find(); } });
const blurResults = () => results.classList.toggle("blur-adult", blurSwitch.checked);
blurSwitch.addEventListener("change", blurResults);
blurResults();
