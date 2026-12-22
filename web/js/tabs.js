// The sections of the program. "generate", Models, PNG Info, Tagger and Ideas exist; the others share one empty page.
// Any button with data-view opens its section; other blocks ask with a "recomfy:view" event.
import { openPngInfo, closePngInfo } from "./info/view.js";
import { openModels, closeModels } from "./models/view.js";
import { openIdeas, closeIdeas } from "./ideas/ideas.js";
import { openTagger, closeTagger } from "./tagger/view.js";
import { closeInfo } from "./info/overlay.js";

const tabs = document.getElementById("tabs");
const page = document.getElementById("page");
const generation = document.getElementById("generation");

function show(name) {
  const chosen = tabs.querySelector(`[data-view="${name}"]`) ?? tabs.firstElementChild;
  for (const tab of tabs.children) tab.setAttribute("aria-selected", tab === chosen);
  localStorage.recomfyTab = chosen.dataset.view;
  const view = chosen.dataset.view;
  page.hidden = ["generate", "pnginfo", "models", "tagger", "ideas"].includes(view);
  generation.inert = view !== "generate"; // covered, so neither the keyboard nor the mouse reaches it
  if (view === "pnginfo") openPngInfo();
  else closePngInfo();
  if (view === "models") openModels();
  else closeModels();
  if (view === "ideas") openIdeas();
  else closeIdeas();
  if (view === "tagger") openTagger(); // after closePngInfo(), which gives dropped pictures back to the generator
  else closeTagger();
  if (view !== "generate") closeInfo();
  page.querySelector("h1").textContent = chosen.textContent;
}

addEventListener("click", event => {
  const button = event.target.closest("[data-view]");
  if (button) show(button.dataset.view);
});
addEventListener("recomfy:view", event => show(event.detail));
// The bold width of each word, see tabs.css. The text is already translated here.
for (const tab of tabs.children) tab.dataset.label = tab.textContent;
// The mouse wheel moves the row when the window is too narrow for all of it.
tabs.addEventListener("wheel", event => { tabs.scrollLeft += event.deltaY; }, { passive: true });

show(localStorage.recomfyTab);
