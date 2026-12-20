// The copy button under the image: the shown picture goes to the clipboard, ready to paste into other programs.
// The clipboard takes PNG only, so a WebP or JPEG is redrawn first.
const button = document.getElementById("copy");
const DONE_MS = 1200;

async function png(url) {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("png")), "image/png"));
}

button.addEventListener("click", async event => {
  event.preventDefault();
  if (!button.href) return;
  try {
    // The promise goes in as it is, so the browser keeps the click's permission while the picture is redrawn.
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png(button.href) })]);
  } catch { return; }
  button.dataset.done = "";
  setTimeout(() => delete button.dataset.done, DONE_MS);
});
