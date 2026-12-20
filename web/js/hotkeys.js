// Page-wide shortcuts: F11 and Alt+Enter toggle full screen; Enter starts the generation
// from anywhere that is not another input, and closes the open menus.
import { show } from "./menus.js";

const form = document.getElementById("form");
const typing = "input, textarea, select, button, a[href], [contenteditable]";

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}

addEventListener("keydown", event => {
  if (event.isComposing || event.ctrlKey || event.metaKey) return;
  const enter = event.code === "Enter" || event.code === "NumpadEnter";
  if (event.code === "F11" || (enter && event.altKey)) {
    event.preventDefault();
    toggleFullscreen();
    return;
  }
  // The prompt box, tag suggestions and other fields handle their own Enter.
  if (!enter || event.altKey || event.shiftKey || event.defaultPrevented) return;
  if (event.target.closest?.(typing) || document.querySelector("dialog[open]")) return;
  event.preventDefault();
  show(null);
  if (!document.getElementById("go").classList.contains("stop")) form.requestSubmit(); // Enter never stops a running job
});
