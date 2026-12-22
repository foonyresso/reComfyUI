// Only the waiting screen gets something from the program; the owner's page is an ordinary page.
const { contextBridge, ipcRenderer } = require("electron");

if (location.protocol === "file:") contextBridge.exposeInMainWorld("friend", {
  onProblem: run => ipcRenderer.on("problem", (event, ...details) => run(...details)),
  move: address => ipcRenderer.invoke("move", address),
});
