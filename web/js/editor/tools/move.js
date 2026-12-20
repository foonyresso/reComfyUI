// Moves the active layer (its pixels or text; the mask stays where it is). Arrow keys nudge it, see keys.js.
import { activeLayer, record, changed } from "../doc.js";

let drag = null;

export function nudge(dx, dy) {
  const layer = activeLayer();
  if (!layer || layer.kind === "adjust") return;
  record();
  layer.x += dx;
  layer.y += dy;
  changed();
}

export const move = {
  down(p) {
    const layer = activeLayer();
    if (!layer || layer.kind === "adjust") return;
    drag = { layer, from: p, x: layer.x, y: layer.y, recorded: false };
  },
  move(p) {
    if (!drag) return;
    if (!drag.recorded) { record(); drag.recorded = true; }
    drag.layer.x = drag.x + Math.round(p.x - drag.from.x);
    drag.layer.y = drag.y + Math.round(p.y - drag.from.y);
    changed();
  },
  up() { drag = null; },
  leave() { drag = null; },
};
