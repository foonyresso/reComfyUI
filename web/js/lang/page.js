// Puts the text written in index.html into the chosen language. Runs before the other modules.
import { lang, t } from "./index.js";

document.documentElement.lang = lang;
if (lang !== "uk") {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const text = node.data.trim();
    if (text) node.data = node.data.replace(text, () => t(text));
  }
  const attributes = ["title", "aria-label", "placeholder", "alt"];
  for (const element of document.querySelectorAll(attributes.map(name => `[${name}]`).join()))
    for (const name of attributes)
      if (element.hasAttribute(name)) element.setAttribute(name, t(element.getAttribute(name)));
}
