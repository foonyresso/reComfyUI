// Text records inside JPEG and WebP files, as { keyword: text } like parse.js's pngText.
// Looks in EXIF (UserComment, ImageDescription, ComfyUI's "prompt:{json}" tags), in JPEG comments and in XMP.
const ascii = bytes => new TextDecoder("latin1").decode(bytes);
const utf8 = bytes => new TextDecoder("utf-8").decode(bytes);

// The EXIF block is a TIFF file: byte order, then tables of tags.
function tiff(bytes, out) {
  if (bytes.length < 8) return;
  const little = bytes[0] === 0x49;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = at => view.getUint16(at, little);
  const u32 = at => view.getUint32(at, little);
  const strings = [];
  const walk = (at, depth) => {
    if (depth > 3 || at + 2 > bytes.length) return;
    for (let i = 0, n = u16(at); i < n; i++) {
      const entry = at + 2 + i * 12;
      if (entry + 12 > bytes.length) return;
      const tag = u16(entry), type = u16(entry + 2), count = u32(entry + 4);
      if (tag === 0x8769) { walk(u32(entry + 8), depth + 1); continue; }
      if (type !== 1 && type !== 2 && type !== 7) continue; // UserComment is UNDEFINED, but some writers use BYTE
      const start = count <= 4 ? entry + 8 : u32(entry + 8);
      if (start + count > bytes.length) continue;
      const data = bytes.subarray(start, start + count);
      if (tag === 0x9286) strings.push(["comment", userComment(data, little)]);
      else if (type === 2) strings.push(["text", utf8(data).replace(/\0+$/, "")]);
    }
  };
  walk(u32(4), 0);
  for (const [kind, text] of strings) {
    const tagged = text.match(/^(prompt|workflow|recomfy_time|recomfy):([\s\S]*)$/);
    if (tagged) out[tagged[1]] = tagged[2];
    else if (kind === "comment" || /Steps: /.test(text)) out.parameters ??= text;
  }
}

// UserComment starts with 8 bytes that name the encoding.
function userComment(data, little) {
  const kind = ascii(data.subarray(0, 8));
  const body = data.subarray(8);
  if (kind.startsWith("UNICODE")) {
    // A1111 writes UTF-16 in the byte order of the file; a leading BOM wins.
    const bom = body[0] === 0xff && body[1] === 0xfe ? "utf-16le" : body[0] === 0xfe && body[1] === 0xff ? "utf-16be" : null;
    return new TextDecoder(bom ?? (little ? "utf-16le" : "utf-16be")).decode(body).replace(/^\ufeff/, "").replace(/\0+$/, "");
  }
  return utf8(body).replace(/\0+$/, "");
}

// XMP is XML: the text of a description, if one is there.
function xmp(text, out) {
  const found = text.match(/<(?:exif:UserComment|dc:description)[^>]*>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/);
  if (found) out.parameters ??= found[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

function jpeg(bytes, out) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 2; at + 4 <= bytes.length;) {
    if (bytes[at] !== 0xff) { at++; continue; }
    const marker = bytes[at + 1];
    if (marker === 0xda || marker === 0xd9) break; // the picture itself starts
    if (marker === 0xff || (marker >= 0xd0 && marker <= 0xd8) || marker === 1) { at += marker === 0xff ? 1 : 2; continue; }
    const size = view.getUint16(at + 2);
    const data = bytes.subarray(at + 4, at + 2 + size);
    at += 2 + size;
    if (marker === 0xe1 && ascii(data.subarray(0, 6)) === "Exif\0\0") tiff(data.subarray(6), out);
    else if (marker === 0xe1 && ascii(data.subarray(0, 28)).startsWith("http://ns.adobe.com/xap/1.0/")) xmp(utf8(data.subarray(29)), out);
    else if (marker === 0xfe) out.parameters ??= utf8(data);
  }
}

function webp(bytes, out) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 12; at + 8 <= bytes.length;) {
    const type = ascii(bytes.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    const data = bytes.subarray(at + 8, at + 8 + size);
    at += 8 + size + (size & 1);
    if (type === "EXIF") tiff(ascii(data.subarray(0, 6)) === "Exif\0\0" ? data.subarray(6) : data, out);
    else if (type === "XMP ") xmp(utf8(data), out);
  }
}

export function exifText(buffer) {
  const bytes = new Uint8Array(buffer);
  const out = {};
  try {
    if (bytes[0] === 0xff && bytes[1] === 0xd8) jpeg(bytes, out);
    else if (ascii(bytes.subarray(0, 4)) === "RIFF" && ascii(bytes.subarray(8, 12)) === "WEBP") webp(bytes, out);
  } catch { /* a damaged file has no record */ }
  return out;
}
