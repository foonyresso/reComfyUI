// The reComfyUI window. It only shows the page ComfyUI serves at /recomfy/; the interface itself lives in web/.
const { app, BrowserWindow, Menu, net, screen, shell } = require("electron");
const path = require("path");

const argument = process.argv.find(a => a.startsWith("--comfy-url="));
const server = new URL(argument ? argument.slice("--comfy-url=".length) : "http://127.0.0.1:8188");
const page = new URL("/recomfy/", server).href;

// Electron's default menu would take Ctrl+W, Ctrl+R and others away from the page.
// macOS needs the app and edit menus, otherwise quitting and copy/paste stop working there.
Menu.setApplicationMenu(process.platform === "darwin"
  ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }])
  : null);

const icon = path.join(__dirname, "icon.png");

function isOurs(url) {
  try { return new URL(url).origin === server.origin; } catch { return false; }
}

function openOutside(url) {
  if (/^https?:/i.test(url)) shell.openExternal(url);
}

app.on("web-contents-created", (event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (isOurs(url)) return { action: "allow" };
    openOutside(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    if (isOurs(url)) return;
    event.preventDefault();
    openOutside(url);
  });
});

async function isReady() {
  try { return (await net.fetch(page)).ok; } catch { return false; }
}

async function open() {
  // 90% of the main screen, in the middle of it, wherever the mouse or other screens are.
  const area = screen.getPrimaryDisplay().workArea;
  const width = Math.round(area.width * 0.9), height = Math.round(area.height * 0.9);
  const window = new BrowserWindow({ width, height, minWidth: 360, minHeight: 400,
    x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2),
    backgroundColor: "#121419", title: "reComfyUI", icon });
  // Some sites (Danbooru's firewall) refuse a client that calls itself Electron; the window then asks them like Chrome.
  // The page and ComfyUI still need to know they are in the window, so it adds its own word, `reComfyUIWindow`.
  window.webContents.setUserAgent(window.webContents.getUserAgent().replace(/ (Electron|reComfyUI)\/\S+/g, "") + " reComfyUIWindow/1");
  if (!await isReady()) {
    await window.loadFile(path.join(__dirname, "waiting.html"));
    while (!window.isDestroyed() && !await isReady()) await new Promise(r => setTimeout(r, 1000));
  }
  if (!window.isDestroyed()) await window.loadURL(page);
}

if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    const [window] = BrowserWindow.getAllWindows().slice(-1);
    if (!window) return open();
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    app.dock?.setIcon(icon); // macOS takes the icon from the dock, not from the window
    return open();
  });
} else app.quit();
