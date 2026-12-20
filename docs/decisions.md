# Decisions

Newest last. Add an entry when a choice would otherwise be questioned again.

## A page of its own, not a panel in ComfyUI's interface
The point is to never see the node graph. The page lives at `/recomfy/` and is not registered through
`WEB_DIRECTORY`, because ComfyUI would then load our scripts into its own interface.

## The workflow is built in the page
`web/js/workflow.js` rather than Python, so that changes show without restarting ComfyUI.

## Electron for the window
A browser keeps Ctrl/Cmd+T, W and N for itself, and the interface needs them. pywebview is lighter, but uses a
different engine on each system; the window has to behave the same on Windows, macOS and Linux.
Electron's default menu is removed because it takes shortcuts away from the page. macOS keeps the app and
edit menus: without them quitting and copy/paste stop working there.

## Electron is downloaded on the first start
About 150 MB, so it is not in the repository. It comes from Electron's GitHub release; the version and
checksums are fixed in `desktop/launch.py` and are changed together.

## Ubuntu 24.04 and newer ask for one administrator command
They block Electron's sandbox. `launch.py` shows the command instead of quietly turning the sandbox off.

## The window opens with ComfyUI
Asked for by the user, on by default. The switch is stored by ComfyUI (`reComfyUI.json` in its user folder),
not in the browser, because Python reads it before any page is open.

## Dynamic prompts are our own code
The `dynamicprompts` package would need installing into each user's ComfyUI Python and would run in
Python, away from the page and its seed. About 150 lines of JavaScript cover the same syntax, and wildcard
files live in ComfyUI's user folder so updates of the extension never touch them.

## Tag files are downloaded, not committed
They are tens of megabytes and not ours. `downloads/catalog.json` points at one fixed commit of
a1111-sd-webui-tagcomplete (MIT) with a SHA-256 for each file, so what arrives is what was looked at.
Nothing is downloaded until the user presses the button, and the address is shown beside it.

## Translation is keyed by the Ukrainian text
No key names to invent or keep in step: the page stays readable as written, and `t()` returns the text itself
when a dictionary lacks it.

## What the page remembers is also kept by ComfyUI
The browser copy (`localStorage`) alone is lost with another port or browser, and may not reach the disk when the
computer is switched off. `state.js` mirrors every `recomfy` key to the user folder, so features only have to use
`localStorage`.

## Updates compare the version in `pyproject.toml`, not commits
One number the user can read, bumped on purpose. The check looks at `pyproject.toml` on `main`; a git checkout is
updated with a fast-forward only (never overwrites own edits, never falls back to the archive), a copy without git
with the repository archive. ComfyUI has no restart route of its own, so the restart button uses ComfyUI-Manager's
when it exists and otherwise asks the user to restart.
