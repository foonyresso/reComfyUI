// Runs a batch: every item is sent to ComfyUI's queue one after another, so nothing depends on this page staying
// in front afterwards. The queue is then watched until all of them are done. The state (`recomfyBatch`) is kept, so a
// reload or a restarted window picks the watching up again.
import { buildWorkflow } from "../workflow.js";
import { expand, loadWildcards } from "../dynamic.js";
import { prefs } from "../prompt/editor.js";
import { settings } from "../options.js";
import { t } from "../lang/index.js";

const KEY = "recomfyBatch";
const listeners = new Set();
let state = JSON.parse(localStorage[KEY] ?? "null");
let stopped = false;
let timer = 0;
let checking = false;

export const current = () => state;
export const running = () => !!state && !state.finished;
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };

function save() {
  localStorage[KEY] = JSON.stringify(state);
  for (const fn of listeners) fn(state);
}

const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// One item: the same steps as a single generation (dynamic prompts with the item's seed, then the workflow).
async function queueOne(item, seed, wildcards) {
  const own = { ...settings(), seed };
  const options = { seed, wildcards, missing: [] };
  const negative = item.negative ?? settings().negative ?? "";
  own.negative = prefs.dynamic && negative ? expand(negative, options) : negative;
  const text = prefs.dynamic ? expand(item.prompt, options) : item.prompt;
  if (prefs.dynamic) own.adetailerExpand = value => expand(value, options);
  const record = { positive: item.prompt, negative, settings: { seed } };
  const response = await post("/prompt", { client_id: sessionStorage.recomfyClient, prompt: await buildWorkflow(text, own),
    extra_data: { extra_pnginfo: { recomfy: record } } });
  const answer = await response.json();
  if (!response.ok) {
    const detail = Object.values(answer.node_errors ?? {})[0]?.errors?.[0];
    throw new Error(detail ? `${detail.message}: ${detail.details}` : answer.error?.message ?? t("ComfyUI не прийняв завдання"));
  }
  return answer.prompt_id;
}

// items: [{ prompt, negative }]. A fixed seed in the base settings counts up, otherwise each picture has its own.
export async function start(items) {
  if (running() || !items.length) return;
  stopped = false;
  state = { total: items.length, ids: [], seen: [], ok: 0, failed: 0, rejected: 0, queuing: true, finished: false, error: "" };
  save();
  let streak = 0;
  try {
    const wildcards = await loadWildcards(true);
    const base = Number(settings().seed) || 0;
    for (const [i, item] of items.entries()) {
      if (stopped) break;
      try {
        state.ids.push(await queueOne(item, base ? base + i : Math.floor(Math.random() * 2 ** 32), wildcards));
        streak = 0;
      } catch (error) {
        state.rejected++;
        state.error = error instanceof TypeError ? t("ComfyUI не відповідає. Перевір, чи він запущений.") : error.message;
        // The same mistake again and again (no model, server gone): the rest would fail too.
        if (error instanceof TypeError || ++streak >= 3) break;
      }
      save();
    }
  } catch (error) {
    state.error = error.message;
  }
  state.queuing = false;
  state.total = state.ids.length + state.rejected; // what was not sent is not counted
  save();
  watch();
}

export async function stop() {
  if (!running()) return;
  stopped = true;
  const pending = state.ids.filter(id => !state.seen.includes(id));
  try {
    const queue = await (await fetch("/queue")).json();
    const active = queue.queue_running.map(item => item[1]).find(id => pending.includes(id));
    await post("/queue", { delete: pending });
    if (active) await post("/interrupt", { prompt_id: active });
  } catch { /* watch() reports a lost server */ }
  watch();
}

// Reads what has left the queue since the last look.
async function look() {
  if (checking || !state) return;
  checking = true;
  try {
    // The queue is read first: a job that ends between the two requests is then found in the history.
    const queue = await (await fetch("/queue")).json();
    const alive = new Set([...queue.queue_running, ...queue.queue_pending].map(item => item[1]));
    for (const id of state.ids.filter(id => !state.seen.includes(id) && !alive.has(id))) {
      const entry = (await (await fetch(`/history/${id}`)).json())[id];
      state.seen.push(id);
      const file = Object.values(entry?.outputs ?? {}).flatMap(o => o.images ?? [])[0];
      if (file) {
        state.ok++;
        localStorage.recomfyLast = `/view?${new URLSearchParams({ filename: file.filename, subfolder: file.subfolder, type: file.type })}`;
        dispatchEvent(new Event("recomfy:last"));
      } else if (entry?.status?.messages?.some(m => m[0] === "execution_error")) state.failed++;
    }
    state.finished = !state.queuing && state.seen.length >= state.ids.length;
    save();
  } catch { /* the server is busy or gone for a moment: look again */ }
  checking = false;
}

function watch() {
  clearInterval(timer);
  look();
  if (running()) timer = setInterval(() => { look(); if (!running()) clearInterval(timer); }, 2000);
}

// After a reload: what was already sent keeps running in ComfyUI, so only the watching starts again.
if (running()) {
  if (state.queuing) { state.queuing = false; state.total = state.ids.length + state.rejected; }
  watch();
}
