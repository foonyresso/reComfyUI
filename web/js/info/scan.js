// The "analysing" effect: small green code rains over the picture while a line reads it from top to bottom and leaves a blue hologram behind it. Canvas only, so it stays cheap.
const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF<>/{}[]=+*";
const CELL = 9;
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
  ctx.font = `${CELL}px monospace`;
  ctx.textBaseline = "top";
  const { width, height } = rect;
  // Each column: where it starts, how fast it falls, how long its tail is, and its own letters.
  // Two streams in every column, so the code is dense.
  const columns = Array.from({ length: Math.ceil(width / CELL) * 2 }, (_, i) => {
    const tail = 12 + Math.floor(Math.random() * 16);
    return { x: (i >> 1) * CELL, offset: Math.random() * (height + tail * CELL), speed: 180 + Math.random() * 260, tail,
      letters: Array.from({ length: tail }, glyph) };
  });
  const started = performance.now();
  let frame = 0;
  let lastShuffle = 0;

  const draw = now => {
    const spent = now - started;
    const line = Math.min(1, spent / ms) * height;
    ctx.clearRect(0, 0, width, height);

    // Behind the line: a blue glow that is strongest at the line and fades upwards, thin dark lines across it.
    const glow = ctx.createLinearGradient(0, 0, 0, line);
    glow.addColorStop(0, "rgb(10 40 140 / .30)");
    glow.addColorStop(.75, "rgb(30 100 220 / .45)");
    glow.addColorStop(1, "rgb(130 230 255 / .7)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, line);
    ctx.fillStyle = "rgb(0 8 40 / .38)";
    for (let y = 0; y < line; y += lines) ctx.fillRect(0, y, width, 1);

    // The code: the first letter is the brightest, the next ones are dimmer and fade out.
    if (now - lastShuffle > 90) {
      lastShuffle = now;
      for (const column of columns) column.letters[Math.floor(Math.random() * column.tail)] = glyph();
    }
    // The code runs only over what the line has already read.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, line);
    ctx.clip();
    ctx.shadowColor = "rgb(0 40 25 / .9)"; // a dark halo, so the code reads on a light picture too
    ctx.shadowBlur = 4;
    for (const column of columns) {
      const cycle = height + column.tail * CELL;
      const head = (column.offset + spent / 1000 * column.speed) % cycle;
      for (let k = 0; k < column.tail; k++) {
        const y = head - k * CELL;
        if (y < -CELL || y > height) continue;
        if (k === 0) ctx.fillStyle = "rgb(235 255 240)";
        else ctx.fillStyle = `rgb(70 255 150 / ${(1 - k / column.tail) ** 1.1})`;
        ctx.fillText(column.letters[k], column.x, y);
      }
    }
    ctx.restore();

    // The line itself: thin and bright.
    ctx.shadowColor = "rgb(140 235 255)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgb(210 250 255)";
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
