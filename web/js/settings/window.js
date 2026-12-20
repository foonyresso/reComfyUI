// The settings window in the middle of the screen: opening, closing and its tabs.
// Each tab's content has its own module beside this one.
const dialog = document.getElementById("settings");
const tabs = [...dialog.querySelectorAll("[role=tab]")];

function openTab(name) {
  for (const tab of tabs) tab.setAttribute("aria-selected", tab.dataset.tab === name);
  for (const pane of dialog.querySelectorAll("[data-pane]")) pane.hidden = pane.dataset.pane !== name;
  sessionStorage.recomfySettingsTab = name;
}

// Remembered for this tab, so that a change of language (a reload) leaves the window open.
function open() {
  sessionStorage.recomfySettingsOpen = "1";
  dialog.showModal();
  dialog.dispatchEvent(new Event("opened"));
}

for (const tab of tabs) tab.addEventListener("click", () => openTab(tab.dataset.tab));
document.getElementById("gear").addEventListener("click", open);
dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
// A press on the darkened page around the window closes it.
dialog.addEventListener("pointerdown", event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener("close", () => delete sessionStorage.recomfySettingsOpen);

openTab(sessionStorage.recomfySettingsTab ?? "general");
// After the other modules have run, so that they hear "opened".
if (sessionStorage.recomfySettingsOpen) setTimeout(open);
