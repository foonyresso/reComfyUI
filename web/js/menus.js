// The menus at the left edge. The settings window is settings/window.js.
// Hovering a left icon only peeks: the panel hides when the mouse leaves. A click pins it until
// a click somewhere else, another icon, or Escape.
const dock = document.getElementById("dock");
const icons = [...dock.querySelectorAll("[data-panel]")];
let current = null;
let pinned = false;
let timer = 0;

export function show(name, pin = false) {
  clearTimeout(timer);
  current = name;
  pinned = !!name && pin;
  if (pinned) localStorage.recomfyPanel = name;
  else delete localStorage.recomfyPanel;
  for (const icon of icons) {
    const open = icon.dataset.panel === name;
    icon.setAttribute("aria-expanded", open);
    document.getElementById(`panel-${icon.dataset.panel}`).classList.toggle("open", open);
  }
  dock.classList.toggle("pinned", pinned);
}

for (const icon of icons) {
  const name = icon.dataset.panel;
  icon.addEventListener("pointerenter", event => { if (event.pointerType === "mouse" && !pinned && !icon.disabled) show(name); });
  icon.addEventListener("click", () => show(pinned && current === name ? null : name, true));
}
dock.addEventListener("pointerenter", () => clearTimeout(timer));
dock.addEventListener("pointerleave", event => {
  // A short delay lets the mouse cross the gap between an icon and its panel.
  if (event.pointerType === "mouse" && !pinned) timer = setTimeout(show, 220, null);
});
// Somebody working inside a panel should not lose it, for instance while a drop-down list is open.
for (const panel of dock.querySelectorAll(".panel"))
  panel.addEventListener("pointerdown", () => show(current, true));

addEventListener("pointerdown", event => { if (!dock.contains(event.target)) show(null); });
addEventListener("keydown", event => { if (event.code === "Escape") show(null); });

if (localStorage.recomfyPanel) show(localStorage.recomfyPanel, true);

// The logo starts the page again, opening animation included.
document.getElementById("brand").addEventListener("click", () => {
  delete sessionStorage.recomfySplash;
  location.reload();
});
