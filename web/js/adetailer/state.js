// What the ADetailer panel holds: the switch and the passes (face, hands, …), kept in localStorage.
export const MAX_PASSES = 8;

export const PASS = {
  model: "", prompt: "", negative: "",
  confidence: 0.3, topK: 0, minRatio: 0, maxRatio: 1,
  xOffset: 0, yOffset: 0, dilate: 4, merge: "none",
  blur: 4, denoise: 0.4, onlyMasked: true, padding: 32,
  useSize: false, width: 1024, height: 1024,
  useSteps: false, steps: 28, useCfg: false, cfg: 7,
  useSampler: false, sampler: "", scheduler: "",
  useCheckpoint: false, checkpoint: "", useVae: false, vae: "",
};

const fresh = () => ({ on: false, tab: 0, passes: [{ ...PASS, model: "face_yolov8s.pt" }, { ...PASS }] });

function read() {
  try {
    const saved = JSON.parse(localStorage.recomfyAdetailer);
    if (Array.isArray(saved.passes) && saved.passes.length)
      return { ...fresh(), ...saved, passes: saved.passes.slice(0, MAX_PASSES).map(p => ({ ...PASS, ...p })) };
  } catch { /* nothing saved yet */ }
  return fresh();
}

export const state = read();
const watchers = new Set();

export function save() {
  state.tab = Math.min(Math.max(0, state.tab), state.passes.length - 1);
  localStorage.recomfyAdetailer = JSON.stringify(state);
  for (const watcher of watchers) watcher(state);
}

export const watch = watcher => watchers.add(watcher);

// The detector file named by a pass, found in ComfyUI's list ("bbox/face_yolov8n.pt" for "face_yolov8n.pt").
export function findDetector(name, list) {
  if (!name) return null;
  const base = n => n.split(/[\\/]/).pop().toLowerCase();
  // Then a model of the same kind (face_yolov8s.pt for face_yolov8n.pt), so a pass works with what the user has.
  const kind = base(name).split(/[_.]/)[0];
  return list.find(n => n === name) ?? list.find(n => base(n) === base(name))
    ?? list.find(n => base(n).split(/[_.]/)[0] === kind) ?? null;
}

// From "Send to the generator": passes read from an image's A1111 text replace the current ones.
export function applyPasses(passes) {
  if (!passes?.length) return;
  state.on = true;
  state.passes = passes.slice(0, MAX_PASSES).map(p => ({ ...PASS, ...p }));
  state.tab = 0;
  save();
}
