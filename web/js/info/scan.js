// The "analysing" effect, as in the film: a line reads the picture from top to bottom, and over what it has
// read the code rains. Each letter stays in its own place: a white head runs down a column, lights the letters in
// turn, and they fade behind it. Letters change now and then. Canvas only, so it stays cheap.
const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEFZTHSMY<>^=*+:.";
const W = 13; // the place of one letter
const H = 17;
const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

export function animationsOn() {
  return !document.body.classList.contains("still") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// The picture turned into a green hologram, made once: grey, dark, tinted, with its outlines glowing.
// Returns null where the browser cannot filter a canvas (Safari); the effect then just darkens the picture.
function hologram(source, width, height) {
  const make = () => Object.assign(document.createElement("canvas"), { width, height });
  const base = make();
  const ctx = base.getContext("2d");
  if (!("filter" in ctx) || !source?.complete || !source.naturalWidth) return null;
  ctx.filter = "grayscale(1) contrast(1.5) brightness(.3)";
  ctx.drawImage(source, 0, 0, width, height);
  ctx.filter = "none";
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "rgb(70 255 140)"; // the green tint
  ctx.fillRect(0, 0, width, height);
  // Outlines: the picture minus itself moved a pixel is what changes sharply, and that is an edge.
  const edges = make();
  const e = edges.getContext("2d");
  e.filter = "grayscale(1)";
  e.drawImage(source, 0, 0, width, height);
  e.globalCompositeOperation = "difference";
  e.drawImage(source, 1.5, 1.5, width, height);
  e.filter = "none";
  e.globalCompositeOperation = "multiply";
  e.fillStyle = "rgb(120 255 170)";
  e.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "lighter";
  ctx.filter = "brightness(3) blur(1.5px)"; // soft glow, then the sharp line on top of it
  ctx.drawImage(edges, 0, 0);
  ctx.filter = "brightness(1.6)";
  ctx.drawImage(edges, 0, 0);
  return base;
}

// Draws over `rect` (a DOMRect on screen); `source` is the picture, for the hologram.
// `done` resolves after `ms`; fade() removes the canvas softly, stop() at once.
export function scan(rect, ms = 1200, source = null) {
  const canvas = document.createElement("canvas");
  canvas.className = "scan";
  const scale = devicePixelRatio;
  canvas.width = Math.round(rect.width * scale);
  canvas.height = Math.round(rect.height * scale);
  Object.assign(canvas.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.font = `${H - 2}px monospace`;
  ctx.textBaseline = "top";
  const { width, height } = rect;
  const cols = Math.ceil(width / W), rows = Math.ceil(height / H);
  // Every column has its own stream: speed, length of the glowing tail, and where it is on its way (it starts mid-way).
  const letters = Array.from({ length: cols }, () => Array.from({ length: rows }, glyph));
  const streams = Array.from({ length: cols }, () => {
    const tail = 18 + Math.floor(Math.random() * 24);
    const cycle = rows + tail + Math.floor(Math.random() * rows * .6);
    return { speed: 9 + Math.random() * 14, tail, cycle, phase: Math.random() * cycle };
  });
  const holo = hologram(source, Math.round(rect.width), Math.round(rect.height));
  const started = performance.now();
  let frame = 0;
  let lastChange = 0;

  const draw = now => {
    const spent = now - started;
    const line = Math.min(1, spent / ms) * height;
    ctx.clearRect(0, 0, width, height);

    // Behind the line the picture becomes a hologram (or just dims, where it cannot), so the letters read on any picture.
    ctx.fillStyle = "rgb(0 6 2 / .72)";
    ctx.fillRect(0, 0, width, line);
    if (holo && line > 0) {
      ctx.globalAlpha = .6 + Math.random() * .08; // a light flicker
      ctx.drawImage(holo, 0, 0, holo.width, Math.min(holo.height, line), 0, 0, width, Math.min(height, line));
      ctx.globalAlpha = 1;
      // thin dark lines that slowly crawl down, and now and then a bright strip that jumps sideways
      ctx.fillStyle = "rgb(0 20 8 / .35)";
      for (let y = (spent / 40) % 3; y < line; y += 3) ctx.fillRect(0, y, width, 1);
      if (Math.random() < .12) {
        const y = Math.random() * line, h = 2 + Math.random() * 6, dx = (Math.random() - .5) * 14;
        ctx.drawImage(holo, 0, y, holo.width, h, dx, y, width, h);
      }
    }

    if (now - lastChange > 70) { // a few letters turn into others
      lastChange = now;
      for (let i = 0; i < cols * rows * .015; i++) letters[Math.floor(Math.random() * cols)][Math.floor(Math.random() * rows)] = glyph();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, line);
    ctx.clip();
    for (let i = 0; i < streams.length; i++) {
      const c = i, s = streams[i];
      const head = (s.phase + spent / 1000 * s.speed) % s.cycle; // the row of the white letter
      for (let age = 0; age < s.tail; age++) {
        const row = Math.floor(head) - age;
        if (row < 0 || row >= rows) continue;
        const k = 1 - age / s.tail; // 1 at the head, 0 at the end of the tail
        if (age === 0) ctx.fillStyle = "rgb(225 255 230)";
        else ctx.fillStyle = `rgb(${Math.round(20 * k)} ${Math.round(150 + 105 * k)} ${Math.round(40 + 70 * k)} / ${(0.3 + 0.7 * k ** 1.3).toFixed(2)})`;
        ctx.fillText(letters[c][row], c * W, row * H);
      }
    }
    ctx.restore();

    // The line itself: thin, green, with a light above it.
    const edge = Math.min(line, 50);
    const glow = ctx.createLinearGradient(0, line - edge, 0, line);
    glow.addColorStop(0, "rgb(60 255 140 / 0)");
    glow.addColorStop(1, "rgb(60 255 140 / .35)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, line - edge, width, edge);
    ctx.shadowColor = "rgb(80 255 150)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgb(200 255 220)";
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
