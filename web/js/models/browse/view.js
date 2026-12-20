// The Civitai browser inside the Models tab: the "Civitai" button swaps the library for it, "back" swaps it back.
import { mountFilters } from "./filters.js";
import { mountResults } from "./results.js";
import { watch } from "./downloads.js";
import { progressLine } from "./progress.js";
import { keyIsSet, keyNotice } from "../key.js";
import { modelByHash } from "./api.js";
import { openDetail } from "./detail.js";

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

// Other blocks ask for a model that this computer lacks (the arrows of the image card): "recomfy:models-open" with
// { hash?, name }. It opens in the Models tab: its Civitai page when the hash finds it, else a search by its name.
addEventListener("recomfy:models-open", async ({ detail }) => {
  dispatchEvent(new CustomEvent("recomfy:view", { detail: "models" }));
  show(true);
  const found = detail.hash ? await modelByHash(detail.hash) : null;
  if (found?.found) return openDetail(found.model, () => blurSwitch.checked);
  const type = browser.querySelector(".filters select"); // the first one is the type; an old choice of it could hide the file
  type.value = "";
  localStorage["recomfyCivitai-type"] = "";
  browser.querySelector(".filters input[type=search]").value = detail.name;
  find();
});
