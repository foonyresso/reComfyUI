// "Resources used": the models and LoRAs the picture was made with, with their type.
import { t } from "../../lang/index.js";

export function resourcesBlock(image) {
  if (!image.resources?.length) return null;
  const box = document.createElement("section");
  box.className = "image-resources";
  const title = document.createElement("h3");
  title.textContent = t("Використані ресурси");
  const list = document.createElement("ul");
  for (const r of image.resources) {
    const item = document.createElement("li");
    const text = document.createElement("div");
    const name = r.versionId
      ? Object.assign(document.createElement("a"), { href: `https://civitai.com/model-versions/${encodeURIComponent(r.versionId)}`, target: "_blank", rel: "noopener noreferrer" })
      : document.createElement("span");
    name.textContent = r.name || `Civitai #${r.versionId ?? "?"}`;
    text.append(name);
    if (r.version && r.version !== r.name) text.append(Object.assign(document.createElement("small"), { textContent: r.version }));
    item.append(text);
    if (r.type) item.append(Object.assign(document.createElement("em"), { textContent: r.type }));
    if (r.weight != null) item.append(Object.assign(document.createElement("b"), { textContent: String(r.weight) }));
    list.append(item);
  }
  box.append(title, list);
  return box;
}
