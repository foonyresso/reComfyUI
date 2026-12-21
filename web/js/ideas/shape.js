// A picture of the Ideas wall in the shape of Civitai's record, which the Models tab's viewer shows.
import { allTags } from "./copy.js";

export function toViewerImage(item) {
  const booru = !item.raw;
  return {
    url: item.full, width: item.width, height: item.height, nsfw: item.nsfw ?? 0, id: item.id,
    user: item.user ?? item.artists?.map(artist => artist.name.replace(/_/g, " ")).join(", "),
    created: item.created, reactions: !!item.stats, stats: item.stats ?? {}, resources: item.resources ?? [],
    meta: booru ? { prompt: allTags(item) } : item.meta ?? {},
    tags: booru ? item.tags.map(tag => tag.name.replace(/_/g, " ")) : undefined,
    source: item,
  };
}

// Civitai gives the prompt of a picture only on request: the viewer asks for it when the picture is shown.
export async function complete(image) {
  const item = image.source;
  if (!item.ensure) return;
  await item.ensure();
  Object.assign(image, { meta: item.meta, resources: item.resources });
}
