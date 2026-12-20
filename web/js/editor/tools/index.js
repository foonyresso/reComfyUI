// The editor's tools by the name of their toolbar button.
import { brush, eraser } from "./brush.js";
import { marquee, lasso } from "./select.js";
import { move } from "./move.js";
import { text } from "./text.js";

export const tools = { pointer: move, marquee, lasso, brush, eraser, text };
