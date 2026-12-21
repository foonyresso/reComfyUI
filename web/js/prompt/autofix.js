// Autocorrection of a prompt: extra spaces, extra commas. Pure functions, plus the sample in the settings.
// Never touched: <lora:...> and other <...> inserts, the separators of {2$$, $$a|b}, and a comma between digits (1,5).
export const FIX_DEFAULTS = { autofix: false, fixSpaces: true, fixCommas: true, fixEnd: true, fixLines: false };

const HOLD = "\u0001";

export function fixPrompt(text, on = FIX_DEFAULTS) {
  if (!on.autofix) return text;
  // Parts that must stay as they are are put aside and brought back at the end.
  const kept = [];
  let out = text.replace(/<[^>\n]*>|\$\$[^$\n]*\$\$/g, part => `${HOLD}${kept.push(part) - 1}${HOLD}`);
  if (on.fixSpaces) out = out.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/^ | $/g, "");
  if (on.fixCommas) {
    out = out.replace(/(?:[ \t]*,)+/g, ",")                       // ", ,"  ",,"  ->  ","
      .replace(/^[ \t]*,[ \t]*/gm, "")                            // a comma at the start of a line
      .replace(/ +,/g, ",")                                       // a space before a comma
      .replace(/(\D|^),(?=[^\s,)\]}|])|(\d),(?=\D)/g, (all, a, b) => `${a ?? b ?? ""}, `); // a space after it, not in 1,5
  }
  if (on.fixEnd) out = out.replace(/[,\s]+$/, "");
  if (on.fixLines) out = out.replace(/\n{2,}/g, "\n");
  return out.replace(new RegExp(`${HOLD}(\\d+)${HOLD}`, "g"), (_, i) => kept[i]);
}

const EXAMPLE = "red  eyes ,, white hair,blue sky ,";

// The sample under the switches shows what the chosen options do.
export function setupAutofix(prefs) {
  const pane = document.querySelector('[data-pane="autofix"]');
  const after = document.getElementById("fix-after");
  document.getElementById("fix-before").textContent = EXAMPLE;
  const show = () => {
    after.textContent = prefs.autofix ? fixPrompt(EXAMPLE, prefs) : document.getElementById("fix-off").textContent;
    pane.classList.toggle("off", !prefs.autofix);
  };
  pane.addEventListener("change", show);
  show();
}
