// Prompt weights, A1111 style: (text:1.1). Pure functions, so they are easy to test.

const STEP = 0.1;
const round = value => Math.round(value * 10) / 10;
const number = value => String(round(value));

// Grows the selection to the tag under the caret when nothing is selected: from comma to comma.
export function tagAround(text, start, end) {
  if (start !== end) return [start, end];
  let from = start;
  let to = end;
  while (from > 0 && !/[,\n]/.test(text[from - 1])) from--;
  while (to < text.length && !/[,\n]/.test(text[to])) to++;
  while (from < to && /\s/.test(text[from])) from++;
  while (to > from && /\s/.test(text[to - 1])) to--;
  return [from, to];
}

// Returns { text, start, end } with the weight of the selection changed by one step, or null.
export function changeWeight(text, start, end, direction) {
  [start, end] = tagAround(text, start, end);
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (start === end) return null;
  let weight = 1;
  let inner = [start, end];
  let outer = [start, end];
  const selected = text.slice(start, end);
  const own = /^\((.*):(\d*\.?\d+)\)$/s.exec(selected);
  const after = /^:(\d*\.?\d+)\)/.exec(text.slice(end));
  if (own) {
    weight = Number(own[2]);
    inner = [start + 1, end - own[2].length - 2];
  } else if (after && text[start - 1] === "(") {
    weight = Number(after[1]);
    outer = [start - 1, end + after[0].length];
  }
  const next = Math.max(0, round(weight + direction * STEP));
  const body = text.slice(...inner);
  const replacement = next === 1 ? body : `(${body}:${number(next)})`;
  const result = text.slice(0, outer[0]) + replacement + text.slice(outer[1]);
  return { text: result, start: outer[0] + (next === 1 ? 0 : 1), end: outer[0] + (next === 1 ? body.length : 1 + body.length) };
}
