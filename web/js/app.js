import { buildWorkflow, SIZE } from "./workflow.js";
import { expand, loadWildcards } from "./dynamic.js";
import { positivePrompt, prefs } from "./prompt/editor.js";
import { settings } from "./options.js";
import * as progress from "./progress.js";
import { status, startTimer, resumeTimer, stopTimer, clearTimer } from "./status.js";
import { t } from "./lang/index.js";
import { onAdetailer, takePreview, stopLive } from "./adetailer/live.js";
import { takeInpaintPreview, stopInpaint } from "./inpaint/live.js";
import { nodeText, stepText, adetailerText } from "./stages.js";
import { finalSize } from "./hires/graph.js";
import { activeScript } from "./scripts.js";
import { prepareI2i } from "./img2img/prepare.js";

const $ = id => document.getElementById(id);
const [form, editors, go, image, empty] = ["form", "editors", "go", "image", "empty"].map($);
const boxes = () => [...editors.querySelectorAll("textarea")];

// Kept for this tab, so a live reload in the middle of a generation loses nothing.
const clientId = sessionStorage.recomfyClient ??= Array.from(crypto.getRandomValues(new Uint8Array(16)),
  b => b.toString(16).padStart(2, "0")).join("");
let job = sessionStorage.recomfyJob || null;
let sending = false;
let stopAsked = false;
let previewUrl = null;
// A script (Scripts panel) makes several pictures: `scripted` while it runs, `waiter` is the picture it waits for.
let scripted = false;
let waiter = null;
let prefix = "";   // in front of the stage text, such as "3/12"
let scale = null;  // turns the progress of one picture into the progress of the whole script

function refreshButton() {
  const busy = sending || job || scripted;
  go.title = t(busy ? "Зупинити" : "Створити");
  go.setAttribute("aria-label", go.title);
  go.classList.toggle("stop", !!busy);
  progress.busy(!!busy);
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

// A preview is much smaller than the result, so it is stretched to the size that was asked for. A preview of
// another shape (an ADetailer pass shows its square crop) keeps its own shape inside that size.
function previewSize(url) {
  const asked = (sessionStorage.recomfySize ?? "").split("x").map(Number);
  return new Promise(resolve => {
    const probe = new Image();
    probe.onload = () => {
      const [w, h] = asked, { naturalWidth: pw, naturalHeight: ph } = probe;
      if (!w || !h || !pw || !ph || Math.abs(pw / ph - w / h) < 0.02 * (w / h)) return resolve(w && h ? `${w}x${h}` : "");
      const scale = Math.min(w / pw, h / ph);
      resolve(`${Math.round(pw * scale)}x${Math.round(ph * scale)}`);
    };
    probe.onerror = () => resolve(sessionStorage.recomfySize ?? "");
    probe.src = url;
  });
}

let shown = 0; // a preview measured after a newer picture was shown is dropped
async function show(url, isPreview = false) {
  const turn = ++shown;
  const size = isPreview ? await previewSize(url) : "";
  if (isPreview && (!job || turn !== shown)) return URL.revokeObjectURL(url);
  if (!isPreview) { stopLive(); stopInpaint(); } // the finished picture, or the last one again
  image.dataset.size = size;
  delete image.dataset.meta; // a new picture has its own metadata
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
  clearTimer();
  setJob(null);
  showLast();
  status(text, true);
}

async function post(url, body) {
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

// Resolves {a|b} and __wildcards__ with the seed, builds the workflow and gives it to ComfyUI. Returns the job id.
async function send(prompt, own) {
  // i2i: the picture on screen (or the editor's layers) goes into ComfyUI first, and it also decides the size.
  if (document.body.dataset.mode !== "t2i" && !own.i2i) {
    status(t("Готую картинку для i2i…"));
    own.i2i = await prepareI2i(own);
  }
  // The preview of the first pass is shown at the size of the finished picture, Hires fix included.
  const final = own.i2i ? { width: own.i2i.width, height: own.i2i.height } : finalSize(own, Number(own.width) || SIZE, Number(own.height) || SIZE);
  sessionStorage.recomfySize = `${final.width}x${final.height}`;
  // Dynamic prompts: {a|b} and __wildcards__ are resolved with the seed, so the same seed gives the same image.
  own.seed = own.seed === undefined || own.seed === "" ? Math.floor(Math.random() * 2 ** 32) : Number(own.seed);
  const options = { seed: own.seed, wildcards: await loadWildcards(true), missing: [] };
  const text = prefs.dynamic ? expand(prompt, options) : prompt;
  if (own.negative && prefs.dynamic) own.negative = expand(own.negative, options);
  if (prefs.dynamic) own.adetailerExpand = text => expand(text, options); // the prompts of the ADetailer passes
  if (options.missing.length) status(t("Немає списку: {0}", options.missing.map(n => `__${n}__`).join(", ")));
  // ComfyUI saves "extra_pnginfo" into the PNG: the prompt as typed, so ⓘ can show it with {a|b} and __lists__.
  const record = { positive: prompt, negative: settings().negative || "", settings: { seed: own.seed } };
  const response = await post("/prompt", { client_id: clientId, prompt: await buildWorkflow(text, own),
    extra_data: { extra_pnginfo: { recomfy: record } } });
  const answer = await response.json();
  if (!response.ok) {
    const detail = Object.values(answer.node_errors ?? {})[0]?.errors?.[0];
    throw new Error(detail ? `${detail.message}: ${detail.details}` : answer.error?.message ?? t("ComfyUI не прийняв завдання"));
  }
  return answer.prompt_id;
}

const viewUrl = file => `/view?${new URLSearchParams({ filename: file.filename, subfolder: file.subfolder, type: file.type })}`;

async function start() {
  const prompt = positivePrompt().trim();
  if (!prompt) return boxes()[0].focus();
  const script = activeScript();
  if (script) return runScript(script, prompt);
  sending = true;
  stopAsked = false;
  document.activeElement?.blur();
  refreshButton();
  status(t("Готую модель…"));
  startTimer();
  try {
    // A copy: the seed and negative filled in below must not become settings.
    const id = await send(prompt, { ...settings() });
    sending = false;
    setJob(id);
    if (stopAsked) await stop();
  } catch (error) {
    sending = false;
    fail(error instanceof TypeError ? t("ComfyUI не відповідає. Перевір, чи він запущений.") : error.message);
  }
}

// One picture for a script: resolves { url } when it is made, or { stopped: true }. Errors are thrown.
async function generate(prompt, own) {
  if (stopAsked) return { stopped: true };
  const id = await send(prompt, { ...own });
  const done = new Promise(resolve => { waiter = resolve; });
  setJob(id);
  if (stopAsked) await stop();
  const result = await done;
  if (result.error) throw new Error(result.error);
  return result;
}

// Ends the picture a script waits for. Returns true when there was one.
function release(result) {
  const resolve = waiter;
  if (!resolve) return false;
  waiter = null;
  setJob(null);
  resolve(result);
  return true;
}

async function runScript(script, prompt) {
  scripted = true;
  stopAsked = false;
  document.activeElement?.blur();
  refreshButton();
  status(t("Готую модель…"));
  startTimer();
  const api = {
    prompt, own: { ...settings() }, generate, stopped: () => stopAsked,
    say: text => { if (!stopAsked) status(text); },
    step(label, part) { prefix = `${label} · `; scale = part; progress.done(0); },
    // The result: the address of the picture to show, or null when nothing was made.
    finish(url, { stopped = false, saved = true } = {}) {
      if (url) localStorage.recomfyLast = url;
      showLast();
      if (stopped || stopAsked) status(t("Зупинено"));
      else status(saved ? t("Готово") : t("Готово, але таблицю не вдалося зберегти в ComfyUI. Збережи її кнопкою на панелі."));
      stopTimer();
    },
  };
  try {
    await script.run(api);
  } catch (error) {
    fail(error instanceof TypeError ? t("ComfyUI не відповідає. Перевір, чи він запущений.") : error.message);
  } finally {
    scripted = false;
    prefix = "";
    scale = null;
    refreshButton();
  }
}

async function stop() {
  stopAsked = true;
  status(t("Зупиняю…"));
  if (!job) return;
  const id = job;
  try {
    await post("/queue", { delete: [id] });
    await post("/interrupt", { prompt_id: id });
  } catch { /* check() reports a lost server */ }
  check();
}

// ComfyUI's own start and end times leave out the wait in the queue. The server also writes the time into the file.
async function finishTimer(id, messages) {
  const at = name => messages.find(m => m[0] === name)?.[1]?.timestamp;
  const seconds = (at("execution_success") - at("execution_start")) / 1000;
  stopTimer(Number.isFinite(seconds) ? seconds : undefined);
  try {
    const response = await fetch("/recomfy/api/time", { method: "POST",
      headers: { "Content-Type": "application/json", "X-reComfyUI": "1" }, body: JSON.stringify({ id }) });
    // A repeated run gives the old picture back at once; its own time is the true one.
    if (response.ok && !job && !sending) stopTimer((await response.json()).seconds);
  } catch { /* the time is already on the screen */ }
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
        if (release({ url: viewUrl(file) })) return;
        localStorage.recomfyLast = viewUrl(file);
        setJob(null);
        showLast();
        status(t("Готово"));
        finishTimer(id, messages);
      } else if (error) {
        if (!release({ error: t("Помилка: {0}", error[1].exception_message) })) fail(t("Помилка: {0}", error[1].exception_message));
      } else if (release({ stopped: true })) return;
      else { clearTimer(); setJob(null); showLast(); status(t("Зупинено")); }
      return;
    }
    const waiting = [...queue.queue_running, ...queue.queue_pending].some(item => item[1] === id);
    if (!waiting && release(stopAsked ? { stopped: true } : { error: t("Завдання зникло. Спробуй ще раз.") })) return;
    if (!waiting) { clearTimer(); setJob(null); showLast(); status(t(stopAsked ? "Зупинено" : "Завдання зникло. Спробуй ще раз."), !stopAsked); }
    else if (!stopAsked && queue.queue_pending.some(item => item[1] === id)) status(t("Чекаю на чергу…"));
  } catch {
    status(t("ComfyUI не відповідає. Чекаю…"), true);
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
      const url = URL.createObjectURL(new Blob([data.slice(8)], { type }));
      return takePreview(url) || takeInpaintPreview(url) || show(url, true);
    }
    const message = JSON.parse(data);
    const say = text => { if (text && !stopAsked) status(prefix + text); };
    if (message.type === "recomfy.adetailer") {
      say(adetailerText(message.data));
      return onAdetailer(message.data);
    }
    if (message.data?.prompt_id !== job) return;
    if (message.type === "executing") say(nodeText(message.data.node));
    else if (message.type === "progress") {
      const { node, value, max } = message.data;
      if (!stopAsked) progress.done(scale ? scale(value / max) : value / max);
      say(stepText(node, value, max));
    } else if (/^execution_(success|error|interrupted)$/.test(message.type)) check();
  };
}

// Each field is as high as its own text, so changing one does not move the others.
function fit() {
  const list = boxes();
  for (const box of list) {
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  if (sending || job || scripted) stop();
  else start();
});
editors.addEventListener("input", fit);
addEventListener("resize", fit);
editors.addEventListener("keydown", event => {
  if (!["Enter", "NumpadEnter"].includes(event.code) || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!sending && !job && !scripted) form.requestSubmit();
});
// The batch script saves its pictures one after another and lets us know.
addEventListener("recomfy:last", () => { if (!job && !sending) showLast(); });
image.addEventListener("error", () => {
  if (previewUrl || !localStorage.recomfyLast) return;
  delete localStorage.recomfyLast; // the file was deleted from the output folder
  showLast();
});

fit();
showLast();
refreshButton();
if (job) {
  status(t("Генерація триває…"));
  resumeTimer();
}
connect();
setInterval(check, 2000);
