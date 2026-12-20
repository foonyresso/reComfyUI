// The image in the middle of the screen and the editing toolbar above it.
const image = document.getElementById("image");
const zoom = document.getElementById("zoom");
let actual = sessionStorage.recomfyZoom === "actual";

// 100% is one image pixel on one screen pixel. A bigger image is shrunk to leave
// about 10% free at the sides and 20% above and below.
function fit() {
  const [width, height] = image.dataset.size ? image.dataset.size.split("x").map(Number)
    : [image.naturalWidth, image.naturalHeight];
  if (image.hidden || !width) return void (zoom.textContent = "100%");
  const w = width / devicePixelRatio;
  const h = height / devicePixelRatio;
  const scale = actual ? 1 : Math.min(1, innerWidth * 0.8 / w, innerHeight * 0.6 / h);
  image.style.width = `${w * scale}px`;
  image.style.height = `${h * scale}px`;
  zoom.textContent = `${Math.round(scale * 100)}%`;
}

function setZoom(next) {
  actual = next;
  sessionStorage.recomfyZoom = next ? "actual" : "fit";
  fit();
}

image.addEventListener("load", fit);
addEventListener("resize", fit);
zoom.addEventListener("click", () => setZoom(!actual));
document.getElementById("fit").addEventListener("click", () => setZoom(false));

// The tools only remember which one is chosen for now.
const tools = [...document.querySelectorAll("[data-tool]")];

function choose(name) {
  sessionStorage.recomfyTool = name;
  for (const tool of tools) tool.setAttribute("aria-pressed", tool.dataset.tool === name);
}

for (const tool of tools) tool.addEventListener("click", () => choose(tool.dataset.tool));
choose(sessionStorage.recomfyTool ?? "hand");
