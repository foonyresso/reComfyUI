// The menu of banned tags under the result: they never get into it. A list of its own, apart from the one in the settings.
import { parse } from "../tags/banned.js";
import { prefs, setPrefs } from "./prefs.js";

const KEY = "recomfyTaggerBanned";
// Written by the user. "_" and a space are the same, so each tag is here once.
const DEFAULT = parse(`photorealistic, realistic, patreon username, twitter username, web address, watermark, artist name, text, signature,
full body, cowboy shot, close-up, portrait, upper body, arm support, all fours, multiple boys, multiple girls, multiple others,
leotard, highleg leotard, black leotard, strapless leotard, strapless, covered navel, underbust, highleg, mole, mole under eye,
pubic hair, female pubic hair, simple background, dark background, black background, white background, red background,
grey background, gradient background, monochrome, letterboxed, painting, faux traditional media, traditional media, painterly,
fine art parody, parody, painting (medium), watercolor (medium), acrylic paint (medium), real life insert, graphite (medium),
tripod, camera, muzzle, colossal, iphone, phone, cellphone, holding phone, selfie, looking at camera, mirror, smartphone,
censored, censoring, mosaic censoring, border, black border, white border, bar censor, subtitled, transparent background,
sample watermark, blur censor, name tag, copyright name, character name, speech bubble, artist logo, english text,
fake screenshot, fake phone screenshot, user interface, interface`);

export function bannedTags() {
  try { return JSON.parse(localStorage[KEY]); } catch { return DEFAULT; }
}

export function mountBanned(menu, changed) {
  const box = menu.querySelector("textarea");
  const count = menu.querySelector("summary span");
  const show = () => { box.value = bannedTags().join(", "); };
  const tell = () => { count.textContent = bannedTags().length; changed(); };
  menu.open = prefs.bannedOpen;
  // Enter on the title only opens the menu; on the page it would start a generation.
  menu.querySelector("summary").addEventListener("keydown", event => event.stopPropagation());
  menu.addEventListener("toggle", () => setPrefs({ bannedOpen: menu.open }));
  // Saved as it is typed; the text is tidied when the box is left.
  box.addEventListener("input", () => { localStorage[KEY] = JSON.stringify(parse(box.value)); tell(); });
  box.addEventListener("blur", show);
  menu.querySelector("button").addEventListener("click", () => { delete localStorage[KEY]; show(); tell(); });
  show();
  count.textContent = bannedTags().length;
}
