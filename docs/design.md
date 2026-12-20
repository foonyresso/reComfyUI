# Design

The look comes from two sheets the user made and put into the project's library ("Gemini_Generated_Image.png"
and "Gemini_Generated_Image (1).png"): glass, soft glow, pastel gradient from cyan through violet to peach, on
dark slate. The sheets are blurry pictures, so everything is redrawn in SVG and CSS instead of being cut out.

- Colours: variables at the top of `web/css/base.css`. Use them, do not add new shades next to them.
- Effects speak about state (working, done, pressed). The user's picture stays the main thing on the page.
- Every animation respects `prefers-reduced-motion`.

## In use

| From the sheets | Where |
| --- | --- |
| App icon | `web/img/icon.svg` (browser tab), `desktop/app/icon.png` (window) |
| Mark and wordmark | `web/img/mark.svg`, the header in `web/index.html` |
| Loading spinner, pulse | `.ring` while the model loads, and the window's waiting screen |
| Loading ring, progress arc with a bright head | `.ring` with `measured`, when there is no draft picture yet |
| Progress bar with the door | `#progress` |
| Generative sparks | `#sparks`, when a picture is ready |
| Hover and press pulse | `#go` |

`icon.svg` is `mark.svg` on a tile: change both together and draw `icon.png` (512×512) from `icon.svg` again,
in a browser, because the glow is an SVG filter that many converters skip.

## For later

| From the sheets | Fits |
| --- | --- |
| Focus corner brackets | dropping an image onto the page, selecting an area |
| Sparkle trail, wave | long jobs, such as upscaling or video |
| Shockwave, ring of generation, vortex | switching between big modes |
| Success burst | a whole batch is finished |
| Pulse core | a small "working" sign when the picture is off screen |
| Energy lines | moving something from one place to another |
| Constellation, orbs, bubbles, orbital dust, light flare | empty screens |
