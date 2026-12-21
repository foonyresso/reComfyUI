// The mode switch at the top of the left icon column: t2i makes a new picture, i2i redraws the one on screen,
// inpaint redraws only what the brush of the inpaint layer covers.
// The mode is on <body data-mode> (CSS and the other blocks read it) and every change is announced
// on window as `recomfy:mode` (detail: "t2i" | "i2i" | "inpaint"), once more when the page has loaded.
const buttons = [...document.querySelectorAll("#mode [data-mode]")];

export const mode = () => document.body.dataset.mode;

function set(next) {
  document.body.dataset.mode = next;
  localStorage.recomfyMode = next;
  for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.mode === next);
  dispatchEvent(new CustomEvent("recomfy:mode", { detail: next }));
}

for (const button of buttons) button.addEventListener("click", () => {
  if (button.dataset.mode !== mode()) set(button.dataset.mode);
});

// Set before anything is drawn; announced after every module has had the chance to listen.
const first = ["i2i", "inpaint"].includes(localStorage.recomfyMode) ? localStorage.recomfyMode : "t2i";
document.body.dataset.mode = first;
for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.mode === first);
if (document.readyState === "complete") dispatchEvent(new CustomEvent("recomfy:mode", { detail: first }));
else addEventListener("load", () => dispatchEvent(new CustomEvent("recomfy:mode", { detail: first })));
