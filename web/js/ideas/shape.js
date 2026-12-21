// A picture of the Ideas wall in the shape of Civitai's record, which the Models tab's viewer shows.
import { allTags } from "./copy.js";
import { cleanPrompt, keepTags } from "../tags/banned.js";

// Civitai's record without the banned tags in the prompt, since the viewer copies and sends it on.
const clean = meta => (meta?.prompt ? { ...meta, prompt: cleanPrompt(meta.prompt) } : meta ?? {});

export function toViewerImage(item) {
  const booru = !item.raw;
  return {
    url: item.full, width: item.width, height: item.height, nsfw: item.nsfw ?? 0, id: item.id,
    user: item.user ?? item.artists?.map(artist => artist.name.replace(/_/g, " ")).join(", "),
    created: item.created, reactions: !!item.stats, stats: item.stats ?? {}, resources: item.resources ?? [],
    meta: booru ? { prompt: allTags(item) } : clean(item.meta),
    tags: booru ? keepTags(item.tags.map(tag => tag.name)).map(name => name.replace(/_/g, " ")) : undefined,
    source: item,
  };
}

// Civitai gives the prompt of a picture only on request: the viewer asks for it when the picture is shown.
export async function complete(image) {
  const item = image.source;
  if (!item.ensure) return;
  await item.ensure();
  if (item.raw) Object.assign(image, { meta: clean(item.meta), resources: item.resources });
  else Object.assign(image, { meta: { prompt: allTags(item) }, tags: keepTags(item.tags.map(tag => tag.name)).map(name => name.replace(/_/g, " ")) });
}
