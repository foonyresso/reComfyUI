// The line under the image: what is happening (middle) and how long the generation takes (right corner).
import { t } from "./lang/index.js";

const line = document.getElementById("status");
const clock = document.getElementById("gentime");
let ticking = 0;

export function status(text = "", isError = false) {
  line.textContent = text;
  line.classList.toggle("error", isError);
}

const show = seconds => { clock.textContent = t("{0}с", seconds.toFixed(1)); };

function halt() {
  clearInterval(ticking);
  delete sessionStorage.recomfyStarted;
}

// The start is kept for this tab, so the count goes on after a live reload.
export function startTimer() {
  halt();
  sessionStorage.recomfyStarted = Date.now();
  resumeTimer();
}

export function resumeTimer() {
  const started = Number(sessionStorage.recomfyStarted);
  if (!started) return;
  const tick = () => show((Date.now() - started) / 1000);
  tick();
  ticking = setInterval(tick, 100);
}

// Without a number of its own the count stops where the clock is.
export function stopTimer(seconds) {
  const started = Number(sessionStorage.recomfyStarted);
  seconds ??= started ? (Date.now() - started) / 1000 : undefined;
  halt();
  if (seconds !== undefined) show(seconds);
}

export function clearTimer() {
  halt();
  clock.textContent = "";
}
