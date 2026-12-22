// Tags that must not be copied or sent on (a watermark, a username and the like), kept in the settings.
// An entry is a tag, or a pattern with * ("*patreon*"). Used by everything that copies tags out of a picture.
const KEY = "recomfyBannedTags";
export const DEFAULT = ["*patreon*", "*username*", "artist name", "signature", "watermark", "web address"];

// The list as the user wrote it: one entry per line or separated by commas.
export const parse = text => [...new Set(text.split(/[\n,]/).map(norm).filter(Boolean))];
export function banned() {
  try { return parse(JSON.parse(localStorage[KEY]).join("\n")); } catch { return DEFAULT; }
}
export const setBanned = list => { localStorage[KEY] = JSON.stringify(parse(list.join("\n"))); };
export const resetBanned = () => { delete localStorage[KEY]; };

function norm(name) {
  return name.toLowerCase().replace(/\\/g, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
}
const patterns = list => list.map(entry => new RegExp(`^${entry.split("*").map(part => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`));

// Is this tag one of the banned ones? Brackets and weights around it ("(watermark:1.2)") do not hide it.
export function isBanned(tag, list = banned()) {
  const bare = norm(tag.replace(/^[\s([{<]+|[\s)\]}>]+$/g, "").replace(/:\s*-?[\d.]+$/, ""));
  const whole = norm(tag); // the brackets of "painting (medium)" are a part of its name
  return !!bare && patterns(list).some(pattern => pattern.test(bare) || pattern.test(whole));
}

export const keepTags = (names, list = banned()) => names.filter(name => !isBanned(name, list));

// A written prompt: cut at the commas outside brackets, drop the banned parts, put the rest together again.
export function cleanPrompt(text, list = banned()) {
  if (!text || !list.length) return text ?? "";
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if ("([{<".includes(char)) depth++;
    else if (")]}>".includes(char)) depth = Math.max(0, depth - 1);
    if ((char === "," || char === "\n") && !depth) { parts.push(current); current = ""; } else current += char;
  }
  parts.push(current);
  return parts.map(part => part.trim()).filter(part => part && !isBanned(part, list)).join(", ");
}
