// Turns prompt text into HTML with coloured parts, drawn behind the transparent text box.
// The kinds (hl-<kind>) are the same ones that colors.js lets the user recolour.

const escape = text => text.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const PART = /(<[^>\n]*>)|(__[\w/.-]+__)|(\((?:[^()\n]|\\[()])*:(\d*\.?\d+)\))|(\\[()[\]])|([()[\]])|([{}|])|(,|(?<!\d)\.|\.(?!\d))|(\bBREAK\b)/g;
const plain = text => /\S/.test(text) ? `<span class="hl-text">${escape(text)}</span>` : escape(text);

export function highlight(text) {
  let html = "";
  let last = 0;
  for (const match of text.matchAll(PART)) {
    html += plain(text.slice(last, match.index));
    const [whole, extra, wild, weighted, weight, escaped, bracket, dynamic, comma] = match;
    const kind = extra ? "extra" : wild ? "wild" : weighted ? (Number(weight) < 1 ? "down" : Number(weight) > 1 ? "up" : "bracket")
      : escaped ? "escaped" : bracket ? "bracket" : dynamic ? "dyn" : comma ? "comma" : "keyword";
    html += `<span class="hl-${kind}">${escape(whole)}</span>`;
    last = match.index + whole.length;
  }
  // A final line break needs a character after it, or the box would be one line too short.
  return html + plain(text.slice(last)) + "\u200b";
}
