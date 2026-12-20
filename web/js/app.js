import { buildWorkflow, SIZE } from "./workflow.js";
import { expand, loadWildcards } from "./dynamic.js";
import { positivePrompt, prefs } from "./prompt/editor.js";
import { settings } from "./options.js";

const $ = id => document.getElementById(id);
const [form, editors, go, bar, statusLine, image, empty] =
  ["form", "editors", "go", "bar", "status", "image", "empty"].map($);
const boxes = () => [...editors.querySelectorAll("textarea")];

// Kept for this tab, so a live reload in the middle of a generation loses nothing.
const clientId = sessionStorage.recomfyClient ??= Array.from(crypto.getRandomValues(new Uint8Array(16)),
  b => b.toString(16).padStart(2, "0")).join("");
let job = sessionStorage.recomfyJob || null;
let sending = false;
let stopAsked = false;
let previewUrl = null;

function status(text = "", isError = false) {
  statusLine.textContent = text;
  statusLine.classList.toggle("error", isError);
}

function refreshButton() {
  const busy = sending || job;
  go.title = busy ? "Зупинити" : "Створити";
  go.setAttribute("aria-label", go.title);
  go.classList.toggle("stop", !!busy);
  if (!busy) bar.style.width = 0;
}

function setJob(id) {
  job = id;
  if (id) sessionStorage.recomfyJob = id;
  else delete sessionStorage.recomfyJob;
  refreshButton();
}

// The toolbar's "save" and "open" links.
function link(url) {
  for (const a of document.querySelectorAll("[data-image]")) {
    if (url) a.href = url;
    else a.removeAttribute("href");
  }
}

function show(url, isPreview = false) {
  // A preview is much smaller than the result, so it is stretched to the size that was asked for.
  image.dataset.size = isPreview ? sessionStorage.recomfySize ?? "" : "";
  image.src = url;
  image.hidden = false;
  link(isPreview ? null : url);
  empty.hidden = true;
  if (previewUrl && previewUrl !== url) URL.revokeObjectURL(previewUrl);
  previewUrl = isPreview ? url : null;
}

function showLast() {
  if (localStorage.recomfyLast) show(localStorage.recomfyLast);
  else {
    image.hidden = true;
    empty.hidden = false;
    link(null);
  }
}

function fail(text) {
  setJob(null);
  showLast();
  status(text, true);
}

async function post(url, body) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function start() {
  const prompt = positivePrompt().trim();
  if (!prompt) return boxes()[0].focus();
  sending = true;
  stopAsked = false;
  shrink(true);
  document.activeElement?.blur();
  refreshButton();
  status("Готую модель…");
  try {
    const own = settings();
    sessionStorage.recomfySize = `${own.width || SIZE}x${own.height || SIZE}`;
    // Dynamic prompts: {a|b} and __wildcards__ are resolved with the seed, so the same seed gives the same image.
    own.seed = Number(own.seed) || Math.floor(Math.random() * 2 ** 32);
    const options = { seed: own.seed, wildcards: await loadWildcards(true), missing: [] };
    const text = prefs.dynamic ? expand(prompt, options) : prompt;
    if (own.negative && prefs.dynamic) own.negative = expand(own.negative, options);
    if (options.missing.length) status(`Немає списку: ${options.missing.map(n => `__${n}__`).join(", ")}`);
    const response = await post("/prompt", { client_id: clientId, prompt: await buildWorkflow(text, own) });
    const answer = await response.json();
    if (!response.ok) {
      const detail = Object.values(answer.node_errors ?? {})[0]?.errors?.[0];
      throw new Error(detail ? `${detail.message}: ${detail.details}` : answer.error?.message ?? "ComfyUI не прийняв завдання");
    }
    sending = false;
    setJob(answer.prompt_id);
    if (stopAsked) await stop();
  } catch (error) {
    sending = false;
    fail(error instanceof TypeError ? "ComfyUI не відповідає. Перевір, чи він запущений." : error.message);
  }
}

async function stop() {
  stopAsked = true;
  status("Зупиняю…");
  if (!job) return;
  const id = job;
  try {
    await post("/queue", { delete: [id] });
    await post("/interrupt", { prompt_id: id });
  } catch { /* check() reports a lost server */ }
  check();
}

// The history is the source of truth; websocket messages only make the page feel faster.
let checking = false;
async function check() {
  if (!job || checking) return;
  checking = true;
  const id = job;
  try {
    // The queue is read first: a job that ends between the two requests is then found in the history.
    const queue = await (await fetch("/queue")).json();
    const entry = (await (await fetch(`/history/${id}`)).json())[id];
    if (id !== job) return;
    if (entry) {
      const file = Object.values(entry.outputs ?? {}).flatMap(o => o.images ?? [])[0];
      const messages = entry.status?.messages ?? [];
      const error = messages.find(m => m[0] === "execution_error");
      if (file) {
        localStorage.recomfyLast = `/view?${new URLSearchParams({ filename: file.filename, subfolder: file.subfolder, type: file.type })}`;
        setJob(null);
        showLast();
        status();
      } else if (error) fail(`Помилка: ${error[1].exception_message}`);
      else { setJob(null); showLast(); status("Зупинено"); }
      return;
    }
    const waiting = [...queue.queue_running, ...queue.queue_pending].some(item => item[1] === id);
    if (!waiting) { setJob(null); showLast(); status(stopAsked ? "Зупинено" : "Завдання зникло. Спробуй ще раз.", !stopAsked); }
    else if (!stopAsked && queue.queue_pending.some(item => item[1] === id)) status("Чекаю на чергу…");
  } catch {
    status("ComfyUI не відповідає. Чекаю…", true);
  } finally {
    checking = false;
  }
}

function connect() {
  const socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?clientId=${clientId}`);
  socket.binaryType = "arraybuffer";
  socket.onopen = check;
  socket.onclose = () => setTimeout(connect, 2000);
  socket.onmessage = ({ data }) => {
    if (!job) return;
    if (data instanceof ArrayBuffer) {
      const view = new DataView(data);
      if (view.getUint32(0) !== 1 || settings().preview === false) return;
      const type = view.getUint32(4) === 2 ? "image/png" : "image/jpeg";
      return show(URL.createObjectURL(new Blob([data.slice(8)], { type })), true);
    }
    const message = JSON.parse(data);
    if (message.data?.prompt_id !== job) return;
    if (message.type === "progress" && !stopAsked) {
      const part = message.data.value / message.data.max;
      bar.style.width = `${part * 100}%`;
      status(part < 1 ? `Малюю… ${Math.round(part * 100)}%` : "Майже готово…");
    } else if (/^execution_(success|error|interrupted)$/.test(message.type)) check();
  };
}

// Small is one line in a narrow box. Kept over a live reload.
function shrink(small) {
  if (form.classList.contains("small") === small) return;
  const list = boxes();
  const from = `${list[0].offsetHeight}px`;
  // The height the text will need is measured at the final width, before anything moves.
  form.style.transition = "none";
  for (const box of list) box.style.transition = "none";
  form.classList.toggle("small", small);
  for (const box of list) box.style.height = "auto";
  const to = `${small ? list[0].offsetHeight : Math.max(...list.map(box => box.scrollHeight))}px`;
  form.classList.toggle("small", !small);
  for (const box of list) box.style.height = from;
  list[0].offsetHeight; // applies the starting size, so that the change from it is animated
  form.style.transition = "";
  form.classList.toggle("small", small);
  for (const box of list) { box.style.transition = ""; box.style.height = to; box.scrollTop = 0; }
  if (small) sessionStorage.recomfySmall = "1";
  else delete sessionStorage.recomfySmall;
}

// All fields are as high as the longest text.
function fit() {
  if (form.classList.contains("small")) return;
  const list = boxes();
  for (const box of list) box.style.height = "auto";
  const height = `${Math.max(...list.map(box => box.scrollHeight))}px`;
  for (const box of list) box.style.height = height;
}

form.addEventListener("submit", event => {
  event.preventDefault();
  if (sending || job) stop();
  else start();
});
editors.addEventListener("input", fit);
addEventListener("resize", fit);
form.addEventListener("pointerdown", event => {
  if (!go.contains(event.target)) shrink(false);
});
editors.addEventListener("beforeinput", () => shrink(false));
editors.addEventListener("keydown", event => {
  if (!["Enter", "NumpadEnter"].includes(event.code) || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!sending && !job) start();
});
image.addEventListener("error", () => {
  if (previewUrl || !localStorage.recomfyLast) return;
  delete localStorage.recomfyLast; // the file was deleted from the output folder
  showLast();
});

fit();
if (localStorage.recomfySmall) shrink(true);
showLast();
refreshButton();
if (job) status("Малюю…");
connect();
setInterval(check, 2000);
