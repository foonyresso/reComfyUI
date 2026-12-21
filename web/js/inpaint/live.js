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

