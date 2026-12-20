// The "analysing" effect: small green code lights up in place (letters do not move) while a line reads it from top to bottom and leaves a green hologram behind it. Canvas only, so it stays cheap.
const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF<>/{}[]=+*";
const CELL = 14;
const DENSITY = 0.2; // the share of places that carry a letter
const lines = 3; // a dark line every few pixels, as on a hologram
const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

export function animationsOn() {
  return !document.body.classList.contains("still") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Draws over `rect` (a DOMRect on screen). `done` resolves after `ms`; fade() removes the canvas softly, stop() at once.
export function scan(rect, ms = 1200) {
  const canvas = document.createElement("canvas");
  canvas.className = "scan";
  const scale = devicePixelRatio;
  canvas.width = Math.round(rect.width * scale);
  canvas.height = Math.round(rect.height * scale);
  Object.assign(canvas.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.font = `bold ${CELL - 2}px monospace`;
  ctx.textBaseline = "top";
  const { width, height } = rect;
  // Letters stand still. Each lights up where the line has been, and now and then turns into another letter.
  const cells = [];
  const cols = Math.ceil(width / CELL), rows = Math.ceil(height / CELL);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (Math.random() < DENSITY) cells.push({ x: c * CELL, y: r * CELL, letter: glyph(), flash: 0, change: 0, off: 0, ready: false });
  const started = performance.now();
  let frame = 0;

  const draw = now => {
    const spent = now - started;
    const line = Math.min(1, spent / ms) * height;
    ctx.clearRect(0, 0, width, height);

    // Behind the line the picture is darkened, as a Matrix screen is, with a green light at the line.
    ctx.fillStyle = "rgb(0 14 5 / .62)";
    ctx.fillRect(0, 0, width, line);
    const edge = Math.min(line, 90);
    const glow = ctx.createLinearGradient(0, line - edge, 0, line);
    glow.addColorStop(0, "rgb(60 255 140 / 0)");
    glow.addColorStop(1, "rgb(60 255 140 / .45)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, line - edge, width, edge);
    ctx.fillStyle = "rgb(0 20 8 / .3)";
    for (let y = 0; y < line; y += lines) ctx.fillRect(0, y, width, 1);

    // The code runs only over what the line has already read.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, line);
    ctx.clip();
    ctx.shadowColor = "rgb(0 255 100)"; // the letters glow on the dark picture
    ctx.shadowBlur = 6;
    for (const cell of cells) {
      if (cell.y > line) continue;
      if (!cell.ready) { // first light a moment after the line passes
        cell.ready = true;
        cell.flash = now + Math.random() * 250;
        cell.change = cell.flash + 200 + Math.random() * 900;
      }
      if (now < cell.flash) continue;
      if (now >= cell.change) {
        cell.letter = glyph();
        cell.flash = now;
        cell.change = now + 200 + Math.random() * 1000;
        // some places go dark for a while, so the picture keeps flickering
        cell.off = Math.random() < .25 ? now + 150 + Math.random() * 500 : 0;
      }
      if (now < cell.off) continue;
      const fresh = Math.max(0, 1 - (now - cell.flash) / 350); // just changed: white, then green
      ctx.fillStyle = fresh > .4 ? `rgb(235 255 240 / ${.7 + fresh * .3})` : `rgb(50 255 120 / ${(.7 + fresh * .3).toFixed(2)})`;
      ctx.fillText(cell.letter, cell.x, cell.y);
    }
    ctx.restore();

    // The line itself: thin and bright.
    ctx.shadowColor = "rgb(130 255 170)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgb(220 255 230)";
    ctx.fillRect(0, Math.max(0, line - 1), width, 2);
    ctx.shadowBlur = 0;
  };

  const done = new Promise(resolve => {
    const tick = now => {
      draw(now);
      if (now - started >= ms) return resolve();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });

  return {
    done,
    stop() { cancelAnimationFrame(frame); canvas.remove(); },
    fade() {
      cancelAnimationFrame(frame);
      canvas.classList.add("fade");
      setTimeout(() => canvas.remove(), 400);
    },
  };
}
