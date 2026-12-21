// While an inpaint run works, its previews belong to the region being redrawn: they are shown over the whole
// picture at the region's place (like an ADetailer pass), and #image keeps showing the whole picture.
const box = document.getElementById("inpaint-live");
const preview = box.querySelector("img");
const editor = document.getElementById("editor");
let region = null; // { crop, width, height } of the run in progress
let url = null;

// editorSource() announces the region when a run starts.
addEventListener("recomfy:inpaint-region", event => { region = event.detail; });

function place() {
  const r = editor.getBoundingClientRect(), { crop, width, height } = region;
  Object.assign(box.style, {
    left: `${r.left + crop.x / width * r.width}px`, top: `${r.top + crop.y / height * r.height}px`,
    width: `${crop.w / width * r.width}px`, height: `${crop.h / height * r.height}px` });
}

// A preview of the sampler; true when it was taken.
export function takeInpaintPreview(next) {
  if (!region) return false;
  place();
  if (url) URL.revokeObjectURL(url);
  url = next;
  preview.src = next;
  box.hidden = false;
  return true;
}

export function stopInpaint() {
  region = null;
  box.hidden = true;
  preview.removeAttribute("src");
  if (url) URL.revokeObjectURL(url);
  url = null;
}

addEventListener("recomfy:mode", stopInpaint);


// The frame of the area the run will redraw, over the whole picture, only while the base settings panel (where
// its size is written) is open and no run is drawing. It follows zoom and hand: placed again every frame.
const frame = document.getElementById("inpaint-frame");
const panel = document.getElementById("panel-base");
let plan = null;
const wanted = () => !!plan && !region && panel.classList.contains("open") && document.body.dataset.mode === "inpaint";
function follow() {
  frame.hidden = !wanted();
  if (!plan) return;
  const r = editor.getBoundingClientRect(), { crop, width, height } = plan;
  Object.assign(frame.style, {
    left: `${r.left + crop.x / width * r.width}px`, top: `${r.top + crop.y / height * r.height}px`,
    width: `${crop.w / width * r.width}px`, height: `${crop.h / height * r.height}px` });
  requestAnimationFrame(follow);
}
addEventListener("recomfy:inpaint-plan", event => {
  const was = plan;
  plan = event.detail;
  if (plan && !was) requestAnimationFrame(follow);
  if (!plan) frame.hidden = true;
});
