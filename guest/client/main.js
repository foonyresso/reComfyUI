// The friend's program: a window with the owner's reComfyUI page. The page comes from the owner's computer without the
// parts the friend does not have (guest/door.py); pictures and settings stay in this program's own folder.
const { app, BrowserWindow, Menu, ipcMain, screen, session, shell } = require("electron");
const fs = require("fs");
const path = require("path");

const HOME = process.env.RECOMFY_HOME ?? path.dirname(process.execPath);
app.setPath("userData", path.join(HOME, "data"));

const file = path.join(__dirname, "connection.json");
const connection = JSON.parse(fs.readFileSync(file, "utf8"));
// The page always has the same name, whatever the address is, so what it remembers survives a new address.
const HOST = "recomfyui.internal";
const PAGE = `https://${HOST}/recomfy/`;
app.commandLine.appendSwitch("host-resolver-rules", `MAP ${HOST}:443 ${connection.address}`);

Menu.setApplicationMenu(null);
const waiting = path.join(__dirname, "waiting.html");
const icon = path.join(__dirname, "icon.png");

const isOurs = url => { try { return new URL(url).host === HOST; } catch { return false; } };
const openOutside = url => { if (/^https?:/i.test(url)) shell.openExternal(url); };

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

async function open() {
  const { ask } = require("./network.js").start({ session: session.defaultSession, connection, host: HOST, home: HOME });
  const area = screen.getPrimaryDisplay().workAreaSize;
  const window = new BrowserWindow({ width: Math.round(area.width * .9), height: Math.round(area.height * .9), minWidth: 360, minHeight: 400,
    backgroundColor: "#121419", title: "reComfyUI", icon, webPreferences: { preload: path.join(__dirname, "preload.js") } });
  // "reComfyUIWindow" is how the page knows that it is in a window (web/js/desktop.js).
  window.webContents.setUserAgent(window.webContents.getUserAgent().replace(/ (Electron|reComfyUI|recomfyui-friend)\/\S+/g, "") + " reComfyUIWindow/1");

  // "" when the page can be opened, "key" when the owner changed the key, else "offline".
  const problem = async () => {
    try {
      const { status } = await ask("/recomfy/index.html");
      return status === 200 ? "" : status === 401 ? "key" : "offline";
    } catch { return "offline"; }
  };
  let now = await problem();
  if (now) await window.loadFile(waiting);
  while (now && !window.isDestroyed()) {
    window.webContents.send("problem", now, connection.address);
    await new Promise(done => setTimeout(done, 3000));
    now = await problem();
  }
  if (!window.isDestroyed()) await window.loadURL(PAGE);
}

// The address of a home computer may change; the key and the certificate stay. Only the waiting screen may ask.
ipcMain.handle("move", (event, address) => {
  if (!event.senderFrame.url.startsWith("file:") || !/^[A-Za-z0-9.-]{1,253}:\d{1,5}$/.test(address)) return false;
  fs.writeFileSync(file, JSON.stringify({ ...connection, address }));
  app.relaunch();
  app.exit();
  return true;
});

if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    const [window] = BrowserWindow.getAllWindows().slice(-1);
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(open);
} else app.quit();
