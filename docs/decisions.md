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

## ADetailer runs YOLOv8 without ultralytics
ComfyUI has no face or hand detector, and ultralytics is a large AGPL package the user would have to install into
ComfyUI's Python. The ADetailer models are YOLOv8 files, whose forward pass is about a hundred lines of torch. So
`nodes/adetailer/yolo.py` loads the pickled file with an unpickler that maps the ultralytics layers to its own
modules and refuses anything else (safer than a plain `torch.load`), and gives the same boxes and masks as
ultralytics. The models are the Bingsu/adetailer files (Apache-2.0), fetched through the catalog into
`models/ultralytics`, where ADetailer-style tools keep them; nothing is read from other programs' folders.

A pass runs exactly the steps that are set; denoise only says how strong the change is (ComfyUI's own `denoise`).
A1111 and Forge run `steps * denoise` steps plus one (11 at 0.25 are 3), so their pass is faster. The user was shown
the difference and chose this on purpose: do not "fix" it. Fewer steps for speed: the pass's own steps field.

## The X/Y/Z plot is made in the page, picture by picture
Each cell is an ordinary generation sent through the same path as Create, so Hires fix, ADetailer, LoRAs and the
Models tab apply to every cell. The grid is drawn on a canvas (pictures loaded one at a time) and uploaded to the
output folder with `/upload/image`; no node and no ComfyUI restart is needed. Cells are saved or only previewed
("Save every picture"). A script that takes over Create registers `{ id, run(api) }` in `web/js/scripts.js`.

## The Ideas tab asks the sites through ComfyUI's Python
The browser cannot ask these sites directly (some send no CORS headers, some want a user agent). `/recomfy/api/ideas`
fetches an address the page builds, only for a fixed list of hosts, and only from the extension's own page on this
computer. The sites are Civitai, Danbooru, Safebooru, Konachan and yande.re: they need no key. Gelbooru and Rule34
now need one, so they are left out. Pictures without tags are never shown.

## Where pictures are saved
Asked for by the user: txt2img, i2i and inpaint each have a switch and a folder of their own (one shared folder was
tried first and was not what was meant); empty means the usual txt2img or img2img folder. "Save" without a question and "Save as" opening at the same place. The folder is kept on the server, so a
workflow sent over the network cannot write elsewhere. ComfyUI's `/view` only reaches its own folders, hence our
`/recomfy/api/save/view`. The window for choosing is tkinter in a separate process: a web page cannot open the
system's window at a given folder.

## The tagger uses onnxruntime
The three models the user asked for are published as ONNX files, and plain torch cannot run them. `onnxruntime` is the
one package ComfyUI does not bring itself. It is not in a `requirements.txt`, because installing it blindly can break a
GPU build of it that another node uses; when it is missing the Tagger tab says so and everything else works.
The model's weights are its confidence, 0.35 to 1, and the boost doubles the written number (asked for by the user).

## The friend's program goes through a door of its own
Asked for by the user: a friend generates on this computer over the internet, with a program sent as an archive, no
installer and no password. ComfyUI has no login and other extensions add addresses to it, so it is never opened with
`--listen`; `guest/door.py` listens on another port and only the addresses listed there exist. Hiding a button in the
page is not protection: what the friend may not do is refused by the door. The key lies in the archive; "Change the key"
makes old archives useless. The certificate is self-made and the program trusts only that one, so no domain is needed.
The page comes from this computer, so the friend's program never has to be updated for a new version of the interface.

The user's choices: no updates, Civitai browser, model deletion, Files tab or unbuilt tabs; covers, missing files
(`downloads/catalog.json` only), Free RAM/VRAM and the PC load stay, and so does a restart of ComfyUI for when it hangs.
The tagger's models (over a gigabyte) are not downloaded for the friend. Pictures of the friend stay only in ComfyUI's
temporary folder here; their program saves them. The restart cannot help when the whole process is frozen or gone:
that would need a separate watcher process.

## Default generation settings come from the user's own picture
Asked for by the user: the settings of their latest picture (euler, simple, 8 steps, CFG 1, 896x1536, Hires fix 1.5 with
8 steps at 0.35) are the defaults, with a random seed. They suit fast (distilled) models; an ordinary checkpoint needs more
steps and CFG, and an emptied field is still automatic. Only a new install is filled with them: mixing them into settings
somebody already has would spoil their pictures. "Auto" takes the model of that picture when the computer has it, because
the steps and CFG suit that model; a model somebody chose is kept. Every block of settings has its own Reset button (also asked for)
instead of one for everything.

## "Surprise me" is word banks and rules, not a language model
Asked for by the user after a chat model kept inventing the same character. Real chance plus a memory of the recent
choices gives the variety; nothing to install and it works offline. The price: the user's own words cannot steer it.
The structure of the prompt is the user's: a line for each group (look, clothes, accessories, pose, camera, place, light,
a fixed closing line), taken from their tagging instructions but written in sentences, because they asked for no tags. It
replaced their first form (three short lines and a paragraph), which made all results read alike. Poses always give the
hands and the legs something to do: characters that merely walk or stand annoyed the user. So is the focus: alluring
characters like in mobile games. They wear a top and a bottom or one piece, nothing see-through. The build line always
describes a grown body; "adult" and "mature" are not written, because they push the models to people around forty.

The first version filled the same 24 places in every prompt (100 to 140 words), mostly with ready phrases, and after some
dozens of presses the user saw the same characters and camera angles again. So now a prompt has a random length and focus,
parts are left out, phrases are built from small pieces, each character has a motif of its own, half of them move and get
wilder cameras, and of six variants the least familiar one is shown. Longer lists alone would not have helped: the
sameness came from the fixed set of places.
