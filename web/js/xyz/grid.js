// Draws the plot: the pictures in a grid with the legend (the labels of the columns, rows and Z sheets).
// Pictures are loaded one at a time while they are drawn, so a big plot does not need them all in memory.

const MAX_SIDE = 16000, MAX_AREA = 120e6; // what a canvas can safely be

function load(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(url));
    image.src = url;
  });
}

// Words are kept whole when they fit; a longer word is cut where the line ends.
function wrap(ctx, text, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = word;
    while (ctx.measureText(line).width > width && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > width) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

// sheets: [z][y][x] of picture addresses (null for one that was not made).
// names: { x: [..], y: [..], z: [..] } the labels; an empty array for an axis that is not used.
// Returns a canvas.
export async function drawPlot(sheets, names, { legend = true, margin = 0 } = {}) {
  const probe = document.createElement("canvas").getContext("2d");
  const nz = sheets.length, ny = sheets[0].length, nx = sheets[0][0].length;
  // The size of a cell is the largest picture; pictures of other sizes sit in the middle of theirs.
  let cw = 0, ch = 0;
  const sizes = new Map();
  for (const sheet of sheets) for (const row of sheet) for (const url of row) {
    if (!url) continue;
    const image = await load(url);
    cw = Math.max(cw, image.naturalWidth);
    ch = Math.max(ch, image.naturalHeight);
    sizes.set(url, [image.naturalWidth, image.naturalHeight]);
  }
  if (!cw) throw new Error("no pictures");
  const font = Math.round(Math.min(72, Math.max(14, (cw + ch) / 40)));
  const lineHeight = Math.round(font * 1.3), pad = Math.round(font * 0.6);
  probe.font = `${font}px sans-serif`;
  const hasX = legend && names.x.length > 0, hasY = legend && names.y.length > 0, hasZ = legend && names.z.length > 0;

  // Column titles are as high as the longest; row titles are as wide as the longest, up to 60% of a cell.
  const columnLines = hasX ? names.x.map(text => wrap(probe, text, cw - pad)) : [];
  const head = hasX ? Math.max(...columnLines.map(l => l.length)) * lineHeight + pad * 2 : 0;
  const side = hasY ? Math.round(Math.min(cw * 0.6, Math.max(...names.y.map(text => probe.measureText(text).width)) + pad * 2)) : 0;
  const rowLines = hasY ? names.y.map(text => wrap(probe, text, side - pad * 2)) : [];
  const sheetTitle = hasZ ? lineHeight + pad * 2 : 0;
  const sheetWidth = side + nx * cw + (nx - 1) * margin;
  const gap = Math.max(margin, pad * 2);
  const width = nz * sheetWidth + (nz - 1) * gap;
  const height = sheetTitle + head + ny * ch + (ny - 1) * margin;

  const scale = Math.min(1, MAX_SIDE / width, MAX_SIDE / height, Math.sqrt(MAX_AREA / (width * height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#111";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.imageSmoothingQuality = "high";
  const text = (lines, centerX, top, heightOfBox, weight = "") => {
    ctx.font = `${weight} ${font}px sans-serif`;
    const start = top + (heightOfBox - lines.length * lineHeight) / 2;
    lines.forEach((line, i) => ctx.fillText(line, centerX, start + (i + 0.5) * lineHeight));
  };

  for (let z = 0; z < nz; z++) {
    const left = z * (sheetWidth + gap);
    if (hasZ) text([names.z[z]], left + sheetWidth / 2, 0, sheetTitle, "bold");
    for (let x = 0; hasX && x < nx; x++) text(columnLines[x], left + side + x * (cw + margin) + cw / 2, sheetTitle, head);
    for (let y = 0; y < ny; y++) {
      const top = sheetTitle + head + y * (ch + margin);
      if (hasY) text(rowLines[y], left + side / 2, top, ch);
      for (let x = 0; x < nx; x++) {
        const url = sheets[z][y][x];
        if (!url) continue;
        const [w, h] = sizes.get(url);
        ctx.drawImage(await load(url), left + side + x * (cw + margin) + (cw - w) / 2, top + (ch - h) / 2, w, h);
      }
    }
  }
  return canvas;
}

export const toBlob = (canvas, type, quality) => new Promise((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("canvas")), type, quality));
