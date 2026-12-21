// Calls `load` whenever the scroll gets near the end of the list, and again after each load if the end is still near.
// (An observer on the last element would fire only once: while it stays near the screen nothing changes for it.)
export function loadNearEnd(scroller, load, distance = 900) {
  const check = () => {
    if (scroller.clientHeight && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < distance) load();
  };
  scroller.addEventListener("scroll", check, { passive: true });
  new ResizeObserver(check).observe(scroller);
  return () => requestAnimationFrame(check); // after the new tiles are laid out
}
