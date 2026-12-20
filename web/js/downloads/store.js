// What can be downloaded and what is on the disk, as ComfyUI tells it. Watchers get every new state,
// false when ComfyUI does not say (another computer, or it was not restarted after an update).
let state = null;
let timer = 0;
let present = null;
const watchers = new Set();

export function watch(watcher) {
  watchers.add(watcher);
  if (state !== null) watcher(state);
}

export async function refresh() {
  clearTimeout(timer);
  try {
    const response = await fetch("api/downloads", { headers: { "X-reComfyUI": "1" } });
    state = response.ok ? await response.json() : false;
  } catch { state = false; }
  for (const watcher of watchers) watcher(state);
  if (!state) return;
  const now = state.files.map(f => f.key).join();
  if (present !== null && now !== present) dispatchEvent(new Event("recomfy-files"));
  present = now;
  if (state.catalog.some(item => item.done !== null)) timer = setTimeout(refresh, 500);
}

async function post(url, body) {
  const response = await fetch(url, { method: "POST", headers: { "X-reComfyUI": "1" }, body: JSON.stringify(body) });
  await refresh();
  return response.ok;
}

// Optional catalog files (by id) become needed while a feature asks for them: the ADetailer model of a pass.
export const needs = new Set();
export function need(name, on) {
  if (needs.has(name) === on) return;
  on ? needs.add(name) : needs.delete(name);
  if (state !== null) for (const watcher of watchers) watcher(state);
}

export const download = id => post("api/downloads", { id });
export const remove = key => post("api/downloads/delete", { key });

refresh();
