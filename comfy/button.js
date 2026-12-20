// A reComfyUI button in the left sidebar of ComfyUI's own interface.
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const page = api.fileURL("/recomfy/");
// Asked in advance: a browser only lets a page open a tab directly inside the click.
let hasWindow = false;
fetch(`${page}api/desktop`).then(r => r.ok ? r.json() : {}).then(a => { hasWindow = a.available; }).catch(() => {});

function say(severity, detail) {
  app.extensionManager.toast.add({ severity, summary: "reComfyUI", detail, life: 6000 });
}

function openTab() {
  if (!window.open(page, "recomfy")) say("warn", `Браузер не дав відкрити вкладку. Адреса: ${new URL(page, location.href)}`);
}

async function openInterface() {
  if (!hasWindow) return openTab();
  say("info", "Відкриваю вікно… Уперше воно спершу завантажується.");
  let ok = false;
  try {
    ok = (await (await fetch(`${page}api/desktop`, { method: "POST", headers: { "X-reComfyUI": "1" } })).json()).ok;
  } catch { /* the tab below */ }
  if (!ok) openTab();
}

// The sidebar takes an icon as a CSS class.
const style = document.createElement("style");
style.textContent = `.recomfy-icon { display: inline-block; width: 1.5em; height: 1.5em; background: url("${page}img/mark.svg") center / contain no-repeat; }`;
document.head.append(style);

app.registerExtension({
  name: "reComfyUI.button",
  setup() {
    app.extensionManager.registerSidebarTab({
      id: "recomfy",
      icon: "recomfy-icon",
      title: "reComfy",
      tooltip: "Відкрити reComfyUI",
      type: "custom",
      // true: nothing to unfold in the sidebar, the click is the whole action
      onToggle() { openInterface(); return true; },
      // Older ComfyUI ignores onToggle and unfolds a panel instead
      render(element) {
        const open = document.createElement("button");
        open.textContent = "Відкрити reComfyUI";
        open.style.margin = "12px";
        open.onclick = openInterface;
        element.replaceChildren(open);
      },
    });
  },
});
