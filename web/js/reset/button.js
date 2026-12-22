// The small "Reset" button that every block of settings has. It resets only its own block.
// `host` is the block or its heading, `note` says what comes back and what stays, `run` does it.
import { t } from "../lang/index.js";

export function addReset(host, note, run) {
  const button = Object.assign(document.createElement("button"), { type: "button", className: "reset", textContent: t("Скинути"), title: t(note) });
  button.addEventListener("click", run);
  host.append(button);
  return button;
}
