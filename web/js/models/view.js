// The Models tab: the active set on the left, the library of tiles in the middle.
// The tab bar mounts it with openModels() / closeModels().
import { showLibrary } from "./grid.js";
import { checkCovers } from "./covers.js";
import { forgetLists } from "./store.js";
import { renderSet } from "./sidebar.js";
import "./browse/view.js";

const layer = document.getElementById("models");
let loaded = false;
let empty = false;

export function openModels() {
  layer.hidden = false;
  if (!loaded || empty) { loaded = true; forgetLists(); showLibrary().then(found => { empty = !found; renderSet(); }); }
  renderSet();
  checkCovers();
}
export function closeModels() { layer.hidden = true; }
