// The tags under the picture. Civitai's public data has no tags of a single picture, so these are the model's.
import { t } from "../../lang/index.js";

export function tagsBlock(tags) {
  if (!tags?.length) return null;
  const box = document.createElement("section");
  box.className = "image-tags";
  const title = document.createElement("h3");
  title.textContent = t("Теги");
  const list = document.createElement("div");
  for (const tag of tags) list.append(Object.assign(document.createElement("span"), { textContent: tag }));
  box.append(title, list);
  return box;
}
