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

// The tools only remember which one is chosen for now.
const tools = [...toolbar.querySelectorAll("[data-tool]")];

function choose(name) {
  localStorage.recomfyTool = name;
  document.body.dataset.tool = name;
  for (const tool of tools) tool.setAttribute("aria-pressed", tool.dataset.tool === name);
}

for (const tool of tools) tool.addEventListener("click", () => choose(tool.dataset.tool));
choose(localStorage.recomfyTool ?? "hand");
// Outside i2i only the hand is there.
function checkMode() { if (document.body.dataset.mode !== "i2i") choose("hand"); }
addEventListener("recomfy:mode", checkMode);
checkMode();
