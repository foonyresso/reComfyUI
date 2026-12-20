// The reactions under the picture, as on Civitai: thumbs up, heart, buzz tips (always shown), laughs and tears when there are some.
// Only shown; reacting is done on Civitai.
import { locale } from "../../lang/index.js";

const ALWAYS = [["likeCount", "👍"], ["heartCount", "❤️"], ["tippedAmountCount", "⚡"]];
const SOMETIMES = [["laughCount", "😂"], ["cryCount", "😢"], ["commentCount", "💬"]];
const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });

export function reactionsBar(image) {
  if (!image.reactions) return null; // Civitai sent no reactions for this picture: no zeros made up
  const entries = [...ALWAYS, ...SOMETIMES.filter(([key]) => image.stats?.[key])];
  const bar = document.createElement("div");
  bar.className = "image-reactions";
  for (const [key, emoji] of entries)
    bar.append(Object.assign(document.createElement("span"), { textContent: `${emoji} ${compact.format(image.stats?.[key] ?? 0)}` }));
  return bar;
}
