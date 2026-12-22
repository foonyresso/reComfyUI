// The folder button under the image: opens the file manager with the shown picture selected.
// A picture that is not in ComfyUI's folders (dropped in), or a browser on another computer, opens in a new tab instead.
import { fileOf } from "./save/urls.js";

const button = document.getElementById("reveal");

button.addEventListener("click", async event => {
  event.preventDefault();
  const file = fileOf(button.href);
  try {
    const response = file && await fetch("api/reveal", { method: "POST",
      headers: { "X-reComfyUI": "1" }, body: JSON.stringify(file) });
    if (response?.ok) return;
  } catch { /* opened as a picture below */ }
  window.open(button.href, "_blank");
});
