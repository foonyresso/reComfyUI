// What is known about updates: the installed and the newest version, and what is being done about it.
// Everything else (the card, the settings tab) only watches this.
const HEADERS = { "X-reComfyUI": "1" };
const SKIP = "recomfyUpdateSkip"; // the version the user chose to ignore
const DONE = "recomfyUpdated"; // set in sessionStorage after installing, until the restart: the page reloads itself after an update

// step: "idle", "available", "working", "failed", "updated", "restarting"
export const state = { version: null, latest: null, step: "idle", checked: false, reachable: true };
const watchers = new Set();
const change = patch => { Object.assign(state, patch); watchers.forEach(run => run(state)); };

export const watch = run => { watchers.add(run); run(state); };
export const skipped = () => localStorage[SKIP] || "";
export const skip = version => { if (version) localStorage[SKIP] = version; else delete localStorage[SKIP]; change({}); };

// Is "a" newer than "b"? Versions are numbers separated by dots.
const newer = (a, b) => {
  const [x, y] = [a, b].map(v => v.split(".").map(n => parseInt(n, 10) || 0));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

async function call(path, init) {
  const response = await fetch(path, { headers: HEADERS, ...init });
  if (!response.ok) throw new Error(response.status);
  return response.json();
}

// manual: the user asked, so a skipped version is offered again.
export async function check(manual = false) {
  if (state.step === "working" || state.step === "restarting") return;
  try {
    const found = await call("api/update?check=1");
    const latest = found.latest;
    const fresh = latest && found.version && newer(latest, found.version);
    if (manual && fresh) skip("");
    change({ version: found.version, latest, checked: true, reachable: !!latest,
      step: sessionStorage[DONE] ? "updated" : fresh && skipped() !== latest ? "available" : "idle" });
  } catch {
    change({ checked: true, reachable: false });
  }
}

export const hasNewer = () => !!(state.latest && state.version && newer(state.latest, state.version));

export async function install() {
  change({ step: "working" });
  try {
    const done = await call("api/update", { method: "POST" });
    if (!done.ok) throw new Error("update");
    sessionStorage[DONE] = done.version || "1";
    change({ step: "updated", version: done.version });
  } catch {
    change({ step: "failed" });
  }
}

export async function version() {
  try { change({ version: (await call("api/update")).version }); } catch { /* the page keeps working without it */ }
}

export function dismiss() {
  if (state.step === "updated") delete sessionStorage[DONE];
  else if (state.step === "available" || state.step === "failed") skip(state.latest);
  change({ step: "idle" });
}

// ComfyUI has no restart of its own; ComfyUI-Manager has, when it is installed. Without it the user restarts by hand.
export async function restart() {
  change({ step: "restarting" });
  for (const path of ["/api/manager/reboot", "/manager/reboot"]) {
    try {
      const response = await fetch(path);
      if (response.ok || response.status >= 500) return waitForComfy();
    } catch {
      return waitForComfy(); // the connection dropped because ComfyUI is going down
    }
  }
  change({ step: "updated", manual: true });
}

// Reloads the page once ComfyUI answers again.
async function waitForComfy() {
  delete sessionStorage[DONE];
  await new Promise(done => setTimeout(done, 3000));
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch("api/update", { headers: HEADERS })).ok) return location.reload(); } catch { /* still down */ }
    await new Promise(done => setTimeout(done, 1500));
  }
  change({ step: "idle" });
}
