// The "analysing" effect: green code rains over the picture for a moment. Canvas only, so it stays cheap.
const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF<>/{}[]=+*";
const CELL = 16;

export function animationsOn() {
  return !document.body.classList.contains("still") && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Draws over `rect` (a DOMRect on screen). Resolves after `ms`; `stop()` ends it early. The canvas is removed with fade().
export function scan(rect, ms = 1700) {
  const canvas = document.createElement("canvas");
  canvas.className = "scan";
  const scale = devicePixelRatio;
  canvas.width = Math.round(rect.width * scale);
  canvas.height = Math.round(rect.height * scale);
  Object.assign(canvas.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.font = `${CELL - 2}px monospace`;
  const columns = Math.ceil(rect.width / CELL);
  const drops = Array.from({ length: columns }, () => -Math.random() * rect.height / CELL);
  const started = performance.now();
  let frame = 0;
  let last = 0;

  const done = new Promise(resolve => {
    const tick = now => {
      const spent = now - started;
      // Trails fade by erasing, so the picture stays visible under the code.
      if (now - last > 40) {
        last = now;
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "rgb(0 0 0 / .14)";
        ctx.fillRect(0, 0, rect.width, rect.height);
        ctx.globalCompositeOperation = "source-over";
        for (let c = 0; c < columns; c++) {
          const y = drops[c] * CELL;
          if (y > 0) {
            ctx.fillStyle = "#d8ffe8";
            ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], c * CELL, y);
            ctx.fillStyle = "#4dff9a";
            ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], c * CELL, y - CELL);
          }
          drops[c] += 0.7 + (c % 5) * 0.12;
          if (drops[c] * CELL > rect.height + CELL * 6 && Math.random() > .96) drops[c] = -Math.random() * 8;
        }
        // A bright line sweeps down once, as if the picture is read.
        const line = Math.min(1, spent / ms) * rect.height;
        const glow = ctx.createLinearGradient(0, line - 24, 0, line);
        glow.addColorStop(0, "rgb(142 231 242 / 0)");
        glow.addColorStop(1, "rgb(142 231 242 / .55)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, line - 24, rect.width, 24);
      }
      if (spent >= ms) return resolve();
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
