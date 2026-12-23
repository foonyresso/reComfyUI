// A drop-down of tag suggestions under a text field, from the tag files chosen in the prompt box settings.
import { search, TYPES } from "../prompt/tagfile.js";

export function attachSuggest(input, getTags, onPick) {
  const menu = Object.assign(document.createElement("ul"), { className: "ideas-suggest", hidden: true });
  input.parentElement.append(menu);
  let found = [];
  let chosen = -1;

  const close = () => { menu.hidden = true; found = []; chosen = -1; };
  function draw() {
    menu.replaceChildren(...found.map(({ tag, alias }, i) => {
      const item = document.createElement("li");
      item.className = `type-${TYPES[tag.type] ?? "general"}`;
      if (i === chosen) item.setAttribute("aria-selected", "true");
      item.append(Object.assign(document.createElement("span"), { textContent: tag.name.replace(/_/g, " ") }));
      if (alias) item.append(Object.assign(document.createElement("em"), { textContent: alias }));
      if (tag.count) item.append(Object.assign(document.createElement("small"), { textContent: tag.count.toLocaleString("uk") }));
      item.addEventListener("pointerdown", event => { event.preventDefault(); pick(i); });
      return item;
    }));
    menu.hidden = !found.length;
  }
  // Several tags are typed with commas; the suggestions are for the one being typed (after the last comma).
  const cut = () => input.value.lastIndexOf(",");
  function pick(index) {
    const { tag } = found[index];
    const before = input.value.slice(0, cut() + 1);
    close();
    onPick(`${before}${before ? " " : ""}${tag.name.replace(/_/g, " ")}, `); // the comma is put already: the next tag follows
  }

  input.addEventListener("input", () => {
    const text = input.value.slice(cut() + 1).trim();
    found = text.length >= 2 ? search(getTags(), text) : [];
    chosen = -1;
    draw();
  });
  input.addEventListener("blur", close);
  input.addEventListener("keydown", event => {
    if (menu.hidden || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.code];
    if (step) { chosen += step; if (chosen >= found.length) chosen = -1; if (chosen < -1) chosen = found.length - 1; draw(); }
    else if (event.code === "Tab") pick(Math.max(chosen, 0));
    else if (event.code === "Enter" || event.code === "NumpadEnter") { if (chosen < 0) return close(); pick(chosen); }
    else if (event.code === "Escape") close();
    else return;
    event.preventDefault();
  });
}
