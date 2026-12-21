// Prompt editor logic: node tests/prompt.mjs
import { readFileSync } from "node:fs";
import { changeWeight } from "../web/js/prompt/weights.js";
import { parseTags, merge, search, currentToken, insertion, mark } from "../web/js/prompt/tagfile.js";
import { fixPrompt } from "../web/js/prompt/autofix.js";
import { highlight } from "../web/js/prompt/highlight.js";

let failed = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? "ok" : "FAIL"} ${name}${ok ? "" : ` got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`);
};

const w = (text, a, b, d) => changeWeight(text, a, b, d)?.text;
eq("wrap up", w("cat, dog", 0, 3, 1), "(cat:1.1), dog");
eq("wrap down", w("cat, dog", 0, 3, -1), "(cat:0.9), dog");
eq("no selection uses the tag", w("cat, big dog", 8, 8, 1), "cat, (big dog:1.1)");
eq("raise inside parens", w("(cat:1.1)", 1, 4, 1), "(cat:1.2)");
eq("raise whole group", w("(cat:1.1)", 0, 9, 1), "(cat:1.2)");
eq("back to 1 unwraps", w("(cat:1.1)", 1, 4, -1), "cat");
eq("no float noise", w("(cat:1.2)", 1, 4, 1), "(cat:1.3)");
eq("empty", w("   ", 0, 1, 1), undefined);
const r = changeWeight("a cat", 2, 5, 1);
eq("selection kept", [r.start, r.end], [3, 6]);

const tags = merge([parseTags(readFileSync(new URL("./tags_sample.csv", import.meta.url), "utf8"))]);
eq("parsed", tags.length, 7);
eq("aliases", tags.find(t => t.name === "1girl").aliases, ["1girls", "sole_female"]);
eq("sorted by count", tags[0].name, "1girl");
eq("prefix", search(tags, "long").map(x => x.tag.name), ["long_hair"]);
eq("spaces as underscores", search(tags, "blue h").map(x => x.tag.name), ["blue_hair"]);
eq("alias", search(tags, "miku")[0].tag.name, "hatsune_miku");
eq("inside", search(tags, "hair").map(x => x.tag.name), ["long_hair", "blue_hair"]);
eq("token", currentToken("a cat, blue h", 13), { start: 7, text: "blue h" });
eq("insert", insertion("smile_(x)", { spaces: true, escape: true }), "smile \\(x\\)");
eq("emoticon", insertion("^_^", { spaces: true, escape: true }), "^_^");
eq("highlight", highlight("1girl, (a:1.3), <lora:x:1>"),
  '<span class="hl-text">1girl</span><span class="hl-comma">,</span> <span class="hl-up">(a:1.3)</span><span class="hl-comma">,</span> <span class="hl-extra">&lt;lora:x:1&gt;</span>\u200b');
eq("highlight wildcard and choice", highlight("__hair__ {a|b}"),
  '<span class="hl-wild">__hair__</span> <span class="hl-dyn">{</span><span class="hl-text">a</span><span class="hl-dyn">|</span><span class="hl-text">b</span><span class="hl-dyn">}</span>\u200b');
eq("highlight full stop", highlight("a. 1.5"), '<span class="hl-text">a</span><span class="hl-comma">.</span><span class="hl-text"> 1.5</span>\u200b');
eq("digit first", search(tags, "1g").map(x => x.tag.name), ["1girl"]);
eq("at sign", mark("@miku"), { mark: "@", query: "miku" });
eq("artist with at sign", search(tags, mark("@miku").query)[0].tag.name, "hatsune_miku");
const high = merge([parseTags("rare,0,5\n"), parseTags("rare,0,9\ncommon,0,100\n")]);
eq("file priority", high.map(x => x.name), ["rare", "common"]);
const on = { autofix: true, fixSpaces: true, fixCommas: true, fixEnd: true, fixLines: false };
eq("fix off", fixPrompt("a ,, b", { ...on, autofix: false }), "a ,, b");
eq("fix example", fixPrompt("red  eyes ,, white hair,blue sky ,", on), "red eyes, white hair, blue sky");
eq("fix keeps lora", fixPrompt("a,<lora:x:0.8>,b", on), "a, <lora:x:0.8>, b");
eq("fix keeps numbers", fixPrompt("1,5 x,2", on), "1,5 x, 2");
eq("fix keeps separators", fixPrompt("{2$$,$$a|b}", on), "{2$$,$$a|b}");
eq("fix leading comma", fixPrompt(", , a\n,b", on), "a\nb");
eq("fix lines", fixPrompt("a\n\n\nb", { ...on, fixLines: true }), "a\nb");
process.exit(failed ? 1 : 0);
