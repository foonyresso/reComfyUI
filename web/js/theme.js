// Theme, panels and accent colour (localStorage.recomfyLook) as attributes of <html>, styled by css/theme.css.
// A classic script in <head>, so that the page never shows the wrong colours first.
window.recomfyLook = () => {
  const { theme = "", panels = "", accent = "" } = JSON.parse(localStorage.recomfyLook ?? "{}");
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.panels = panels;
  root.toggleAttribute("data-accent", !!accent);
  if (accent) root.style.setProperty("--accent-pick", accent);
  else root.style.removeProperty("--accent-pick");
};
window.recomfyLook();
