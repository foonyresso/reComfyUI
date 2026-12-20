// Text layers. A click with the text tool starts a new one there, a click on an existing text layer edits it.
// The text is typed into a see-through box over the picture; the layer under it shows the real result.
// Ctrl/Cmd+Enter, Escape or a click elsewhere finishes. An empty new text leaves no layer behind.
import { doc, activeLayer, insert, newLayer, nextName, record, changed, makeCanvas } from "../doc.js";
import { prefs } from "../prefs.js";
import { scale } from "../view.js";
import { t } from "../../lang/index.js";

const root = document.getElementById("editor");
const box = root.querySelector(".type");
let editing = null; // { layer, isNew }

const fontOf = text => `${text.bold ? "bold " : ""}${text.size}px ${text.font}`;

// Draws the text into the layer's own canvas, just big enough for it.
export function renderText(layer) {
  const text = layer.text;
  const probe = makeCanvas(1, 1).getContext("2d");
  probe.font = fontOf(text);
  const lines = text.value.split("\n");
  const lineHeight = Math.round(text.size * 1.2);
  const width = Math.ceil(Math.max(1, ...lines.map(line => probe.measureText(line).width))) + 4;
  const canvas = makeCanvas(width, lineHeight * lines.length);
  const ctx = canvas.getContext("2d");
  ctx.font = fontOf(text);
  ctx.fillStyle = text.color;
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => ctx.fillText(line, 2, lineHeight * (i + 0.5)));
  layer.canvas = canvas;
}

function placeBox() {
  if (!editing) return;
  const { layer } = editing;
  const k = scale();
  Object.assign(box.style, {
    left: `${layer.x * k}px`, top: `${layer.y * k}px`,
    font: fontOf({ ...layer.text, size: layer.text.size * k }), lineHeight: 1.2,
    minWidth: `${Math.max(40, layer.canvas.width * k + 20)}px`, height: `${layer.canvas.height * k + 4}px`,
  });
}
root.addEventListener("moved", placeBox);

function open(layer, isNew) {
  editing = { layer, isNew };
  box.hidden = false;
  box.value = layer.text.value;
  box.placeholder = t("Текст");
  placeBox();
  requestAnimationFrame(() => box.focus());
}

export function finishText() {
  if (!editing) return;
  const { layer, isNew } = editing;
  editing = null;
  box.hidden = true;
  if (!layer.text.value.trim() && isNew) {
    doc.layers.splice(doc.layers.indexOf(layer), 1);
    doc.active = doc.layers.at(-1)?.id ?? 0;
  }
  changed("layers");
}
export const isTyping = () => !!editing;

box.addEventListener("input", () => {
  if (!editing) return;
  editing.layer.text.value = box.value;
  renderText(editing.layer);
  placeBox();
  changed();
});
box.addEventListener("keydown", event => {
  event.stopPropagation(); // the editor's keys are not shortcuts while typing
  if (event.code === "Escape" || (event.code === "Enter" && (event.ctrlKey || event.metaKey))) {
    event.preventDefault();
    finishText();
  }
});
box.addEventListener("blur", finishText);

// Changes the font of the text layer being edited or chosen, when the options change.
export function restyle(layer = activeLayer()) {
  if (!layer || layer.kind !== "text") return;
  record();
  Object.assign(layer.text, { font: prefs.font, size: prefs.fontSize, bold: prefs.bold, color: prefs.color });
  renderText(layer);
  placeBox();
  changed();
}

// The topmost visible text layer under the point.
const textAt = p => doc.layers.findLast(l => l.kind === "text" && l.visible
  && p.x >= l.x && p.y >= l.y && p.x <= l.x + l.canvas.width && p.y <= l.y + l.canvas.height);

export const text = {
  down(p) {
    if (editing) return finishText();
    const found = textAt(p);
    record();
    if (found) {
      doc.active = found.id;
      changed("layers");
      return open(found, false);
    }
    const layer = newLayer({ kind: "text", name: nextName(t("Текст")),
      text: { value: "", font: prefs.font, size: prefs.fontSize, bold: prefs.bold, color: prefs.color } });
    renderText(layer);
    layer.x = Math.round(p.x);
    layer.y = Math.round(p.y - layer.canvas.height / 2);
    insert(layer);
    changed("layers");
    open(layer, true);
  },
  leave: finishText,
};
