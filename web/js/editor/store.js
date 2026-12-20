// Keeps the layers in the browser's IndexedDB, so a reload, a restart or a reboot loses nothing.
// The pictures are PNG files there; only the ones that changed are encoded again.
import { doc } from "./doc.js";

const encoded = new WeakMap();
let database = null;

function open() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("recomfy-editor", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("doc");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const png = canvas => {
  if (!canvas) return null;
  if (!encoded.has(canvas)) encoded.set(canvas, new Promise(resolve => canvas.toBlob(resolve, "image/png")));
  return encoded.get(canvas);
};

async function decode(blob) {
  if (!blob) return null;
  const picture = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = picture.width;
  canvas.height = picture.height;
  canvas.getContext("2d").drawImage(picture, 0, 0);
  encoded.set(canvas, Promise.resolve(blob));
  return canvas;
}

async function put(value) {
  const db = await open();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction("doc", "readwrite");
    transaction.objectStore("doc").put(value, "current");
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function save() {
  const layers = await Promise.all(doc.layers.map(async layer => ({
    ...layer, canvas: await png(layer.canvas), mask: await png(layer.mask) })));
  await put({ width: doc.width, height: doc.height, active: doc.active, seen: doc.seen, layers,
    selection: await png(doc.selection) });
}

export async function restore() {
  const db = await open();
  const saved = await new Promise((resolve, reject) => {
    const request = db.transaction("doc").objectStore("doc").get("current");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (!saved?.layers) return null;
  const layers = await Promise.all(saved.layers.map(async layer => ({
    ...layer, canvas: await decode(layer.canvas), mask: await decode(layer.mask) })));
  return { ...saved, layers, selection: await decode(saved.selection) };
}
