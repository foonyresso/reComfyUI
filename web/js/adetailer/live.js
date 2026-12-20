// While an ADetailer pass runs: the whole picture stays on screen, each find gets a thin frame with its score and
// kind, and the live preview of the part being repainted lies over its own place. Lies over #image, never changes it.
const image = document.getElementById("image");
const layer = Object.assign(document.createElement("div"), { id: "ad-live", hidden: true });
const base = Object.assign(document.createElement("img"), { className: "ad-live-base", alt: "" });
const frames = Object.assign(document.createElement("div"), { className: "ad-live-frames" });
const part = Object.assign(document.createElement("img"), { className: "ad-live-part", alt: "", hidden: true });
layer.append(base, part, frames);
image.parentElement.append(layer); // inside the stage, so menus and panels stay above it

let size = null; // the picture's size in pixels
let partUrl = null;

const percent = (value, whole) => `${(value / whole) * 100}%`;
function place(element, [x1, y1, x2, y2]) {
  Object.assign(element.style, { left: percent(x1, size.width), top: percent(y1, size.height),
    width: percent(x2 - x1, size.width), height: percent(y2 - y1, size.height) });
}

// The layer follows the picture on screen (zoom, window size) while it is shown.
function follow() {
  if (layer.hidden) return;
  const box = image.getBoundingClientRect();
  Object.assign(layer.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  fitCaptions(box.width, box.height);
  requestAnimationFrame(follow);
}

function frame({ box, score }, label) {
  const element = document.createElement("div");
  element.className = "ad-live-frame";
  place(element, box);
  // One caption, "face 0.82", centred over the frame; below it when the frame touches the top.
  const caption = Object.assign(document.createElement("span"), { className: "ad-live-caption" });
  caption.append(Object.assign(document.createElement("b"), { textContent: label }), ` ${score.toFixed(2)}`);
  caption.dataset.center = (box[0] + box[2]) / 2 / size.width;
  caption.dataset.top = box[1] / size.height;
  caption.dataset.bottom = box[3] / size.height;
  return [element, caption];
}

// Keeps every caption inside the picture: centred on its frame, moved in from the sides, below when there is no room above.
function fitCaptions(width, height) {
  for (const caption of frames.querySelectorAll(".ad-live-caption")) {
    const w = caption.offsetWidth, h = caption.offsetHeight, gap = 4;
    const x = Math.min(Math.max(Number(caption.dataset.center) * width - w / 2, gap), Math.max(gap, width - w - gap));
    const above = Number(caption.dataset.top) * height - h - gap;
    const y = above >= gap ? above : Math.min(Number(caption.dataset.bottom) * height + gap, height - h - gap);
    caption.style.transform = `translate(${x}px, ${y}px)`;
  }
}

// A message of ReComfyDetailer (nodes/adetailer/live.py).
export function onAdetailer(data) {
  if (data.step === "start") {
    size = { width: data.width, height: data.height };
    base.src = data.image;
    frames.replaceChildren(...data.boxes.flatMap(found => frame(found, data.label)));
    part.hidden = true;
    if (layer.hidden && !image.hidden) { layer.hidden = false; follow(); }
  } else if (data.step === "crop" && size) {
    place(part, data.region);
    part.hidden = true; // until its first preview arrives
  } else if (data.step === "update") {
    base.src = data.image;
    part.hidden = true;
  }
}

// A live preview of the sampler. While a pass runs it belongs to the part being repainted; returns true then.
export function takePreview(url) {
  if (layer.hidden || !size) return false;
  if (partUrl) URL.revokeObjectURL(partUrl);
  partUrl = url;
  part.src = url;
  part.hidden = false;
  return true;
}

export function stopLive() {
  layer.hidden = true;
  size = null;
  frames.replaceChildren();
  base.removeAttribute("src");
  if (partUrl) URL.revokeObjectURL(partUrl);
  partUrl = null;
}
