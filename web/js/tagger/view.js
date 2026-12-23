// The Tagger tab: a picture in, tags out. tabs.js shows it with openTagger() / closeTagger().
// The model's whole answer stays here, so the threshold, the order, the weights and the banned tags work at once.
import { setTarget } from "../info/input.js";
import { setPrompt } from "../prompt/editor.js";
import { copyText } from "../ideas/copy.js";
import { t } from "../lang/index.js";
import { addReset } from "../reset/button.js";
import { setField } from "../reset/fields.js";
import { OPTIONS, prefs, setPrefs, model, threshold, setThreshold } from "./prefs.js";
import { mountModels, lookForModels, stopLooking, ready, known } from "./models.js";
import { mountBanned, bannedTags } from "./banned.js";
import { allowed, format } from "./format.js";
import { keep, kept } from "./keep.js";
import { grab } from "./grab.js";

const layer = document.getElementById("tagger");
const $ = selector => layer.querySelector(selector);
const zone = $(".tagger-zone");
const picture = $(".tagger-zone img");
const picker = $(".tagger-zone input");
const slider = $(".threshold input");
const shownThreshold = $(".threshold output");
const sort = $(".tagger-options select");
const weights = $("[name=weights]");
const boost = $("[name=boost]");
const run = $(".tagger-run");
const status = $(".tagger-status");
const result = $(".tagger-result textarea");
const copy = $(".copy");
const send = $(".send");

let blob = null;
let answer = null; // { model, tags: [[tag, confidence], ...] }
let clean = []; // the answer without the banned tags
let token = 0;
let busy = false;
let taking = false; // a picture of a site is on its way
let problem = "";

const ERRORS = {
  model: "Спершу скачай цю модель: кнопка «Скачати» біля її назви.",
  runtime: "У Python, з яким працює ComfyUI, немає пакета onnxruntime. Без нього тагер не працює.",
  picture: "Не вдалося прочитати цю картинку.",
  failed: "Не вдалося розпізнати картинку. Подробиці в консолі ComfyUI.",
  empty: "Спершу закинь картинку.",
  unreadable: "Тут не картинка або її не можна забрати. Збережи її у файл і закинь файл.",
  site: "Не вдалося забрати картинку з сайту. Перезапусти ComfyUI або збережи її у файл і закинь сюди.",
  offline: "ComfyUI не відповідає.",
  old: "Перезапусти ComfyUI, щоб тагер запрацював.",
};

// Only the text: called for every step of the slider.
function draw() {
  slider.value = threshold();
  shownThreshold.textContent = threshold().toFixed(2);
  boost.disabled = !prefs.weights;
  const { spaces, escape } = JSON.parse(localStorage.recomfyBox ?? "{}"); // as the prompt box writes tags
  const tags = format(clean, { threshold: threshold(), sort: prefs.sort, weights: prefs.weights, boost: prefs.boost, spaces, escape });
  result.value = tags.join(", ");
  copy.disabled = send.disabled = !tags.length;
  run.disabled = busy || taking; // otherwise it always answers, if only with what is missing
  const over = answer ? answer.tags.filter(([, score]) => score >= threshold()).length : 0;
  status.classList.toggle("error", !busy && !taking && (!!problem || !ready())); // what the user has to do must be seen
  status.textContent = taking ? t("Забираю картинку…") : busy ? t("Розпізнаю…")
    : !known() ? t(ERRORS.old)
      : problem ? t(ERRORS[problem])
        : !ready() ? t(ERRORS.model)
          : answer ? t("Тегів: {0}, прибрано заборонених: {1}", tags.length, over - tags.length) : "";
}

function refilter() {
  clean = answer ? allowed(answer.tags, bannedTags()) : [];
  draw();
}

async function recognise() {
  problem = blob ? "" : "empty";
  if (!blob || !ready()) return draw();
  const mine = ++token;
  const id = model().id;
  busy = true;
  answer = null;
  refilter();
  let tags = null;
  let error = "";
  try {
    const response = await fetch(`api/tagger?model=${id}`, { method: "POST", headers: { "X-reComfyUI": "1" }, body: blob });
    const said = await response.json().catch(() => ({}));
    if (response.ok) tags = said.tags;
    else error = said.error in ERRORS ? said.error : [404, 405].includes(response.status) ? "old" : "failed";
  } catch { error = "offline"; }
  if (mine !== token) return; // another picture or model was chosen meanwhile
  busy = false;
  problem = error;
  answer = tags && { model: id, tags };
  refilter();
  keep({ blob, answer });
}

function show(next) {
  blob = next;
  if (picture.src) URL.revokeObjectURL(picture.src);
  picture.src = URL.createObjectURL(blob);
  picture.hidden = false;
  zone.classList.add("filled");
}

function load(next) {
  show(next);
  token++; // an answer about the previous picture is not wanted any more
  busy = taking = false;
  problem = "";
  answer = null;
  refilter();
  keep({ blob, answer });
  recognise();
}

// Another block sends a picture: "recomfy:tag" with its addresses, the best one first.
addEventListener("recomfy:tag", async event => {
  const mine = ++token;
  busy = false;
  taking = true;
  problem = "";
  blob = answer = null;
  picture.hidden = true;
  zone.classList.remove("filled");
  refilter();
  dispatchEvent(new CustomEvent("recomfy:view", { detail: "tagger" }));
  const found = await grab(event.detail);
  if (mine !== token) return; // another picture came meanwhile
  if (found) return load(found);
  taking = false;
  problem = "site";
  draw();
});

const target = {
  image: load,
  text() {},
  error() { problem = "unreadable"; draw(); },
};

export function openTagger() {
  layer.hidden = false;
  setTarget(target);
  lookForModels();
}
// The section that opens next sets its own target.
export function closeTagger() {
  layer.hidden = true;
  stopLooking();
}

const pick = () => picker.click();
zone.addEventListener("click", event => { if (event.target !== picker) pick(); });
zone.addEventListener("keydown", event => {
  if (event.code !== "Enter" && event.code !== "Space") return;
  event.preventDefault();
  event.stopPropagation(); // Enter on the page starts a generation
  pick();
});
picker.addEventListener("change", () => { if (picker.files[0]) load(picker.files[0]); picker.value = ""; });

slider.addEventListener("input", () => { setThreshold(+slider.value); draw(); });
sort.value = prefs.sort;
sort.addEventListener("change", () => { setPrefs({ sort: sort.value }); draw(); });
weights.checked = prefs.weights;
weights.addEventListener("change", () => { setPrefs({ weights: weights.checked }); draw(); });
boost.checked = prefs.boost;
boost.addEventListener("change", () => { setPrefs({ boost: boost.checked }); draw(); });
addReset($(".tagger-options"), "Повернути типові поріг, сортування й силу тегів. Модель і заборонені теги не змінюються.", () => {
  setField(slider, model().threshold);
  setField(sort, OPTIONS.sort);
  setField(weights, OPTIONS.weights);
  setField(boost, OPTIONS.boost);
});
run.addEventListener("click", recognise);
copy.addEventListener("click", () => copyText(result.value));
send.addEventListener("click", () => {
  setPrompt(result.value);
  dispatchEvent(new CustomEvent("recomfy:view", { detail: "generate" }));
});

mountBanned($(".tagger-banned"), refilter);
mountModels($(".tagger-models"), chosen => {
  if (chosen) {
    problem = "";
    if (taking) return draw();
    if (blob && ready()) return recognise();
    token++;
    busy = false;
    answer = null;
    return refilter();
  }
  // The model has just been downloaded and a picture is waiting for it.
  if (blob && !answer && !busy && !problem && ready()) return recognise();
  draw();
});

kept().then(last => {
  if (!last?.blob || blob || taking) return;
  show(last.blob);
  if (last.answer?.model === model().id) answer = last.answer;
  refilter();
});
