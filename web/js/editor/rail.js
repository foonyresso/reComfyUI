// The icons beside the layers panel. Hovering one peeks its panel next to it, a click pins it until a click
// elsewhere, another icon or Escape: the same as the left menus (menus.js), for the editor's own panels.
const side = document.getElementById("editor-side");
const rail = document.getElementById("editor-rail");
const icons = [...rail.querySelectorAll("[data-pop]")];
let current = null;
let pinned = false;
let timer = 0;

export function showPop(name, pin = false) {
  clearTimeout(timer);
  current = name;
  pinned = !!name && pin;
  for (const icon of icons) {
    const open = icon.dataset.pop === name;
    icon.setAttribute("aria-expanded", open);
    document.getElementById(icon.dataset.pop).classList.toggle("open", open);
  }
  side.classList.toggle("pinned", pinned);
}

for (const icon of icons) {
  const name = icon.dataset.pop;
  icon.addEventListener("pointerenter", event => { if (event.pointerType === "mouse" && !pinned) showPop(name); });
  icon.addEventListener("click", () => showPop(pinned && current === name ? null : name, true));
}
const pops = [rail, ...icons.map(icon => document.getElementById(icon.dataset.pop))];
for (const element of pops) {
  element.addEventListener("pointerenter", () => clearTimeout(timer));
  element.addEventListener("pointerleave", event => {
    // A short delay lets the mouse cross the gap between an icon and its panel.
    if (event.pointerType === "mouse" && !pinned) timer = setTimeout(showPop, 220, null);
  });
}
// Working inside a panel pins it, so an open drop-down list does not lose it.
for (const element of pops.slice(1)) element.addEventListener("pointerdown", () => showPop(current, true));
addEventListener("pointerdown", event => { if (!pops.some(element => element.contains(event.target))) showPop(null); });
addEventListener("keydown", event => { if (event.code === "Escape") showPop(null); });
// The wheel and the hand belong to the picture, not to these panels.
for (const element of pops) for (const type of ["wheel", "pointerdown"]) element.addEventListener(type, event => event.stopPropagation());
