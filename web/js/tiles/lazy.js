// Tiles that keep their picture only while they are near the screen, so that a long scroll does not fill the memory.
// A tile far away keeps its size (the box stays, the picture is dropped) and gets its picture back when it comes close.
// A picture fades in when it has loaded; the tile shows a shimmer until then (web/css/tiles.css).
export function lazyTiles(scroller, margin = 1200) {
  const seen = new IntersectionObserver(entries => {
    // A tab that is hidden shows nothing, so every tile looks far away: they keep their pictures until it comes back.
    if (!scroller.getClientRects().length) return;
    for (const { target, isIntersecting } of entries) (isIntersecting ? wake : sleep)(target);
  }, { root: scroller, rootMargin: `${margin}px 0px` });

  function sleep(tile) {
    // A tile that is as high as its picture would collapse without it.
    if (getComputedStyle(tile).aspectRatio === "auto") tile.style.minHeight = `${tile.offsetHeight}px`;
    for (const img of tile.querySelectorAll("img[src]")) {
      img.dataset.src = img.getAttribute("src");
      img.removeAttribute("src");
    }
    tile.classList.remove("shown");
  }
  function wake(tile) {
    for (const img of tile.querySelectorAll("img[data-src]")) {
      img.src = img.dataset.src;
      delete img.dataset.src;
    }
  }

  return {
    // `n` staggers the entrance of the tiles that arrive together.
    watch(tile, n = 0) {
      tile.classList.add("lazy-tile");
      tile.style.setProperty("--n", Math.min(n, 11));
      tile.addEventListener("load", () => tile.classList.add("shown"), true);
      tile.addEventListener("error", () => tile.classList.add("shown"), true);
      seen.observe(tile);
    },
    clear() { seen.disconnect(); },
  };
}
