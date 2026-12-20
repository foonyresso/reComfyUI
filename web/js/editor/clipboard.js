// Copy, cut and paste. A copy goes to the system clipboard as PNG (so other programs get it too) and is kept here;
// a paste of a picture of the same size as our copy lands where it was copied from, any other picture in the middle.
import { doc, activeLayer } from "./doc.js";
import { selectedPixels, clearSelected, addPicture } from "./actions.js";

let clip = null; // { canvas, x, y }

export function copy(merged = false) {
  const part = selectedPixels(activeLayer(), merged);
  if (!part) return false;
  clip = part;
  try {
    const blob = new Promise(resolve => part.canvas.toBlob(resolve, "image/png"));
    navigator.clipboard?.write?.([new ClipboardItem({ "image/png": blob })]).catch(() => {});
  } catch { /* the page is not on a secure address: the copy stays inside the editor */ }
  return true;
}

export function cut() {
  if (!doc.selection || !copy()) return;
  clearSelected();
}

// A picture from the clipboard or a file as a new layer above the active one.
export async function pastePicture(blob) {
  const picture = await createImageBitmap(blob);
  const ours = clip && clip.canvas.width === picture.width && clip.canvas.height === picture.height;
  addPicture(picture, undefined, ours ? clip : null);
}

export function pasteOwn() {
  if (!clip) return false;
  addPicture(clip.canvas, undefined, clip);
  return true;
}

