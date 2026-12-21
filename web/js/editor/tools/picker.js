// The eyedropper (I): takes the colour of the picture as it looks (all visible layers) under the pointer.
// With the brush or the text tool, Alt+click does the same (view.js).
import { doc } from "../doc.js";
import { sample } from "../view.js";
import { setColour } from "../palette.js";

export function pick(p) {
  if (p.x < 0 || p.y < 0 || p.x >= doc.width || p.y >= doc.height) return;
  setColour(sample(p.x, p.y));
}

export const picker = { down: pick, move: pick };
