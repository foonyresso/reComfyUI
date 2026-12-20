// Turns prompt text into HTML with coloured parts, drawn behind the transparent text box.

const escape = text => text.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const PART = /(<[^>\n]*>)|(\((?:[^()\n]|\\[()])*:(\d*\.?\d+)\))|(\\[()[\]])|([()[\]{}])|(,)|(\bBREAK\b)/g;

export function highlight(text) {
  let html = "";
  let last = 0;
  for (const match of text.matchAll(PART)) {
    html += escape(text.slice(last, match.index));
    const [whole, extra, weighted, weight, escaped, bracket, comma, keyword] = match;
    const kind = extra ? "extra" : weighted ? (Number(weight) > 1 ? "up" : Number(weight) < 1 ? "down" : "same")
      : escaped ? "escaped" : bracket ? "bracket" : comma ? "comma" : "keyword";
    html += `<span class="hl-${kind}">${escape(whole)}</span>`;
    last = match.index + whole.length;
  }
  // A final line break needs a character after it, or the box would be one line too short.
  return html + escape(text.slice(last)) + "\u200b";
}
