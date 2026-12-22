// The image in the middle of the screen: its size, zoom (buttons and the mouse wheel) and the hand that moves it.
const image = document.getElementById("image");
const zoom = document.getElementById("zoom");
const stage = document.getElementById("stage");
const generation = document.getElementById("generation");

// `level` is the size on screen as a fraction of the image's own size (1 = one image pixel on one screen pixel).
// null means "fit": a bigger image is shrunk to the room it has.
const MIN = 0.05, MAX = 16;
const saved = localStorage.recomfyZoom;
let level = saved === "actual" ? 1 : Number(saved) > 0 ? Number(saved) : null;
let pan = { x: 0, y: 0 };

function size() {
  const [width, height] = image.dataset.size ? image.dataset.size.split("x").map(Number)
    : [image.naturalWidth, image.naturalHeight];
  return [width / devicePixelRatio, height / devicePixelRatio];
}

const fitScale = (w, h) => Math.min(1, stage.clientWidth / w, stage.clientHeight / h);

function fit() {
  const [w, h] = size();
  if (image.hidden || !w) return void (zoom.textContent = "100%");
  const scale = level ?? fitScale(w, h);
  image.style.width = `${w * scale}px`;
  image.style.height = `${h * scale}px`;
  image.style.translate = `${pan.x}px ${pan.y}px`;
  zoom.textContent = `${Math.round(scale * 100)}%`;
}

function setLevel(next) {
  level = next;
  localStorage.recomfyZoom = next === null ? "fit" : String(Math.round(next * 1000) / 1000);
  if (next === null) pan = { x: 0, y: 0 };
  fit();
}

// The point under the mouse stays under it while the picture grows or shrinks. A picture that fits whole
// goes to the middle instead.
function zoomAt(x, y, factor) {
  const [w, h] = size();
  if (image.hidden || !w) return;
  const box = image.getBoundingClientRect();
  if (!box.width) return;
  const [fx, fy] = [(x - box.left) / box.width, (y - box.top) / box.height];
  pan = { x: 0, y: 0 };
  setLevel(Math.min(MAX, Math.max(MIN, (level ?? fitScale(w, h)) * factor)));
  if (w * level <= stage.clientWidth + 1 && h * level <= stage.clientHeight + 1) return;
  const now = image.getBoundingClientRect();
  pan = { x: x - fx * now.width - now.left, y: y - fy * now.height - now.top };
  fit();
}

image.addEventListener("load", fit);
addEventListener("resize", fit);
new ResizeObserver(() => fit()).observe(stage); // the room changes too, e.g. for the layer editor in i2i
zoom.addEventListener("click", () => { pan = { x: 0, y: 0 }; setLevel(level === 1 ? null : 1); });
document.getElementById("full").addEventListener("click", () => { pan = { x: 0, y: 0 }; setLevel(1); });
document.getElementById("fit").addEventListener("click", () => setLevel(null));

// The wheel zooms anywhere over the picture's screen, not over the panels.
generation.addEventListener("wheel", event => {
  if (event.target.closest("footer, #dock, #toolbar, .panel, dialog, #statusbar")) return;
  event.preventDefault();
  const lines = event.deltaMode === 1 ? 16 : 1;
  zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0015)));
}, { passive: false });

// The hand: drag with the left button when it is the chosen tool or Space is held (editor/hold.js), or any time
// with the middle button.
let drag = null;
generation.addEventListener("pointerdown", event => {
  if (event.target.closest("footer, #dock, #toolbar, .panel, dialog")) return;
  const hand = event.button === 0
    && (document.body.dataset.hold === "hand" || (localStorage.recomfyTool ?? "hand") === "hand");
  if (!hand && event.button !== 1) return;
  event.preventDefault();
  drag = { id: event.pointerId, x: event.clientX - pan.x, y: event.clientY - pan.y };
  generation.setPointerCapture(event.pointerId);
  document.body.classList.add("panning");
});
generation.addEventListener("pointermove", event => {
  if (!drag || event.pointerId !== drag.id) return;
  pan = { x: event.clientX - drag.x, y: event.clientY - drag.y };
  fit();
});
const release = event => {
  if (!drag || event.pointerId !== drag.id) return;
  drag = null;
  document.body.classList.remove("panning");
};
generation.addEventListener("pointerup", release);
generation.addEventListener("pointercancel", release);
