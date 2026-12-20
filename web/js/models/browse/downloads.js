// The running and finished downloads, as the server tells them. Watchers get the whole state on every change.
import { jobs, startDownload, cancelDownload } from "./api.js";
import { forgetLists, forgetInfos } from "../store.js";

let state = {};
let timer = 0;
let finished = new Set();
const watchers = new Set();

export const watch = watcher => { watchers.add(watcher); watcher(state); return () => watchers.delete(watcher); };
export const jobOf = version => state[version];

async function refresh() {
  state = await jobs();
  const now = Object.entries(state).filter(([, j]) => j.finished).map(([v]) => v);
  const fresh = now.filter(v => !finished.has(v));
  finished = new Set(now);
  // A model arrived: the library asks for its lists again.
  if (fresh.length) { forgetLists(); forgetInfos(); dispatchEvent(new Event("recomfy:models-changed")); }
  for (const watcher of watchers) watcher(state);
  clearTimeout(timer);
  if (Object.values(state).some(j => !j.finished && !j.error)) timer = setTimeout(refresh, 700);
}

export async function download(version) {
  const answer = await startDownload(version);
  if (!answer.error) refresh();
  return answer;
}
export const cancel = version => cancelDownload(version).then(refresh);
export const running = () => Object.values(state).some(j => !j.finished && !j.error);
refresh().then(() => { finished = new Set(Object.entries(state).filter(([, j]) => j.finished).map(([v]) => v)); });
