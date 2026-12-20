// How far the picture is, shown as light running along the edge of the prompt box. The looks are in progress.css.
const light = document.getElementById("progress");

export function busy(on) {
  if (on === light.classList.contains("on")) return;
  light.classList.toggle("on", on);
  done(0);
}

export function done(part) {
  light.style.setProperty("--done", part);
  light.classList.toggle("waiting", !part); // nothing to fill yet: the whole edge breathes
}
