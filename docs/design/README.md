# Design references

The user's sheets, saved for later. **Built: the icon, mark, wordmark, opening animation and the line icons the page uses. Build the rest only when the user asks.**

Style: glass, soft glow, pastel gradient from cyan through violet to peach, thin lines, on dark slate.

| File | What is on it |
| --- | --- |
| `1-logo-and-loading.png` | App icon, mark, wordmark, loading ring, spinner, pulse, sparks, progress bar |
| `2-effects.png` | Particles, rings, waves, energy trails, progress arcs, corner brackets, success burst |
| `3-tool-icons.png` | Icon set: cursors, crop and transform, selection and brushes, adjustments, AI tools, controls, layers |
| `4-line-icons.png` | Line icons, transform handles, selection outlines, pointer icons |
| `5-action-buttons.png` | Seven glass action buttons in a row: Generate, Upscale, Regenerate, Merge to checkpoint, Merge LoRAs, Extract tags, Stop. Built: Generate and Stop, cut out of the sheet (`web/img/generate.png`, `stop.png`) as the picture of the button beside the prompt box. No glow or animation for now |

The sheets are blurry pictures, so redraw elements in SVG and CSS instead of cutting them out. Icons follow
sheets 3 and 4.

`mark.svg` and `icon.svg` change together; draw `icon.png` again in a browser, because the glow is an SVG filter that
many converters skip. Commit `18cc7be` has an unused loading ring, progress bar and sparks for generation.
