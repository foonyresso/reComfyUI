// The ⓘ button: scans the picture on screen, then a card with its record grows out of the code.
import { readMeta } from "./parse.js";
import { createPanel } from "./panel.js";
import { scan, animationsOn } from "./scan.js";
import { sendToGenerator } from "./send.js";

const image = document.getElementById("image");
const button = document.getElementById("info");
let open = null; // { effect, card, token }

export function closeInfo() {
  if (!open) return;
  open.token.cancelled = true;
  open.effect?.stop();
  open.card?.remove();
  open = null;
  button.setAttribute("aria-pressed", false);
}

async function metaOf(src) {
  try {
    // Fresh from the disk: the browser may hold the copy from before the generation time was written into the file.
    const response = await fetch(src, { cache: "no-store" });
    return await readMeta(await response.arrayBuffer());
  } catch { return null; }
}

// The card sits on the picture, or on the middle of it when the picture is small.
function place(card, rect) {
  const width = Math.min(760, Math.max(rect.width - 24, 560), innerWidth - 24);
  const height = Math.min(Math.max(rect.height - 24, 360), innerHeight - 24);
  const left = Math.min(Math.max(12, rect.left + (rect.width - width) / 2), innerWidth - width - 12);
  const top = Math.min(Math.max(12, rect.top + (rect.height - height) / 2), innerHeight - height - 12);
  Object.assign(card.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
}

async function show() {
  if (image.hidden || !image.currentSrc) return;
  const rect = image.getBoundingClientRect();
  const token = { cancelled: false };
  const effect = animationsOn() ? scan(rect, undefined, image) : null;
  open = { effect, card: null, token };
  button.setAttribute("aria-pressed", true);
  const [meta] = await Promise.all([metaOf(image.currentSrc), effect?.done]);
  if (token.cancelled) return;
  const card = createPanel(meta, { onClose: closeInfo, onSend: (data, whole) => { sendToGenerator(data); if (whole) closeInfo(); } });
  card.classList.add("floating");
  document.body.append(card);
  place(card, rect);
  effect?.fade();
  open.effect = null;
  open.card = card;
}

button.addEventListener("click", () => (open ? closeInfo() : show()));
addEventListener("keydown", event => { if (event.code === "Escape") closeInfo(); });
addEventListener("resize", closeInfo);
