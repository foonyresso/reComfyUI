// Reads what the user typed for an axis into a list of values. Pure functions.
// Lists are separated by commas; a value with a comma in it is put in "quotes".
// Numbers also take ranges: 1-5, 1-10 (+3), 10-4 (-2), and "count" ranges: 0-1 [5] (five values, evenly spaced).

export const MAX_VALUES = 500;
const NUM = String.raw`[+-]?\s*(?:\d+\.?\d*|\.\d+)`;
const RANGE = new RegExp(String.raw`^(${NUM})\s*-\s*(${NUM})(?:\s*\(\s*([+-]?\s*(?:\d+\.?\d*|\.\d+))\s*\))?$`);
const COUNT = new RegExp(String.raw`^(${NUM})\s*-\s*(${NUM})\s*\[\s*(\d+)\s*\]$`);
const num = text => Number(text.replace(/\s+/g, ""));

// "a, b, "c, d"" -> ["a", "b", "c, d"]. A doubled quote inside quotes is one quote.
export function splitList(text) {
  const parts = [];
  let current = "", quoted = false, wasQuoted = false;
  const push = () => { const v = wasQuoted ? current : current.trim(); if (v !== "" || wasQuoted) parts.push(v); current = ""; wasQuoted = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { current += '"'; i++; }
      else if (c === '"') quoted = false;
      else current += c;
    } else if (c === '"' && current.trim() === "") { quoted = true; wasQuoted = true; current = ""; }
    else if (c === ",") push();
    else current += c;
  }
  push();
  return parts;
}

// The opposite: a list of names for the text field. Names with commas or quotes are quoted.
export const joinList = values => values.map(v => /[",]/.test(v) || v !== v.trim() ? `"${v.replaceAll('"', '""')}"` : v).join(", ");

// Round to 6 digits, so that 0.1 + 0.2 shows as 0.3.
const clean = n => Number(n.toFixed(6));

// A range of numbers; the end is included. Returns an array, or a string with what is wrong.
function range(start, end, step, integer) {
  if (!step) return "step";
  if ((end - start) * step < 0) step = -step; // "10-4 (+2)" means downwards
  const list = [];
  for (let k = 0; ; k++) {
    const value = start + k * step;
    if (step > 0 ? value > end + 1e-9 : value < end - 1e-9) break;
    list.push(integer ? Math.round(value) : clean(value));
    if (list.length > MAX_VALUES) return "many";
  }
  return list;
}

function spread(start, end, count, integer) {
  if (count < 1 || count > MAX_VALUES) return count < 1 ? "count" : "many";
  const list = Array.from({ length: count }, (_, k) => count === 1 ? start : start + (end - start) * k / (count - 1));
  return list.map(v => integer ? Math.round(v) : clean(v));
}

// type: "int" | "float" | "text". Returns { values } or { error: "<what>", at: "<the piece>" }.
export function parseNumbers(text, type) {
  const integer = type === "int";
  const values = [];
  for (const piece of splitList(text)) {
    let found;
    let m = piece.match(COUNT);
    if (m) found = spread(num(m[1]), num(m[2]), Number(m[3]), integer);
    else if ((m = piece.match(RANGE))) {
      const [start, end] = [num(m[1]), num(m[2])];
      const step = m[3] === undefined ? (end >= start ? 1 : -1) : num(m[3]);
      if (integer && (!Number.isInteger(start) || !Number.isInteger(end) || !Number.isInteger(step))) return { error: "whole", at: piece };
      found = range(start, end, step, integer);
    } else if (/^[+-]?\s*(?:\d+\.?\d*|\.\d+)$/.test(piece)) {
      const v = num(piece);
      if (integer && !Number.isInteger(v)) return { error: "whole", at: piece };
      found = [v];
    } else return { error: "number", at: piece };
    if (typeof found === "string") return { error: found, at: piece };
    values.push(...found);
    if (values.length > MAX_VALUES) return { error: "many", at: piece };
  }
  return { values };
}

function permutations(list) {
  if (list.length <= 1) return [list];
  return list.flatMap((item, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map(rest => [item, ...rest]));
}

// type: "int" | "float" | "text" | "order". "order" turns the list into every order of it (each value is an array).
export function parseValues(text, type) {
  if (type === "int" || type === "float") return parseNumbers(text, type);
  const list = splitList(text);
  if (type !== "order") return { values: list };
  if (list.length > 6) return { error: "tokens", at: "" }; // 7 words are already 5040 pictures
  return { values: list.length ? permutations(list) : [] };
}
