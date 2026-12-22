// The Tagger tab's text: node tests/tagger.mjs
import { allowed, format } from "../web/js/tagger/format.js";

let failed = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? "ok" : "FAIL"} ${name}${ok ? "" : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`);
};

const tags = [["long_hair", 0.87], ["painting_(medium)", 0.8], ["saber_(fate)", 0.6], ["full_body", 0.5], ["blush", 0.2]];
const banned = ["full body", "painting (medium)"];
eq("banned with _ and brackets", allowed(tags, banned).map(([name]) => name), ["long_hair", "saber_(fate)", "blush"]);
const good = allowed(tags, banned);
const options = { threshold: 0.35, sort: "score" };
eq("threshold and order", format(good, options), ["long hair", "saber \\(fate\\)"]);
eq("by name", format(good, { ...options, threshold: 0.1, sort: "name" }), ["blush", "long hair", "saber \\(fate\\)"]);
eq("weights", format(good, { ...options, weights: true }), ["(long hair:0.87)", "(saber \\(fate\\):0.6)"]);
eq("doubled", format(good, { ...options, weights: true, boost: true }), ["(long hair:1.74)", "(saber \\(fate\\):1.2)"]);
eq("boost alone does nothing", format(good, { ...options, boost: true }), ["long hair", "saber \\(fate\\)"]);
process.exit(failed ? 1 : 0);
