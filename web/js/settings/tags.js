// The Tags tab of the settings window: tags that are not copied or sent on (js/tags/banned.js).
import { banned, setBanned, resetBanned } from "../tags/banned.js";

const box = document.getElementById("tags-banned");
const show = () => { box.value = banned().join("\n"); };

// Saved as it is typed; the box keeps what was typed (an empty line while typing), the list is cleaned when the tab is left.
box.addEventListener("input", () => setBanned(box.value.split(/[\n,]/)));
box.addEventListener("blur", show);
document.getElementById("tags-reset").addEventListener("click", () => { resetBanned(); show(); });
document.getElementById("settings").addEventListener("opened", show);
show();
