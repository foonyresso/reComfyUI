// "Surprise me": node tests/surprise.mjs [how many to print]
import { surprise } from "../web/js/surprise/generate.js";
import { GROWN } from "../web/js/surprise/grown.js";
import { fixPrompt } from "../web/js/prompt/autofix.js";
import { random } from "../web/js/dynamic.js";

const N = 4000;
const memory = {};
const rnd = random(20261222);
const results = Array.from({ length: N }, () => surprise(memory, rnd));
const print = Number(process.argv[2]);
if (print) { for (const { text } of results.slice(0, print)) console.log(`${text}\n`); process.exit(); }

let failed = 0;
function check(name, bad) {
  if (bad.length) failed++;
  console.log(`${bad.length ? "FAIL" : "ok"} ${name}${bad.length ? ` (${bad.length})\n${bad.slice(0, 3).map(r => r.text ?? r).join("\n---\n")}` : ""}`);
}
const without = test => results.filter(r => !test(r));

const lines = r => r.text.split("\n");
check("form: a line for each group, in whole sentences", without(r => lines(r).length >= 4 && lines(r).length <= 8 && lines(r).every(line => /^(\(man, male, male focus:2\.0\), )?\(?[A-Z].*\.$/.test(line))));
check("men are marked as men", without(r => (r.plan.sex === "m") === r.text.startsWith("(man, male, male focus:2.0), ")));
check("at most one softened detail, below one", without(r => {
  const text = r.text.replace("(man, male, male focus:2.0)", "");
  return (text.match(/\([^()]+:0\.\d\)/g) ?? []).length <= 1 && !/[()]/.test(text.replace(/\([^()]+:0\.\d\)/, ""));
}));
check("nothing unfinished in the text", without(r => !/undefined|null|NaN|%|~|=|<|>|[{}|]|\[|\bf:|\bm:| ,|,,|\.\.|\ba (a|an|one|two|the) |  /.test(r.text)));
check("autocorrection leaves it alone", without(r => fixPrompt(r.text) === r.text));

// Everybody is a grown, clothed person, in every combination.
check("no youthful words", without(r => !/\b(young|youth\w*|child\w*|kid|kids|teen\w*|loli|shota|petite|baby|toddler|school\w*|student|pupil|girlish|boyish|adolescent|juvenile|girl|boy)\b/i.test(r.text)));
check("no age tags", without(r => !/\b(adult|mature)\b/i.test(r.text)));
check("no small bodies", without(r => !/\b(small|tiny|little|short|flat)(-chested)? (body|figure|build|frame|woman|man|chest)\b/i.test(r.text)));
check("grown build", without(r => !r.plan.sex || GROWN.test(r.plan.body.join(" ")) && r.plan.body.every(part => lines(r)[0].includes(part.split(", ")[0]))));
check("no nudity or see-through clothes", without(r => !/\b(nude|naked|topless|undress\w*|nipple\w*|underwear|panties|lingerie|sheer|see-through (?!skin)|crotch|cleavage|buttocks)/i.test(r.text)));
check("women and men are dressed", without(r => !r.plan.sex || r.plan.sex === "x" || r.plan.dressed));

const share = results.filter(r => r.plan.mode === "glamour").length / N;
check("most are striking characters", share > .68 && share < .76 ? [] : [`share ${share}`]);
const sizes = results.map(r => r.text.split(/\s+/).length).sort((a, b) => a - b);
check("from very short to very long", sizes[N * .1 | 0] < 85 && sizes[N * .9 | 0] > 160 ? [] : [`${sizes[N * .1 | 0]} to ${sizes[N * .9 | 0]} words`]);
// The closing line and the mark of men are always the same.
const phrases = r => lines(r).slice(0, -1).join(" ").replace("(man, male, male focus:2.0), ", "").split(/, | and |\.\s*/).filter(phrase => phrase.split(" ").length > 3);
const again = results.map((r, i) => {
  const before = new Set(results.slice(Math.max(0, i - 40), i).flatMap(phrases));
  const mine = phrases(r);
  return mine.filter(phrase => before.has(phrase)).length / (mine.length || 1);
}).reduce((a, b) => a + b) / N;
check("few phrases return within 40 presses", again < .14 ? [] : [`${(again * 100).toFixed(1)}%`]);
check("no camera under a skirt", without(r => r.plan.mode !== "glamour" || !/\b(skirt|dress|gown|shorts|qipao)\b/.test(r.text) || !/low angle|ground-level|worm|upside-down view/.test(r.text)));
check("nobody just walks or stands", without(r => !/^(walking|striding|marching|sprinting|running|tiptoeing)\b|^standing$/.test(r.plan.pose)));
check("everybody poses", without(r => lines(r).some(line => line.toLowerCase().includes(r.plan.pose.split(", ")[0].split(/[%{]/)[0].trim().toLowerCase()))));
check("no two alike", new Set(results.map(r => r.text)).size === N ? [] : ["repeated prompt"]);
// Neighbours do not share what makes a character.
for (const key of ["motif", "place", "palette", "focus", "role"])
  check(`next one has another ${key}`, results.filter((r, i) => i && r.plan[key] && r.plan.mode === results[i - 1].plan.mode && r.plan[key] === results[i - 1].plan[key] && r.plan[key] !== "splash"));
check("memory stays small", JSON.stringify(memory).length < 60000 ? [] : [`${JSON.stringify(memory).length}`]);
process.exit(failed ? 1 : 0);
