// <lora:name:weight> tags in the prompt. Pure functions.
const TAG = /<(?:lora|lyco):([^:>]+?)(?::(-?\d*\.?\d+))?(?::-?\d*\.?\d+)?>/gi;

// Returns the text without the tags and the list of {name, weight} the tags asked for.
export function takeLoraTags(text) {
  const found = [];
  const clean = String(text ?? "").replace(TAG, (_, name, weight) => {
    found.push({ name: name.trim(), weight: weight === undefined ? 1 : Number(weight) });
    return "";
  }).replace(/[ \t]+,/g, ",").replace(/,\s*,/g, ",").replace(/\s{2,}/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");
  return { text: clean, loras: found };
}

const base = n => n.replace(/\\/g, "/").split("/").pop().replace(/\.(safetensors|sft|ckpt|pt|pth|bin)$/i, "").toLowerCase();

// Finds the file ComfyUI lists for a tag name: exact, then by file name without folder and extension.
export function matchLora(name, files) {
  const lower = name.replace(/\\/g, "/").toLowerCase();
  return files.find(f => f.replace(/\\/g, "/").toLowerCase() === lower)
    ?? files.find(f => base(f) === base(name)) ?? null;
}

// Tags win over the Models tab when both name the same file; each file is used once.
export function mergeLoras(fromSet, fromTags, files) {
  const result = new Map(fromSet.map(l => [l.name, l]));
  for (const tag of fromTags) {
    const file = matchLora(tag.name, files);
    if (file) result.set(file, { name: file, weight: tag.weight });
    else console.warn(`reComfyUI: LoRA "${tag.name}" from the prompt is not in ComfyUI's list`);
  }
  return [...result.values()];
}
