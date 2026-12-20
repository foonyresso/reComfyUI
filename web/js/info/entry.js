// The way into the PNG Info screen. A tab bar replaces this button: it only has to call openPngInfo().
import { openPngInfo } from "./view.js";

document.getElementById("pnginfo-open").addEventListener("click", openPngInfo);
