// The prompt file of the batch script. Pure functions.
//
// One image for each block; blocks are separated by an empty line. In a block:
//   a line "Negative: ..." (also "Neg:", "Негатив:") is the negative prompt, it is optional;
//   every other line is the prompt (an optional "Prompt:" in front is dropped);
//   lines that start with # are notes and are ignored.
// A file with no empty lines and no "Negative:" is simply one prompt on each line.

const NEGATIVE = /^(?:negative(?:\s+prompt)?|neg|негатив(?:ний)?(?:\s+промпт)?)\s*:\s*/i;
const POSITIVE = /^(?:prompt|промпт)\s*:\s*/i;

export function parsePrompts(text) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r\n|\r|\n/).map(line => line.trim()).filter(line => !line.startsWith("#"));
  const blocks = [[]];
  for (const line of lines) {
    if (line) blocks.at(-1).push(line);
    else if (blocks.at(-1).length) blocks.push([]);
  }
  if (!blocks.at(-1).length) blocks.pop();
  const simple = blocks.length === 1 && !blocks[0].some(line => NEGATIVE.test(line));
  const groups = simple ? blocks[0].map(line => [line]) : blocks;
  return groups.map(block => {
    const positive = [], negative = [];
    let inNegative = false;
    for (const line of block) {
      if (NEGATIVE.test(line)) { inNegative = true; negative.push(line.replace(NEGATIVE, "")); }
      else if (inNegative) negative.push(line);
      else positive.push(line.replace(POSITIVE, ""));
    }
    return { prompt: positive.join(" ").trim(), negative: negative.join(" ").trim() || null };
  }).filter(item => item.prompt);
}
