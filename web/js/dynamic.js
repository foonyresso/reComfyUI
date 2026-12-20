// Dynamic prompts: {a|b|c}, {2::a|b}, {2$$a|b|c}, {1-2$$, $$a|b|c}, nested braces and __wildcard__ files.
// Pure functions, no page access, so they can be tested with plain Node.

const MAX_DEPTH = 20;

// Small seeded generator (mulberry32): the same seed gives the same prompt.
export function random(seed) {
  let a = Number(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Finds the `}` that closes the `{` at `start`. Returns -1 when there is none.
function closing(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

// Splits on `|` that are not inside nested braces.
function split(body) {
  const parts = [];
  let depth = 0, from = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\") i++;
    else if (body[i] === "{") depth++;
    else if (body[i] === "}") depth--;
    else if (body[i] === "|" && depth === 0) { parts.push(body.slice(from, i)); from = i + 1; }
  }
  parts.push(body.slice(from));
  return parts;
}

function pick(options, rnd) {
  const total = options.reduce((sum, o) => sum + o.weight, 0);
  let x = rnd() * total;
  for (const o of options) if ((x -= o.weight) < 0) return o;
  return options[options.length - 1];
}

function choose(body, rnd, expand) {
  let count = [1, 1], separator = ", ";
  const head = body.match(/^\s*(\d+)(?:-(\d+))?\$\$(?:(.*?)\$\$)?/s);
  if (head) {
    count = [Number(head[1]), Number(head[2] ?? head[1])];
    if (head[3] !== undefined) separator = head[3];
    body = body.slice(head[0].length);
  }
  const options = split(body).map(text => {
    const weight = text.match(/^\s*(\d+(?:\.\d+)?)::/);
    return { text: weight ? text.slice(weight[0].length) : text, weight: weight ? Number(weight[1]) : 1 };
  }).filter(o => o.weight > 0);
  if (!options.length) return "";
  const [low, high] = count[0] <= count[1] ? count : [count[1], count[0]];
  const wanted = Math.min(options.length, low + Math.floor(rnd() * (high - low + 1)));
  const left = [...options], chosen = [];
  while (chosen.length < wanted && left.length) chosen.push(left.splice(left.indexOf(pick(left, rnd)), 1)[0]);
  return chosen.map(o => expand(o.text)).filter(Boolean).join(separator);
}

// `wildcards` maps a name ("hair", "style/colors") to a list of lines.
// Returns the finished text; unknown wildcards stay as they were, and are listed in `missing`.
export function expand(text, { seed = Math.random() * 2 ** 32, wildcards = {}, missing = [] } = {}) {
  const rnd = random(seed);
  const find = name => wildcards[name.toLowerCase()] ?? wildcards[name];
  const run = (source, depth) => {
    if (depth > MAX_DEPTH) return source;
    let out = "";
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (c === "\\" && i + 1 < source.length && "{}|_\\".includes(source[i + 1])) out += "\0" + source[++i];
      else if (c === "{") {
        const end = closing(source, i);
        if (end < 0) { out += c; continue; }
        out += choose(source.slice(i + 1, end), rnd, part => run(part, depth + 1));
        i = end;
      } else if (c === "_" && source[i + 1] === "_") {
        const end = source.indexOf("__", i + 2);
        const name = end > 0 ? source.slice(i + 2, end) : "";
        if (!/^[\w\-./ ]+$/.test(name)) { out += c; continue; }
        const lines = find(name);
        if (!lines?.length) { if (!missing.includes(name)) missing.push(name); out += source.slice(i, end + 2); }
        else out += run(lines[Math.floor(rnd() * lines.length)], depth + 1);
        i = end + 1;
      } else out += c;
    }
    return out;
  };
  // Escaped characters are marked with \0 while working and restored at the very end.
  return run(text, 0).replace(/\0(.)/gs, "$1");
}

// Wildcards are read once from the server and cached until the page reloads.
let cache;
export async function loadWildcards(force = false) {
  if (!cache || force) {
    const response = await fetch("/recomfy/api/wildcards", { cache: "no-store" }).catch(() => null);
    cache = response?.ok ? await response.json() : {};
  }
  return cache;
}
