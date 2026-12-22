// What the Tagger tab remembers. Each model has its own threshold, because their numbers mean different things.
const KEY = "recomfyTagger";
export const MODELS = [
  { id: "wd-eva02-large-v3", name: "WD EVA02 Large v3", about: "Найточніша", threshold: 0.35, files: ["tagger-wd-eva02", "tagger-wd-tags"] },
  { id: "wd-swinv2-v3", name: "WD SwinV2 v3", about: "Найшвидша, трохи менш точна", threshold: 0.35, files: ["tagger-wd-swinv2", "tagger-wd-tags"] },
  { id: "ml-danbooru-tresnet-d", name: "ML-Danbooru TResNet-D", about: "Найповільніша, інший набір тегів", threshold: 0.7, files: ["tagger-ml-danbooru", "tagger-ml-tags"] },
];

export const OPTIONS = { sort: "score", weights: false, boost: false };
export const prefs = { model: MODELS[0].id, thresholds: {}, ...OPTIONS, bannedOpen: false,
  ...JSON.parse(localStorage[KEY] ?? "{}") };
export function setPrefs(change) {
  Object.assign(prefs, change);
  localStorage[KEY] = JSON.stringify(prefs);
}

export const model = () => MODELS.find(item => item.id === prefs.model) ?? MODELS[0];
export const threshold = () => prefs.thresholds[model().id] ?? model().threshold;
export const setThreshold = value => setPrefs({ thresholds: { ...prefs.thresholds, [model().id]: value } });
