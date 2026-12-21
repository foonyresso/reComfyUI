// The layer editor of i2i mode: layers like Photoshop's over the picture on screen, with brush, eraser,
// selection, text, layer masks and adjustment layers. In t2i it is hidden and the picture is shown as usual.
//
// For i2i (js/img2img/source.js): editorSource() gives the flattened layers and the selection as a mask.
// Every finished picture shown in #image while in i2i (a result, a dropped or pasted file) becomes a new layer.
import { doc, events, changed, load, record, forgetHistory, newLayer, nextName, makeCanvas, canUndo, canRedo } from "./doc.js";
import { addPicture } from "./actions.js";
import { flatten } from "./render.js";
import { start, stop, useTool } from "./view.js";
import { renderText, finishText } from "./tools/text.js";
import { showOptions } from "./options.js";
import { pastePicture, pasteOwn } from "./clipboard.js";
import { region, grow } from "../inpaint/region.js";
import { inpaintMask, syncInpaint, inpaintMode } from "./maskLayer.js";
import { editorActive } from "./keys.js";
import { save, restore } from "./store.js";
import { setHistory } from "../toolbar.js";
import { t } from "../lang/index.js";
import "./layers.js";
import "./rail.js";
import "./props.js";
import "./adjustments.js";
import "./confirm.js";

const root = document.getElementById("editor");
const side = document.getElementById("editor-side");
const image = document.getElementById("image");
let ready = false;
let pendingMask = null; // the selection an i2i run was sent with; its result is shown only there

const toBlob = canvas => new Promise(resolve => canvas.toBlob(resolve, "image/png"));
const inI2i = () => document.body.dataset.mode !== "t2i"; // i2i and inpaint both edit layers

// `inpaint`: { auto, width, height } in inpaint mode: the picture and the mask are cut to the region the run works on.
export async function editorSource(inpaint = null) {
  finishText();
  if (!doc.width || !doc.layers.length) return null;
  let mask = null;
  pendingMask = null;
  if (inpaintMode()) {
    // Inpaint: only what the inpaint layer covers is redrawn (the selection only limits where the brush paints).
    const feather = Math.max(0, Math.min(256, Number(inpaint?.feather ?? 32)));
    const painted = inpaintMask(feather);
    if (!painted) throw new Error(t("Зафарбуй кісточкою те, що треба перемалювати"));
    const { crop, width, height } = region(grow(painted.box, feather, doc), doc, inpaint ?? {});
    dispatchEvent(new CustomEvent("recomfy:inpaint-region", { detail: { crop, width: doc.width, height: doc.height } }));
    const piece = canvas => {
      const cut = Object.assign(document.createElement("canvas"), { width: crop.w, height: crop.h });
      cut.getContext("2d").drawImage(canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
      return cut;
    };
    pendingMask = { canvas: painted.canvas, width: doc.width, height: doc.height, crop, gen: { width, height } };
    return { image: await toBlob(piece(flatten())), mask: await toBlob(piece(painted.white)), width: crop.w, height: crop.h,
      gen: { width, height } };
  } else if (doc.selection) {
    const canvas = makeCanvas();
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(doc.selection, 0, 0);
    mask = await toBlob(canvas);
    pendingMask = { canvas: doc.selection, width: doc.width, height: doc.height };
  }
  return { image: await toBlob(flatten()), mask, width: doc.width, height: doc.height };
}

// All layers scaled to a new size of the picture, for a result that came back bigger or smaller.
function resize(width, height) {
  const kx = width / doc.width, ky = height / doc.height;
  const scaled = (canvas, w = canvas.width * kx, h = canvas.height * ky) => {
    const next = makeCanvas(Math.round(w), Math.round(h));
    const ctx = next.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, next.width, next.height);
    return next;
  };
  for (const layer of doc.layers) {
    layer.x = Math.round(layer.x * kx);
    layer.y = Math.round(layer.y * ky);
    if (layer.mask) layer.mask = scaled(layer.mask, width, height);
    if (layer.kind === "text") {
      layer.text.size = Math.max(1, Math.round(layer.text.size * kx));
      renderText(layer);
    } else if (layer.kind === "pixel") layer.canvas = scaled(layer.canvas);
  }
  if (doc.selection) doc.selection = scaled(doc.selection, width, height);
  doc.width = width;
  doc.height = height;
}

// The finished picture in #image, as a new layer on top (or the first layer of a new picture).
async function takeScreen() {
  const src = image.currentSrc || image.src;
  if (!ready || !inI2i() || image.hidden || !image.naturalWidth || image.dataset.size || doc.seen.includes(src)) return;
  doc.seen = [...doc.seen.slice(-40), src];
  const canvas = makeCanvas(image.naturalWidth, image.naturalHeight);
  canvas.getContext("2d").drawImage(image, 0, 0);
  if (!doc.layers.length) {
    load({ width: canvas.width, height: canvas.height, seen: doc.seen,
      layers: [newLayer({ name: t("Фон"), canvas })] });
    doc.active = doc.layers[0].id;
    syncInpaint();
    return;
  }
  // A dropped or pasted file keeps its own size, in the middle; a result may change the size of the picture.
  if (src.startsWith("blob:")) return addPicture(canvas, nextName(t("Картинка")));
  record();
  const run = pendingMask;
  // An inpaint run came back as the region only: it goes on its place, shown through the painted mask.
  if (run?.crop && run.width === doc.width && run.height === doc.height
    && canvas.width === run.gen.width && canvas.height === run.gen.height) {
    pendingMask = null;
    lastResult = src;
    const piece = makeCanvas(run.crop.w, run.crop.h);
    const ctx = piece.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, piece.width, piece.height);
    const layer = newLayer({ name: nextName(t("Генерація")), canvas: piece, x: run.crop.x, y: run.crop.y, mask: run.canvas });
    doc.layers.push(layer);
    doc.active = layer.id;
    doc.editMask = false;
    syncInpaint();
    return showWhole();
  }
  const mask = pendingMask && pendingMask.width === canvas.width && pendingMask.height === canvas.height ? pendingMask.canvas : null;
  pendingMask = null;
  if (canvas.width !== doc.width || canvas.height !== doc.height) resize(canvas.width, canvas.height);
  const layer = newLayer({ name: nextName(t("Генерація")),
    canvas, mask });
  doc.layers.push(layer);
  doc.active = layer.id;
  doc.editMask = false;
  syncInpaint();
}

// #image shows the whole picture (the layers put together), never only the region an inpaint run redrew:
// the editor and the toolbar size themselves by it.
let wholeUrl = null;
let lastResult = null; // the file of the last generation, which carries its metadata
async function showWhole() {
  const blob = await toBlob(flatten());
  const url = URL.createObjectURL(blob);
  doc.seen = [...doc.seen.slice(-40), url];
  image.dataset.size = "";
  // The whole picture has no metadata of its own: the info card reads the last result's file.
  image.dataset.meta = lastResult ?? "";
  image.src = url;
  if (wholeUrl) URL.revokeObjectURL(wholeUrl);
  wholeUrl = url;
}

// While a picture is being made its previews show in #image, so the editor steps aside until it is done.
image.addEventListener("load", () => {
  root.classList.toggle("previewing", !!image.dataset.size);
  takeScreen();
});

function setMode(mode) {
  const on = mode !== "t2i";
  root.hidden = side.hidden = !on;
  syncInpaint();
  if (on) {
    start();
    takeScreen();
  } else {
    finishText();
    stop();
  }
}

addEventListener("recomfy:mode", event => setMode(event.detail));
addEventListener("recomfy:tool", event => {
  useTool(event.detail);
  showOptions(event.detail);
});
useTool(document.body.dataset.tool);
showOptions(document.body.dataset.tool);

// Ctrl/Cmd+V in i2i: a picture becomes a layer instead of replacing the image. Text still goes to the prompt.
addEventListener("paste", event => {
  if (!inI2i() || !editorActive()) return;
  const file = [...event.clipboardData.files].find(f => f.type.startsWith("image/"));
  if (!doc.layers.length) return; // the first picture goes through #image and becomes the background
  if (file) {
    event.preventDefault();
    event.stopImmediatePropagation();
    pastePicture(file);
  } else if (!event.clipboardData.getData("text/plain") && pasteOwn()) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);

events.addEventListener("history", () => setHistory(canUndo(), canRedo()));

// Saved a second after the last change; a stroke in progress is not a change yet.
let timer = 0;
events.addEventListener("change", event => {
  if (event.detail === "stroke" || !ready) return;
  clearTimeout(timer);
  timer = setTimeout(() => save().catch(() => {}), 1000);
  setHistory(canUndo(), canRedo());
});

// After the last session's layers are back, a new picture on screen may join them.
restore().catch(() => null).then(state => {
  if (state) load(state);
  else changed("all");
  forgetHistory();
  ready = true;
  syncInpaint();
  // A reload may bring back a region only (the last result of an inpaint run) over the whole picture's layers.
  const src = image.currentSrc || image.src;
  if (inI2i() && doc.layers.length && !image.hidden && image.naturalWidth && !image.dataset.size && doc.seen.includes(src)
    && (image.naturalWidth !== doc.width || image.naturalHeight !== doc.height)) {
    lastResult = src;
    showWhole();
  }
  if (inI2i()) takeScreen();
});
