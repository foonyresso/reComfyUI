// Drives the real window (desktop/app/main.js) against a stub ComfyUI, with key presses sent through the system.
// Run by tests/check.py. "--control" gives the window an ordinary menu: there Cmd/Ctrl+W must close it,
// which proves that the key presses are real and that our own menu is what keeps them for the page.
const { app, clipboard, Menu } = require("electron");
const { execFileSync } = require("child_process");
const fs = require("fs"), http = require("http"), path = require("path");

const WEB = path.join(__dirname, "..", "web");
const PORT = 8199;
const control = process.argv.includes("--control");
const mac = process.platform === "darwin";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = false;

function report(name, ok, detail = "") {
  if (!ok) failed = true;
  console.log(`RESULT ${ok ? "ok" : "FAIL"} ${control ? "control: " : ""}${name}${detail && ` (${detail})`}`);
}

async function until(check, seconds = 10) {
  const end = Date.now() + seconds * 1000;
  let value;
  while (!(value = await check()) && Date.now() < end) await sleep(100);
  return value;
}

const server = http.createServer((request, response) => {
  const url = request.url.split("?")[0];
  if (url === "/recomfy/api/files") return response.end("{}");
  const file = path.join(WEB, url.replace(/^\/recomfy\//, "") || "index.html");
  if (!url.startsWith("/recomfy/") || !fs.existsSync(file)) return response.writeHead(404).end();
  const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp" }[path.extname(file)];
  if (!type) return response.writeHead(500).end("no type for " + file); // a missing type must fail loudly, not crash the window
  response.writeHead(200, { "Content-Type": type }).end(fs.readFileSync(file));
});

function press(letter) {
  if (mac) return execFileSync("osascript", ["-e", `tell application "System Events" to keystroke "${letter}" using command down`]);
  if (process.platform === "linux") return execFileSync("xdotool", ["key", `ctrl+${letter}`]);
  const vk = letter.toUpperCase().charCodeAt(0);
  const script = `
    Add-Type 'using System;using System.Runtime.InteropServices;public class K{[DllImport("user32.dll")]public static extern void keybd_event(byte v,byte s,uint f,IntPtr x);[DllImport("user32.dll")]public static extern uint MapVirtualKey(uint c,uint t);}'
    $s=[byte][K]::MapVirtualKey(${vk},0)
    [K]::keybd_event(17,29,0,0);[K]::keybd_event(${vk},$s,0,0);[K]::keybd_event(${vk},$s,2,0);[K]::keybd_event(17,29,2,0)`;
  execFileSync("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")],
    { stdio: "ignore" }); // PowerShell writes progress without a line end, which would swallow our RESULT lines
}

async function run(window) {
  let closed = false;
  window.on("closed", () => { closed = true; });
  const page = window.webContents, js = code => page.executeJavaScript(code);

  if (!control) report("waiting screen before ComfyUI starts", await until(() => page.getURL().startsWith("file:") && !page.isLoading()));
  server.listen(PORT, "127.0.0.1");
  report("page opens", await until(() => page.getURL().includes("/recomfy/") && !page.isLoading(), 20));
  await js(`window.keys=[];addEventListener("keydown",e=>{if(e.metaKey||e.ctrlKey)keys.push((e.metaKey?"Cmd+":"Ctrl+")+e.code)},true);0`);
  app.focus({ steal: true });
  window.focus();
  page.focus();
  report("window is in front", await until(() => window.isFocused()));

  // On GitHub's Mac and virtual Linux screen the window says it is in front a moment before keys really get to it.
  // Wait with a harmless key, so that the real ones are each pressed only once.
  if (mac || process.platform === "linux") {
    await js(`addEventListener("keydown",e=>{if(e.key==="Shift")window.ready=true},true);0`);
    await until(async () => {
      if (mac) execFileSync("osascript", ["-e", 'tell application "System Events" to key code 56']);
      else execFileSync("xdotool", ["key", "shift"]);
      await sleep(200); return js("window.ready"); });
  }

  if (control) {
    Menu.setApplicationMenu(Menu.buildFromTemplate([...(mac ? [{ role: "appMenu" }] : []), { label: "File", submenu: [{ role: "close" }] }]));
    await sleep(500);
    press("w");
    return report("an ordinary menu closes the window on W", await until(() => closed, 5));
  }

  for (const letter of ["t", "w", "n"]) {
    const wanted = `${mac ? "Cmd" : "Ctrl"}+Key${letter.toUpperCase()}`;
    press(letter);
    const got = await until(async () => !closed && js(`keys.includes("${wanted}")`), 5);
    report(`${wanted} reaches the page`, got && !closed, closed ? "window closed" : got ? "" : `page got: ${await js("keys.join()") || "nothing"}`);
    if (closed) return;
  }

  clipboard.writeText("paste works");
  await js(`document.getElementById("prompt").focus()`);
  press("v");
  report("paste into the prompt", await until(() => js(`document.getElementById("prompt").value==="paste works"`), 5));
  report("no browser button inside the window", await js(`document.getElementById("window").hidden`));
  if (process.env.WINDOW_SHOT) fs.writeFileSync(process.env.WINDOW_SHOT, (await page.capturePage()).toPNG());
}

app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "recomfy-check-")));
setTimeout(() => { report("finished in time", false); app.exit(1); }, 90000);
process.argv.push(`--comfy-url=http://127.0.0.1:${PORT}`);
require("../desktop/app/main.js");
app.removeAllListeners("window-all-closed");
app.on("window-all-closed", () => {});
app.once("browser-window-created", (event, window) => run(window)
  .catch(error => report("no errors", false, error.message))
  .finally(() => app.exit(failed ? 1 : 0)));
