# reComfyUI

A ComfyUI extension that gives people a comfortable, clear interface instead of the node graph.
It uses ComfyUI's own backend and changes nothing in ComfyUI itself. It is meant for many users on
Windows, macOS and Linux, and it is planned to grow large, with many separate features.

Read this file first. Why things are the way they are: [docs/decisions.md](docs/decisions.md).
The user's design references: [docs/design/](docs/design/README.md).

## Hard rules

1. **Never write a path that exists only on somebody's computer.** Every user has ComfyUI in a different
   place. No drive letters, home folders or user names, in code, docs or tests. Allowed:
   - ComfyUI's own folders through its API. In Python: `folder_paths` (`get_filename_list("loras")`,
     `get_full_path`, `get_input_directory`, `get_output_directory`, `get_user_directory`). It also covers
     model folders the user added in `extra_model_paths.yaml`, so never assume `ComfyUI/models`.
     In the page: the lists in `/object_info/<node>`, `/view`, `/upload/image`.
   - The extension's own folder, found from the file itself (`os.path.dirname(os.path.abspath(__file__))`,
     `__dirname`). Do not assume the folder is called `reComfyUI`.
   - `tests/check_paths.py` fails the GitHub check when a direct path gets in.
2. **Do not assume the user's models.** Take what ComfyUI lists, and say clearly when nothing fits.
3. **The interface stays an ordinary web page.** It must work in a browser; the desktop window is only a shell.
4. **Shortcuts work with Cmd on macOS and Ctrl elsewhere**, and use `event.code`, not `event.key`:
   with a Ukrainian or other non-Latin layout `event.key` is a different letter.
5. **Keep the folders tidy.** The user asked for this in particular.
   - The top folder holds only what ComfyUI, GitHub or the user needs to find there.
   - A new file goes into the folder for its kind (table below). A feature that needs several files gets its own
     folder with a clear name, such as `web/js/<feature>/`. No folder for a single file "for the future".
   - No temporary files, test results, copies or old versions, here or anywhere in ComfyUI. Tests write to the
     system's temporary folder. Only `desktop/runtime/` and `__pycache__/` may appear by themselves.
   - Delete what is no longer used in the same commit.
6. **Keep these docs true.** A change that adds, moves or removes something updates this file in the same commit.
7. **Every block and element of the interface is a separate piece.** The user asked for this after a leftover of an
   old design squeezed the text of the prompt box.
   - A block has its own module and its own style file (`web/css/<block>.css`), and its selectors start with the
     block's id or class. A block that needs several files gets its own folder.
   - A block does not change another block's elements. They talk through exports and events.
   - Replacing or removing a block takes everything of the old one with it (HTML, CSS, JS, stored keys, pictures,
     docs) in the same commit. Then check that every element that stays still has its style and its script.
   - `base.css`, `controls.css` and `app.js` still mix blocks: move a block out when you change it.
8. **The extension stands alone.** It takes no files, code or settings from other extensions or programs (other
   interfaces, other custom nodes). What it needs lies in its own folder or comes from ComfyUI's own API. The only
   exception is when the user says so for a particular case.

## Where things are

| Path | What it does |
| --- | --- |
| `__init__.py` | ComfyUI loads it. Serves `web/` at `/recomfy/`, lists file times for live refresh, opens the window (also when ComfyUI starts) |
| `comfy/button.js` | The reComfy button in the left sidebar of ComfyUI's own interface: opens the window, or the page in a tab |
| `web/index.html` | The page |
| `web/css/base.css` | Colours (variables at the top), the image and the prompt |
| `web/css/controls.css` | The left menus, the gear, the switches and the buttons of the prompt box |
| `web/js/tabs.js`, `web/css/tabs.css` | The row of sections above the image and the empty page of the unbuilt ones. `#generation` in `index.html` holds everything of the first tab; any button with `data-view` opens a section |
| `web/js/toolbar.js`, `web/css/toolbar.css` | The editing toolbar in a row, `--gap` under the middle of the image. The chosen tool is `body[data-tool]` (`recomfyTool`) and the `recomfy:tool` event; `choose()` picks one. Groups: zoom, hand and crop (the whole picture); transform, selections, brush, healing brush, eraser; text, shape; undo, redo, apply (tick) and cancel (cross). Undo/redo fire `recomfy:undo` / `recomfy:redo`, `setHistory()` greys them; apply/cancel fire `recomfy:apply` / `recomfy:cancel`, `setPending()` greys them |
| `web/js/settings/`, `web/css/settings/` | The settings window in the middle of the screen: `window.js` (frame and tabs), then one module per tab: `general.js` (autostart; the other switches are `data-key` fields), `interface.js` (language, theme, panels, accent), `lists.js` (which samplers and schedulers are offered), `files.js` (files on the disk with delete, downloads, log) |
| `web/js/downloads/`, `web/css/notice.css` | `store.js` (asks ComfyUI what is downloaded), `parts.js`, `notice.js` (the card at the right when a needed file is missing) |
| `updates/`, `pyproject.toml` | Python side of updating: reads the version from `pyproject.toml` (the one place to bump it), compares with `main` on GitHub, installs with `git fetch` + fast-forward (git checkout) or the repository archive (copy without git; files not in the archive, like the user's tag files, stay). Routes `/recomfy/api/update` |
| `web/js/updates/`, `web/css/updates.css` | `store.js` (versions, steps, skip, restart through ComfyUI-Manager's reboot when it is installed), `notice.js` (the card at the right: update / restart / ignore) |
| `web/js/settings/updates.js`, `web/css/settings/updates.css` | Updates rows of the General tab: version, check now, the skipped version |
| `downloads/` | Python side of downloads: `catalog.json` (address, size, SHA-256, source and licence of every file that can be got; `folder` is a folder of this extension, `comfy` a ComfyUI model folder found through `folder_paths`, such as the ADetailer models in `ultralytics`) and the routes. Only catalog addresses are fetched; the log is `reComfyUI/downloads.json` in ComfyUI's user folder |
| `civitai/` | Python side of the Models tab: lists the model files ComfyUI knows (`/recomfy/api/models`), first reads the files next to the model (`<name>.cm-info.json` and `<name>.preview.*`/`<name>.png|jpg|webp`, type taken from the content; `/recomfy/api/models/preview`), and only for a model without its info file (a picture alone is not enough) asks Civitai by its SHA-256, which `/recomfy/api/civitai/hash` reads first so that the card can show that step; `/recomfy/api/civitai/byhash` finds the Civitai page of a model that is not on this computer by the short hash from a picture (`/recomfy/api/civitai/info`, answers and hashes remembered in `reComfyUI/civitai/` in ComfyUI's user folder), `covers.py` finds the models without a cover (log `missing.json`) and fetches covers from Civitai into the model's folder as `<name>.<jpg|png|webp>` (`/recomfy/api/models/covers`: "fetch missing" or "check all again", which replaces a cover that differs), keeps the user's Civitai key there (`key.txt`; the page can set or clear it, never read it back); `browse.py` searches Civitai for the page and finds a model by file hash (`/recomfy/api/civitai/model-by-hash`) (`/recomfy/api/civitai/search`: query, type, base model, sort, 18+, cursor); `download.py` downloads a chosen version (`/recomfy/api/civitai/download`, needs the key): the page sends only the version id, the server asks Civitai again, picks the ComfyUI folder by the model type through `folder_paths`, writes `.part`, checks the SHA-256, then puts the preview (`<name>.preview.*`) and `<name>.cm-info.json` beside the file |
| `web/js/models/`, `web/css/models/` | The Models tab (second after Generation): `store.js` (file lists, Civitai answers, the active set in `recomfyModelSet`), `sidebar.js` (left menu: the active set as layers, a picture and a name each, LoRAs with a -10..10 slider and number), `grid.js` (tiles by kind with a "+" that adds or removes the model, search, blur of 18+; a tile asks only for what lies beside the model, `info?local=1`: no hashing and no Civitai until the card is opened), `card.js` (Overview/Gallery, trigger words, licence, details; Civitai text is shown as plain text only), `covers.js` (the two cover buttons and progress), `remove.js` ("Delete model" in the card, asks again; the server deletes the file with its info file and pictures, only files ComfyUI lists and only under its model folders), `viewer.js` (a click on a gallery picture: the big picture with arrows and the reactions under it, and beside it Civitai's blocks from `image/` (`author.js`, `tags.js`, `resources.js` with type and LoRA weight, `reactions.js`) above the PNG Info card (`info/panel.js`) built from Civitai's record of the picture, including "send to the generator"; `/recomfy/api/civitai/gallery` gives the model's own pictures in its author's order for the Overview, and the pictures others made, with authors and reactions, for the Gallery), `browse/` (the Civitai browser, swapped in for the library by the "Civitai" button: `filters.js`, `results.js` tiles with "show more", `detail.js` dialog with version choice and the download button, `downloads.js` state of the downloads, `progress.js` one progress line, `api.js`, `view.js`; `web/css/models/browse.css`), `key.js` (the notice that asks for the key, with links that open in the system browser), `view.js` (mount). `web/js/settings/civitai.js` is the key field in the settings window |
| `web/js/theme.js`, `web/css/theme.css` | Applies the chosen theme, panels and accent colour before the first paint |
| `web/js/lang/` | `t()` and the English dictionary (`en.js`, keyed by the Ukrainian text); `page.js` translates `index.html` |
| `sysstats/`, `web/js/sysstats.js`, `web/css/sysstats.css` | The PC load line in the bottom right corner (`CPU 12%  RAM 17.8/47.8 GB  GPU 30% 62°C  VRAM 1.1/10.0 GB`; GPU load and temperature from nvidia-smi, hidden without it), plain muted text, only in Generation, Tagger, Model Merger, 3D and Video; RAM turns red from 80%. Quiet "Free RAM" and "Free VRAM" buttons sit beside their numbers: both call ComfyUI's `POST /free` (RAM: caches and models, VRAM: unload models), refused while the queue is not empty; RAM also calls `POST /recomfy/api/trim` (garbage collection and returning freed memory to the system) Python reads psutil and ComfyUI's `model_management`; route `/recomfy/api/stats`, polled every 2 s |
| `web/js/status.js`, `web/css/status.css` | Beside the Create button: the generation time on top, the state below |
| `web/js/stages.js` | The words for that line while a job runs: the stage and the step, from the node ids of the workflow and ADetailer's messages |
| `web/css/noise.css` | `--noise`, the grain that hides bands on the background |
| `nodes/save.py` | The node that saves the image: WebP (default, quality 80), JPEG or PNG, with the A1111 text in EXIF (PNG: `parameters` chunk), plus `Created` (date and time), `Author` (the nickname from the General settings; the optional node input `author`, sent only when the running node has it) and `Version: reComfyUI <version>` (how other interfaces name theirs), including Model, Model hash (SHA-256, first 10 characters, remembered in `reComfyUI/hashes.json` in ComfyUI's user folder), VAE and LoRA hashes. Chosen in the General tab of the settings window. Needs a ComfyUI restart; until then `workflow.js` falls back to `SaveImage` (PNG).  |
| `web/js/copyimage.js` | The copy button under the image: puts the shown picture on the clipboard as PNG (the clipboard takes no WebP) |
| `web/js/restart.js`, `web/css/restart.css` | The round-arrows button beside the gear: loads the page again, opening animation included (like the logo). Does not restart ComfyUI |
| `reveal/`, `web/js/reveal.js` | The folder button under the image: `POST /recomfy/api/reveal` opens the file manager with the picture selected (only files inside ComfyUI's output, input or temp folder). Elsewhere the picture opens in a tab |
| `metadata/` | Writes the generation time (seconds, from ComfyUI's history) into a finished file without re-encoding it: PNG `recomfy_time` text chunk, JPEG and WebP EXIF ImageDescription `recomfy_time:<s>` |
| `web/css/go.css` | The Create/Stop button |
| `web/css/splash.css` | The opening animation and the logo, also used by the window's waiting screen |
| `web/img/` | `mark.svg` (logo), `icon.svg` (the logo on a tile, browser tab), `icons/` (the user's ready pictures, used as they are; the toolbar, left menu, `gear`, `negative` and the ADetailer/ControlNet icons are PNGs wrapped in `<symbol>`s in `index.html`; the action buttons: `generate` and `stop` are the Create/Stop button; `upscale`, `regenerate`, `merge-checkpoint`, `merge-lora` and `extract-tags` wait for their features). `desktop/app/icon.png` is `icon.svg` at 512×512 |
| `web/js/app.js` | Prompt, Create/Stop, progress, showing the image |
| `web/js/canvas.js`, `web/css/canvas.css` | Image size on screen (1 image pixel = 1 screen pixel, shrunk to fit; `--gap` from the panels), the zoom buttons (100% label, full size with arrows out, fit with arrows in), the mouse wheel (zooms around the pointer, 5%–1600%) and the hand (drag with the left button when the hand tool is chosen, any time with the middle button; moves `#image` with CSS `translate`) |
| `web/js/mode.js`, `web/css/mode.css` | The t2i / i2i switch. The mode is `document.body.dataset.mode` (`recomfyMode`, t2i by default; the switch is two gradient icons with a sliding pill at the top of the left icon column) and every change is announced as the `recomfy:mode` event on `window` (detail `"t2i"` / `"i2i"`; once more after the page loads). In t2i the toolbar has only the hand and the zoom (`data-edit` elements are hidden) |
| `web/js/img2img/`, `web/css/img2img.css`, `tests/img2img.mjs` | i2i: `panel.js` (the block `#i2i` of the base settings, `display: contents` so its parts take their `order` in the settings grid: Resize to / Resize by buttons, the factor slider 0.5–4 with the resulting size, denoise slider, Resize / Fill edges buttons with the blend width (denoise is hidden for Fill edges); the size picker is hidden by `size.css` for Resize by), `plan.js` (sizes: multiples of 64; fill = a smaller picture stays as it is, a bigger one shrinks to fit, the rest is padded; pure), `source.js` (the source: `editorSource()` from `js/editor/index.js` when it exists, else the picture on screen; uploaded to ComfyUI's input folder as `reComfyUI/recomfy-i2i-source.png` and `-mask.png`, overwritten each time), `prepare.js` (source + settings → `own.i2i`, which `app.js` makes before building), `graph.js` (`LoadImage` → `ImageScale` → `VAEEncode` (+ `SetLatentNoiseMask` for the editor's selection); fill: `ImagePadForOutpaint` with a soft mask → `VAEEncodeForInpaint`, denoise 1). `workflow.js` starts the sampler from it instead of the empty latent. Hires fix is off in i2i (its panel is greyed). Batch does not use i2i yet |
| `web/js/editor/`, `web/css/editor/` | The layer editor, only in i2i: `index.js` (mode, `editorSource()` for `img2img/source.js`: flattened PNG + the selection as a black/white mask; every finished picture in `#image` becomes a layer: the first is "Фон", a result of another size scales all layers, a result of a masked run gets that selection as its layer mask, a dropped or pasted file is a centred layer; previews hide the editor), `doc.js` (layers, active layer and the other chosen ones (`picked`, `pickedLayers()`), selection, undo/redo of 40 steps sharing canvases: draw only on `writable()`), `render.js` (layers → one picture: mask, opacity, blend, adjustment layers, the stroke in progress), `adjust.js` (Brightness/contrast, Hue/saturation, Black & white, Invert: canvas filters, colour matrices where they are missing; Gradient: a linear fill over what is below, two colours or one to transparent, angle, with the layer's blend mode), `view.js` (the canvas over `#image`'s box (a picture of another size, after a crop say, sits in its middle over a backdrop), kept in step every frame so zoom and hand work; marching ants; pointer → tool, Alt with brush or text picks a colour; events it does not use go on to `canvas.js`), `tools/` (`brush.js` brush and eraser, also on masks; `select.js` rectangle and lasso, Shift adds, Alt subtracts, `selectPixels()`; `wand.js` magic wand with tolerance and contiguous; `transform.js` free transform of one or several chosen layers: move, scale, rotate, rule-of-thirds grid, always redrawn from the pixels as they were when the box appeared, Enter keeps, Escape takes back; `text.js` text layers typed in place; `picker.js` the colour under the pointer for Alt+click; `heal.js` healing brush; `crop.js` crop frame with the thirds grid, Enter crops all layers and masks, layers keep their pixels outside), `snap.js` (edges and middles stick to the picture's edges and middle and to other layers' bounds, magenta guides, the thirds grid), `pixels.js` (opaque bounds of a canvas, remembered), `inpaint.js` (fills a hole from around it: push-pull, smoothing, a clone of the next stretch corrected by the difference of smooth fills; pure), `repair.js` (healing into the active layer, content-aware fill of the selection onto a new layer), `palette.js` (white, black, then the picture's most common colours), `actions.js` (new, duplicate / layer via copy, delete, order, merge down / visible, mask, adjustment, fill), `clipboard.js` (copy to the system clipboard as PNG, paste as a new layer), `keys.js` (V/Ctrl+T transform, C crop, M L W B J E T H, [ ], Ctrl/Cmd + Z, Shift+Z, Y, J, Shift+J, C, Shift+C, X, A, D, Shift+I, E, Shift+E, Shift+N, [ ]; Delete, Alt+Backspace fill, Shift+Backspace content-aware fill, arrows; a browser keeps Ctrl+T and Ctrl+Shift+N for itself, the window does not), `layers.js` (the layers panel; Ctrl/Cmd+click on a row adds it to the chosen layers, Shift+click chooses a range, delete / duplicate / merge / transform work on all chosen; Ctrl/Cmd+click, left or right, on a picture or mask selects by it), `rail.js` (the icons at the left of the layers; their panels peek on hover and pin on a click: `options.js` tool settings, `props.js` layer properties with the sliders of an adjustment layer; `prefs.js` keeps the tool settings in `recomfyEditorTools`), `confirm.js` (what the tick and the cross, Enter and Escape answer: keep or take back a transform or a crop, finish text; the cross also drops a selection), `adjustments.js` (the adjustment-layer button in the bottom row of the layers panel, its list opens upwards), `store.js` (the layers in IndexedDB `recomfy-editor`, so they survive a reload). `base.css` gives `#stage` `--stage-right`, which `side.css` widens in i2i |
| `web/js/size.js`, `web/css/size.css` | Size picker in the base settings: ratio chips (rectangle icons), long-side chips, height/width with a swap button. Every side is a multiple of 64 (a size chip sets the longer side as asked, the short side is the nearest 64; if that drifts more than 4% from the ratio the long side moves to the closest clean pair); click the active ratio again to step the longer side up by 64 to the next size within 2% of the ratio |
| `web/js/seed.js`, `web/css/seed.css` | Seed row: random (clears the field) and take-from-the-picture-on-screen buttons |
| `web/js/menus.js` | Left menus (hover peeks, click pins), the logo's restart |
| `web/js/options.js` | Remembers every field with `data-key`; `settings()` gives them to the workflow |
| `web/js/dynamic.js` | Dynamic prompts: `{a\|b}`, `{2::a\|b}`, `{2$$a\|b\|c}`, nesting, `__wildcard__`, seeded. Pure functions |
| `nodes/adetailer/` | ADetailer without ultralytics: `yolo.py` runs YOLOv8 detection and segmentation `.pt` files with plain torch (its unpickler maps the ultralytics classes to its own small modules and refuses everything else, so a file cannot run code; YOLOv9 is not supported), `live.py` tells the page what a pass does (`recomfy.adetailer` websocket messages: the picture, the finds with scores, the region being repainted), `node.py` is `ReComfyDetailer`, one pass: detect, filter, offset, dilate/erode, merge, then for each mask crop with padding to the target shape, enlarge, encode, sample with the mask, decode and blend back (A1111's "inpaint only masked"). Registers the `ultralytics` model folder (`models/ultralytics`, `bbox/` and `segm/` inside) unless `extra_model_paths.yaml` already has it. Needs a ComfyUI restart |
| `web/js/adetailer/`, `web/css/adetailer.css` | ADetailer panel: `state.js` (`recomfyAdetailer`: switch and up to 8 passes), `panel.js` (tabs per pass; Face / Hands / Person buttons with icons and Light (n) / Accurate (s), other own detectors in a list; settings in groups Detection, Mask preprocessing, Inpainting with a "?" hint on each; a missing chosen model is offered for download and shown on the missing-file card), `prompt.js` (the prompt and negative of a pass open in a window with `promptField()` from `prompt/editor.js`; empty = main prompt, `[PROMPT]` inserts it), `graph.js` (one `ReComfyDetailer` per pass after the decode; own checkpoint, VAE, sampler, steps, CFG, size when switched on), `live.js` + `web/css/adetailer-live.css` (while a pass runs: a layer over the picture with the whole picture, a thin frame and a "face 0.82" caption on every find, kept inside the picture, and the live preview of the repainted part in its own place; `app.js` hands it the previews), `a1111.js` (reads `ADetailer model`, `ADetailer model 2nd`… back into passes; pure). `nodes/save.py` writes the A1111 ADetailer keys; "Send" in the PNG Info ADetailer group fills the panel |
| `web/js/xyz/`, `web/css/xyz.css`, `tests/xyz.mjs` | The X/Y/Z plot script (Scripts panel, `#xyz`): `values.js` (lists, quotes, ranges `1-5`, `1-10 (+3)`, `0-1 [5]`; pure), `axes.js` (what each axis changes: Seed, Steps, CFG, Sampler, Scheduler, Model, VAE, Clip skip, Prompt S/R, Prompt order, Width, Height, Hires upscaler/upscale/steps/denoise/CFG; pure), `plan.js` (cells, labels, one cell's settings and seed; a model or VAE axis is the outer loop so each file loads once; pure), `choices.js` (lists from ComfyUI), `run.js` (makes the pictures one by one through `app.js`, then the grid; saves it with `/upload/image` into `reComfyUI/xyz-plots/<day>/` in the chosen save format), `grid.js` (canvas drawing: legend, Z sheets side by side, margin; pictures are loaded one at a time; scaled down above 16000 px or 120 Mpx), `panel.js` (three axes and the options, state in `recomfyXyz`). `workflow.js` takes `axisModel`, `axisVae`, `clipSkip` and `noSave` (preview only) from the settings of a cell. Not done: axes the workflow cannot honour (var. seed, sigma, eta, styles). `node tests/xyz.mjs` |
| `web/js/hires/`, `web/css/hires.css` | Hires fix panel (switch, upscaler: Latent or ComfyUI's upscale models, upscale 1-4, steps, denoise, CFG; empty = same as the first pass): `panel.js` (list, greying), `graph.js` (adds the second `KSampler` named `hiresSampler`; with a model: decode, `ImageUpscaleWithModel`, `ImageScale`, encode). `nodes/save.py` writes `Hires upscale`, `Hires steps`, `Hires upscaler`, `Denoising strength`, `Hires CFG Scale` (needs a ComfyUI restart). "Send" in the PNG Info Hires group fills the panel |
| `web/js/scripts.js` | The Scripts panel's list: shows the block with the chosen `data-script` name (`batch`, `xyz`). A script that takes over Create registers `{ id, run(api) }` (`register()`); with it chosen, Create runs it instead of making one picture (`activeScript()`, used by `app.js`, which gives `run` the `api`: `prompt`, `own` (settings), `generate(prompt, own)` for one picture, `stopped()`, `say()`, `step(label, progress)`, `finish(url)`) |
| `web/js/batch/`, `web/css/batch.css`, `tests/batch.mjs` | Batch script (Scripts panel, `#batch`): `parse.js` (the prompt file: blocks split by an empty line, optional `Negative:` line, `#` notes, or one prompt per line when there are no empty lines; pure), `sample.js` (the example file and the instruction copied for a chat model), `run.js` (builds each workflow like a single generation, with its own seed, sends all to ComfyUI's queue, then watches `/queue` and `/history`; state in `recomfyBatch`, so a reload keeps watching; Stop deletes the pending ones and interrupts ours; gives up after 3 refusals in a row; tells `app.js` about each picture with the `recomfy:last` event), `panel.js` (two modes: file of prompts, or the prompt box repeated N times, 2-1000; progress). `node tests/batch.mjs` |
| `web/js/workflow.js` | Picks a model and builds the ComfyUI workflow. `<lora:name:weight>` tags in the prompt (`web/js/prompt/loras.js`) are cut out and applied together with the Models tab's LoRAs, each file once, the tag's weight wins. Settings for each model family are here |
| `web/js/prompt/` | The prompt box, bottom left: `editor.js` (up to 4 fields that continue each other, drag to reorder; negative switch; settings with tabs shown inside the box; Ctrl/Cmd+Up/Down), `weights.js`, `highlight.js` + `colors.js` (a colour for each kind of part, kept in `prefs.colors`), `promptField()` for other blocks, `tags.js` + `tagfile.js` (tag and `__wildcard__` suggestions, `attachTags()` for any box; each tag file has its own switch and place in a priority list; `@artist` finds `artist`) |
| `tags/` | Tag CSV files in the a1111-sd-webui-tagcomplete format (`name,type,count,"aliases"`). The files are not in git: downloaded from the settings or put there by hand. `__init__.py` lists and serves them |
| `web/js/prompt/collapse.js`, `web/css/collapse.css` | The prompt box folds to two lines and a fading third (height only) at the start, on Create and on a click elsewhere, and opens on a click in it |
| `web/js/progress.js`, `web/css/progress.css` | Progress: light running along the edge of the prompt box |
| `web/js/info/` | Image info. `parse.js` + `exif.js` (JPEG, WebP; reads our own `recomfy` PNG chunk, ComfyUI's `prompt` graph, A1111 `parameters`; pure), `groups.js` (sorts the record into spoiler groups: prompt, negative, main, models with one row per file and no hashes, Hires fix, ADetailer, ControlNet, and the shown-only groups "Created" (interface, date, generation time, author) and "Other data"; pure), `panel.js` (the card: closed spoilers, an arrow on every group and row sends just that part to the generator), `scan.js` (matrix code effect), `overlay.js` (the ⓘ button: scan, then the same card on the picture, wide; a click outside or Enter closes it, Enter also starts the generation through `hotkeys.js`), `view.js` (the Metadata tab, `data-view="pnginfo"`: `openPngInfo()` / `closePngInfo()`), `input.js` (Ctrl/Cmd+V and drag-drop; the open screen sets the target), `generation.js` (target for Generation: picture replaces the image, text goes to the prompt), `send.js` ("send to generator"; samplers and schedulers named by other interfaces are matched, a name missing from the list is added; returns a line to show), `pull.js` (the arrow on a model, VAE or LoRA: takes the file into the active set of the Models tab), `missing.js` + `web/css/info/missing.css` (the card at the bottom right (like a chat notification) for files this computer lacks: stays until its × is pressed; "Find" fires `recomfy:models-open`, which the Models tab's `browse/view.js` answers by opening the model by hash through `/recomfy/api/civitai/model-by-hash`, else by searching its name), `clipboard.js`. Styles in `web/css/info/` |
| `web/js/ideas/`, `web/css/ideas.css`, `ideas/` | The Ideas tab (last tab): picture search by tag. `ideas.js` (search, random tag, options, endless scroll; mounted by `tabs.js` with `openIdeas()` / `closeIdeas()`, markup is `#ideas` in `index.html`), `sites.js` (Civitai, Danbooru, Safebooru, Konachan, yande.re: address and answer of each; pictures without tags are dropped), `seeds.js` (200 built-in tags), `grid.js` (wall of tiles), `viewer.js` (full size with the tags, arrows, Esc), `suggest.js` (tags from the tag files), `copy.js` (copy tags with the prompt box's spaces/escape switches; Civitai copies the whole prompt). Python `ideas/` gives `/recomfy/api/ideas?url=`, which fetches only the hosts in `ideas/__init__.py`. Random tag on first opening: a general tag with 10000+ uses from the user's tag files, else the 200 built-in ones. Settings in `recomfyIdeas`. Sites are not tested live from the build machine |
| `web/js/hotkeys.js` | Page-wide keys: F11 and Alt+Enter toggle full screen; Enter outside any field starts Create and closes menus; Escape closes menus and stops a running generation |
| `web/js/live.js` | Live refresh |
| `web/js/state.js` | Copies every `localStorage` key starting with `recomfy` to `reComfyUI-state.json` in ComfyUI's user folder and back |
| `web/js/desktop.js` | The "open in a window" button, shown only in a browser on the same computer |
| `desktop/launch.py` | Downloads Electron once (fixed version, checked sum) into `desktop/runtime/`, starts the window |
| `desktop/app/` | The Electron window (opens at 90% of the main screen): `main.js`, and `waiting.html` shown until ComfyUI answers |
| `reComfyUI.bat`, `reComfyUI.sh` | What the user starts; they find ComfyUI's Python by relative paths |
| `tests/prompt.mjs`, `tests/tags_sample.csv` | `node tests/prompt.mjs`: weights, tag search, colours |
| `tests/info.mjs` | `node tests/info.mjs`: reading image metadata |
| `tests/`, `.github/workflows/window.yml` | The check on macOS, Windows and Linux |

## How it works

- The page talks to ComfyUI directly: `POST /prompt` to start, `/ws` for progress and previews,
  `/history/<id>` for the result, `/queue` and `/interrupt` to stop. `/history` is the source of truth;
  the websocket only makes the page feel faster.
- Results are saved by our `ReComfySave` node (`nodes/save.py`) in ComfyUI's output folder as `<YYYY-MM-DD>/<YYYY-MM-DD_HH-MM-SS>.<ext>` (straight in the output folder, which the user sets with `--output-directory`; the PNG fallback `SaveImage` uses `reComfyUI/img`): a folder for each day, names by the time the generation finished.
- Live refresh: the page asks for the file times in `web/`. Changed CSS is swapped in place, anything else
  reloads the page. A running generation (`sessionStorage`) survives it.
  New features must survive a reload, an app restart and a reboot: keep what the user would miss in a
  `localStorage` key that starts with `recomfy`, and `state.js` does the rest.
- So put as much as possible in `web/`. Only `__init__.py` needs a ComfyUI restart.

## Image info

Every generation sends `extra_data.extra_pnginfo.recomfy` (the prompt as typed, the negative, the seed); our save node
writes it into the PNG next to its own `prompt` chunk. ⓘ in the toolbar and the PNG Info screen read the file again
(`/view` or the dropped file), so images from ComfyUI and A1111 work too. JPEG and WebP are read too (`exif.js`: EXIF UserComment, ComfyUI's `prompt:` tags, JPEG comments, XMP).
New screens take pictures by calling `setTarget()` from `input.js`.

## Dynamic prompts

Own implementation, not the `dynamicprompts` package: it runs in the page (live refresh, no install, same
result everywhere) and is seeded. Wildcards are `.txt` files (one option per line, `#` for notes) in the
`reComfyUI/wildcards/` folder inside ComfyUI's user folder, served by `/recomfy/api/wildcards`; a subfolder
becomes `__folder/name__`. The prompt and the negative are expanded with the seed before the workflow is built.

## Run and test

Page: `http://127.0.0.1:8188/recomfy/` (or the port ComfyUI uses). Window: `reComfyUI.bat` or `reComfyUI.sh`,
with `--comfy-url=http://127.0.0.1:<port>` for another port.

To test without disturbing a running ComfyUI, start a second one from the ComfyUI folder:

    python main.py --port 8190 --disable-all-custom-nodes --whitelist-custom-nodes <this folder's name> --output-directory <temp> --input-directory <temp> --user-directory <temp> --temp-directory <temp> --database-url sqlite:///:memory: --disable-auto-launch

- `python tests/check_paths.py`: direct paths. Instant.
- `python tests/check.py`: the window, with real key presses. It takes over the keyboard for a few seconds,
  so on somebody's computer leave it to GitHub, which runs it on every push.
- GitHub uses a stub instead of ComfyUI. Generation is tested by hand with a real one.

## Conventions

- The interface is English by default, Ukrainian is an option in the settings. Text is written in Ukrainian in the code and translated through `web/js/lang/`: a new string goes into `en.js`
  too, and a string made in JavaScript goes through `t()`. Code, comments, docs and commits are English.
- Plain JavaScript modules and Python's standard library: no build step, nothing for the user to install.
- Everything goes to `main`. No other branches.

## State

Works: image with a prompt box that folds while unused, Create/Stop, live preview and progress, automatic model choice, base settings
(sampler, scheduler, steps, CFG, size, seed; empty means automatic; the negative prompt lives only in the prompt box), live refresh, desktop window,
the logo (a click restarts the page), wordmark, gradient line icons and the opening animation (once per tab, off with "Анімації"), the settings window (general, interface: Ukrainian or English, dark, black or light
theme, panels, accent; samplers and schedulers; files), downloads of tag files and the missing-file card.
The window opens together with ComfyUI unless switched off in the settings window (`reComfyUI.json` in ComfyUI's
user folder) or ComfyUI is started with `--disable-auto-launch`.

i2i mode: switch t2i / i2i, redraw of the picture on screen (or the layer editor's flattened image and selection), Resize to / by, fill of missing edges, denoise; wheel zoom and hand.

Layer editor (i2i): layers with masks and blend modes, adjustment layers, brush, eraser, healing brush, rectangle, lasso and magic wand selection, content-aware fill, free transform, crop, snapping, choosing several layers, text, Alt+click colour picking and palette, copy/paste, undo/redo, Photoshop shortcuts. Not built: shape.

Ideas tab: works; not built: sending tags straight into the prompt box.

Layout only, not wired yet: the sections Tagger, Model Merger, 3D, Video, History and Gallery; the shape tool, ControlNet,
the sound switch. The user sees them marked "скоро" or "ще не працює".

Prompt box: plus adds a field (up to four, joined with commas), minus switches to the negative prompt (shared with the base settings field), the gear turns the box into settings (syntax, autocomplete and tag files, random text). The Create/Stop button is a separate picture button beside the box (`web/img/icons/`; the other buttons are not built). Models tab: tiles and cards come from Civitai (needs internet; a key is asked for where Civitai requires one); the active set feeds the workflow (checkpoint or diffusion model, VAE, text encoder, LoRAs). Not built: downloading models.

Known limits: `reComfyUI.bat` and `.sh` assume port 8188 unless told otherwise; the button in the page knows
the real port. Nobody has tried the window by hand on a Mac or on Linux.
