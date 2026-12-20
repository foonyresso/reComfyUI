// The Models tab: the active set on the left, the library of tiles in the middle.
// The tab bar mounts it with openModels() / closeModels().
import { showLibrary } from "./grid.js";
import { renderSet } from "./sidebar.js";

const layer = document.getElementById("models");
let loaded = false;

export function openModels() {
  layer.hidden = false;
  if (!loaded) { loaded = true; showLibrary(); }
  renderSet();
}
export function closeModels() { layer.hidden = true; }
