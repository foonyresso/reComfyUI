// The editing toolbar. It stays --gap to the right of the image, whatever size the image has.
const toolbar = document.getElementById("toolbar");
const image = document.getElementById("image");

function follow() {
  const box = image.getBoundingClientRect();
  toolbar.style.visibility = box.width ? "" : "hidden"; // nothing to edit without an image
  const gap = parseFloat(getComputedStyle(toolbar).getPropertyValue("--gap"));
  // An image at 100% may be wider than the window; the toolbar stays on the screen.
  toolbar.style.left = `${Math.min(box.right, innerWidth - 2 * gap - toolbar.offsetWidth) + gap}px`;
}

// The image moves when it or the room for it changes size.
const watch = new ResizeObserver(follow);
watch.observe(image);
watch.observe(document.getElementById("stage"));

// The tools only remember which one is chosen for now.
const tools = [...toolbar.querySelectorAll("[data-tool]")];

function choose(name) {
  localStorage.recomfyTool = name;
  for (const tool of tools) tool.setAttribute("aria-pressed", tool.dataset.tool === name);
}

for (const tool of tools) tool.addEventListener("click", () => choose(tool.dataset.tool));
choose(localStorage.recomfyTool ?? "hand");
