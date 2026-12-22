// The picture an i2i run starts from, and where it is put for ComfyUI.
// With the layer editor (js/editor/) it is the flattened layers and the selection as a mask;
// without it, the picture on screen.
import { t } from "../lang/index.js";

const image = document.getElementById("image");

// { image: Blob, mask: Blob | null, width, height }
async function fromScreen() {
  if (image.hidden || !image.naturalWidth) throw new Error(t("Немає картинки для i2i. Створи її або встав сюди."));
  const canvas = Object.assign(document.createElement("canvas"), { width: image.naturalWidth, height: image.naturalHeight });
  canvas.getContext("2d").drawImage(image, 0, 0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  return { image: blob, mask: null, width: canvas.width, height: canvas.height };
}

// `inpaint`: { auto, width, height } in inpaint mode, else null.
export async function getSource(inpaint = null) {
  const editor = await import("../editor/index.js").catch(() => null); // no layer editor yet: the picture on screen
  return await editor?.editorSource?.(inpaint) ?? fromScreen();
}

// The two files always have the same names: they replace each other and nothing piles up in ComfyUI's input folder.
async function upload(blob, name) {
  const form = new FormData();
  form.append("image", blob, name);
  form.append("type", "input");
  form.append("subfolder", "reComfyUI");
  form.append("overwrite", "true");
  const response = await fetch("/upload/image", { method: "POST", body: form });
  if (!response.ok) throw new Error(t("ComfyUI не прийняв картинку для i2i."));
  const answer = await response.json();
  return answer.subfolder ? `${answer.subfolder}/${answer.name}` : answer.name;
}

// Puts the source into ComfyUI. The file names go into the workflow.
export async function sendSource(source) {
  const file = await upload(source.image, "recomfy-i2i-source.png");
  const mask = source.mask ? await upload(source.mask, "recomfy-i2i-mask.png") : null;
  // Inpaint: the whole picture, for putting the redrawn region back into it.
  const full = source.full ? await upload(source.full, "recomfy-i2i-full.png") : null;
  return { file, mask, full };
}
