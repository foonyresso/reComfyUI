// The batch script in the Scripts panel: a file of prompts (one image each) or one prompt repeated N times.
import { positivePrompt } from "../prompt/editor.js";
import { copy } from "../info/clipboard.js";
import { status } from "../status.js";
import { t } from "../lang/index.js";
import { addReset } from "../reset/button.js";
import { setField } from "../reset/fields.js";
import { parsePrompts } from "./parse.js";
import { EXAMPLE, INSTRUCTION } from "./sample.js";
import { current, running, start, stop, subscribe } from "./run.js";

const $ = id => document.getElementById(id);
const [text, found, count, go, halt, bar, line, file] =
  ["batch-text", "batch-found", "batch-count", "batch-go", "batch-stop", "batch-bar", "batch-state", "batch-file"].map($);
const tabs = [...$("batch-modes").querySelectorAll("[data-mode]")];
const panes = [...document.querySelectorAll("#batch .batch-pane")];
let mode = localStorage.recomfyBatchMode === "repeat" ? "repeat" : "file";

function setMode(next) {
  mode = next;
  localStorage.recomfyBatchMode = next;
  for (const tab of tabs) tab.setAttribute("aria-selected", tab.dataset.mode === next);
  for (const pane of panes) pane.hidden = pane.dataset.pane !== next;
}

const clampCount = () => Math.min(1000, Math.max(2, Math.round(Number(count.value)) || 2));

function items() {
  if (mode === "file") return parsePrompts(text.value);
  const prompt = positivePrompt().trim();
  return prompt ? Array.from({ length: clampCount() }, () => ({ prompt, negative: null })) : [];
}

function refreshFound() {
  const n = parsePrompts(text.value).length;
  found.textContent = n ? t("Знайдено промптів: {0}", n) : "";
}

function render(state = current()) {
  const busy = running();
  go.hidden = busy;
  halt.hidden = !busy;
  for (const control of [text, count, file, ...tabs]) control.disabled = busy;
  bar.hidden = !state;
  if (!state) return;
  const done = state.seen.length + state.rejected;
  bar.firstElementChild.style.width = `${state.total ? (done / state.total) * 100 : 0}%`;
  const errors = state.failed + state.rejected;
  const tail = errors ? t(", помилок: {0}", errors) : "";
  let message;
  if (state.finished) message = t(state.ok ? "Готово: {0} з {1}{2}" : "Нічого не створено: {0} з {1}{2}", state.ok, state.total, tail);
  else if (state.queuing) message = t("Додаю в чергу: {0} з {1}", state.ids.length + state.rejected, state.total);
  else message = t("Малюю: {0} з {1}{2}", state.ok, state.total, tail);
  if (state.error && (errors || state.finished)) message += `. ${state.error}`;
  line.textContent = message;
  line.classList.toggle("error", !!state.error && state.finished && !state.ok);
  if (busy) status(message);
}

go.addEventListener("click", async () => {
  const list = items();
  if (!list.length) {
    line.textContent = t(mode === "file" ? "У файлі немає промптів." : "Напиши промпт у полі внизу.");
    line.classList.add("error");
    return;
  }
  line.classList.remove("error");
  await start(list);
});
halt.addEventListener("click", stop);

for (const tab of tabs) tab.addEventListener("click", () => setMode(tab.dataset.mode));
text.addEventListener("input", () => { localStorage.recomfyBatchText = text.value; refreshFound(); });
count.addEventListener("input", () => { localStorage.recomfyBatchCount = count.value; });

$("batch-load").addEventListener("click", () => file.click());
file.addEventListener("change", async () => {
  const chosen = file.files[0];
  file.value = "";
  if (!chosen) return;
  text.value = await chosen.text();
  text.dispatchEvent(new Event("input"));
});

$("batch-example").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([EXAMPLE], { type: "text/plain" }));
  link.download = "prompts-example.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href));
});

const ask = $("batch-ask");
ask.addEventListener("click", async () => {
  await copy(INSTRUCTION.replace("{count}", "50").replace("{theme}", "…"));
  ask.textContent = t("Скопійовано. Встав у чат і допиши тему.");
  setTimeout(() => { ask.textContent = t("Скопіювати інструкцію для нейромережі"); }, 3000);
});

addReset(document.querySelector('#batch [data-pane="repeat"]'), "Повернути типову кількість картинок.", () => setField(count, count.defaultValue));

text.value = localStorage.recomfyBatchText ?? "";
count.value = localStorage.recomfyBatchCount ?? count.value;
setMode(mode);
refreshFound();
subscribe(render);
render();
