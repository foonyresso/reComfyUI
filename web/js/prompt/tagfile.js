// Tag files in the format of the a1111-sd-webui-tagcomplete extension:
//   name,type,count,"alias1,alias2"     (type, count and aliases may be missing)

export const TYPES = { 0: "general", 1: "artist", 3: "copyright", 4: "character", 5: "meta" };

export function parseTags(csv) {
  const tags = [];
  for (const line of csv.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const first = line.indexOf(",");
    if (first < 0) { tags.push({ name: line.trim(), type: 0, count: 0, aliases: [] }); continue; }
    // A name may itself start with a quote or hold a comma only when quoted; real files do not, so keep it plain.
    const [name, type, count] = line.slice(0, nthComma(line, 3)).split(",");
    const rest = line.length > nthComma(line, 3) ? line.slice(nthComma(line, 3) + 1) : "";
    const aliases = rest.replace(/^"|"$/g, "").split(",").map(a => a.trim()).filter(Boolean);
    tags.push({ name: name.trim(), type: Number(type) || 0, count: Number(count) || 0, aliases });
  }
  return tags;
}

function nthComma(line, n) {
  let at = -1;
  for (let i = 0; i < n; i++) {
    at = line.indexOf(",", at + 1);
    if (at < 0) return line.length;
  }
  return at;
}

// Tags from several files. A file earlier in the list has priority; inside one file the most used come first.
// The same name from two files is kept once, from the file with the higher priority.
export function merge(lists) {
  const seen = new Map();
  lists.forEach((list, rank) => {
    for (const tag of list) if (!seen.has(tag.name)) seen.set(tag.name, { ...tag, rank });
  });
  return [...seen.values()].sort((a, b) => a.rank - b.rank || b.count - a.count);
}

// Artists are often written with a "@" in front, which the tag files do not have.
export function mark(text) {
  return text.startsWith("@") ? { mark: "@", query: text.slice(1) } : { mark: "", query: text };
}

const normal = text => text.toLowerCase().replace(/ /g, "_");

// `tags` must be sorted (merge does it). Names that start with the query come first.
export function search(tags, query, limit = 8) {
  const q = normal(query.trim());
  if (!q) return [];
  const starts = [];
  const inside = [];
  for (const tag of tags) {
    const name = tag.name.toLowerCase();
    const alias = tag.aliases.find(a => a.toLowerCase().startsWith(q));
    if (name.startsWith(q)) starts.push({ tag });
    else if (alias) starts.push({ tag, alias });
    else if (inside.length < limit && name.includes(q)) inside.push({ tag });
    if (starts.length >= limit) break;
  }
  return [...starts, ...inside].slice(0, limit);
}

// The tag being typed: from the last comma, line break, "(" or "<" before the caret.
export function currentToken(text, caret) {
  const before = text.slice(0, caret);
  const from = Math.max(before.lastIndexOf(","), before.lastIndexOf("\n"), before.lastIndexOf("("), before.lastIndexOf("<"), before.lastIndexOf("{"), before.lastIndexOf("|")) + 1;
  const raw = before.slice(from);
  const lead = raw.length - raw.trimStart().length;
  return { start: from + lead, text: raw.trimStart() };
}

export function insertion(name, { spaces, escape }) {
  let value = spaces ? name.replace(/_/g, " ") : name;
  // Emoticons such as ^_^ keep their underscores.
  if (spaces && /^[^a-z0-9]*$/i.test(name)) value = name;
  return escape ? value.replace(/([()[\]])/g, "\\$1") : value;
}
