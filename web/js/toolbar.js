// The editing toolbar. It stays --gap under the image, in the middle of it, whatever size the image has.
const toolbar = document.getElementById("toolbar");
const image = document.getElementById("image");
const stage = document.getElementById("stage");

function follow() {
  const box = image.getBoundingClientRect();
  toolbar.style.visibility = box.width ? "" : "hidden"; // nothing to edit without an image
  const gap = parseFloat(getComputedStyle(toolbar).getPropertyValue("--gap"));
  // An image at 100% may be taller or wider than its room; the toolbar stays on the screen.
  const room = stage.getBoundingClientRect();
  const middle = box.left + box.width / 2 - toolbar.offsetWidth / 2;
  toolbar.style.left = `${Math.max(gap, Math.min(middle, innerWidth - gap - toolbar.offsetWidth))}px`;
  toolbar.style.top = `${Math.min(box.bottom + gap, room.bottom + gap)}px`;
}

// The image moves when it or the room for it changes size.
const watch = new ResizeObserver(follow);
watch.observe(image);
watch.observe(stage);

// The chosen tool is on <body data-tool> and announced as `recomfy:tool`; the layer editor (js/editor/) uses it.
const tools = [...toolbar.querySelectorAll("[data-tool]")];

export function choose(name) {
  if (tools.some(tool => tool.dataset.tool === name && tool.disabled)) return; // greyed out (unavailable.js)
  if (!tools.some(tool => tool.dataset.tool === name)) name = "hand"; // a tool that is gone
  localStorage.recomfyTool = name;
  document.body.dataset.tool = name;
  for (const tool of tools) tool.setAttribute("aria-pressed", tool.dataset.tool === name);
  dispatchEvent(new CustomEvent("recomfy:tool", { detail: name }));
}

for (const tool of tools) tool.addEventListener("click", () => choose(tool.dataset.tool));
choose(localStorage.recomfyTool ?? "hand");
// In t2i only the hand is there.
function checkMode() { if (document.body.dataset.mode === "t2i") choose("hand"); }
addEventListener("recomfy:mode", checkMode);
checkMode();

// Undo and redo: the buttons announce `recomfy:undo` / `recomfy:redo`; the editor says what can be done.
const undo = document.getElementById("undo");
const redo = document.getElementById("redo");
undo.addEventListener("click", () => dispatchEvent(new Event("recomfy:undo")));
redo.addEventListener("click", () => dispatchEvent(new Event("recomfy:redo")));
export function setHistory(canUndo, canRedo) {
  undo.disabled = !canUndo;
  redo.disabled = !canRedo;
}

// Apply and cancel: grey until something waits for an answer (a transform, a crop, a selection). The buttons
// announce `recomfy:apply` / `recomfy:cancel`; the editor says what can be done.
const apply = document.getElementById("apply");
const cancel = document.getElementById("cancel");
apply.addEventListener("click", () => dispatchEvent(new Event("recomfy:apply")));
cancel.addEventListener("click", () => dispatchEvent(new Event("recomfy:cancel")));
export function setPending(canApply, canCancel) {
  apply.disabled = !canApply;
  cancel.disabled = !canCancel;
}
