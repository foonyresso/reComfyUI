// Alt+click with the brush or the text tool (view.js): takes the colour of the picture as it looks (all visible
// layers) under the pointer. The colour field's own browser dialog has an eyedropper for the whole screen.
import { doc } from "../doc.js";
import { sample } from "../view.js";
import { setColour } from "../palette.js";

export function pick(p) {
  if (p.x < 0 || p.y < 0 || p.x >= doc.width || p.y >= doc.height) return;
  setColour(sample(p.x, p.y));
}
