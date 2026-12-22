// From the model's answer ([[tag, confidence], ...]) to the text the user copies. Pure functions.
import { insertion } from "../prompt/tagfile.js";
import { isBanned } from "../tags/banned.js";

export const allowed = (tags, list) => tags.filter(([name]) => !isBanned(name, list));

// `weights` writes (tag:0.87), the confidence as the weight; `boost` doubles that number: (tag:1.74).
export function format(tags, { threshold, sort, weights, boost, spaces = true, escape = true }) {
  const chosen = tags.filter(([, score]) => score >= threshold);
  chosen.sort(sort === "name" ? (a, b) => a[0].localeCompare(b[0], "en") : (a, b) => b[1] - a[1]);
  return chosen.map(([name, score]) => {
    const text = insertion(name, { spaces, escape });
    return weights ? `(${text}:${+(score * (boost ? 2 : 1)).toFixed(2)})` : text;
  });
}
