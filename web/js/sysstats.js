// The line in the bottom right corner: processor, memory, video memory. Plain English text (hardware names, same in every language); memory turns red near the limit.
// A quiet "Free memory" button ends the line: it asks ComfyUI to unload models and free memory (not while generating).
// Shown only in the sections that load the PC: Generation, Tagger, Model Merger, 3D, Video.

const VIEWS = ["generate", "tagger", "merger", "3d", "video"];
const WARN = 0.8; // share of memory in use from which it turns red
const line = document.createElement("p");
line.id = "sysstats";
line.hidden = true;
document.body.append(line);

const free = document.createElement("button");
free.type = "button";
free.className = "free";
free.textContent = "Free memory";
free.title = "Unload the models and free memory";

async function release() {
  free.disabled = true;
  try {
    const queue = await (await fetch("/queue")).json();
    if (queue.queue_running?.length || queue.queue_pending?.length) {
      free.textContent = "Busy generating";
    } else {
      const answer = await fetch("/free", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ unload_models: true, free_memory: true }) });
      free.textContent = answer.ok ? "Done" : "Failed";
    }
  } catch { free.textContent = "Failed"; }
  setTimeout(() => { free.textContent = "Free memory"; free.disabled = false; }, 2000);
}
free.addEventListener("click", release);

const tabs = document.getElementById("tabs");
const wanted = () => VIEWS.includes(tabs.querySelector('[aria-selected="true"]')?.dataset.view);
let shown = false;
new MutationObserver(() => { shown = wanted(); if (!shown) line.hidden = true; else look(); })
  .observe(tabs, { attributes: true, attributeFilter: ["aria-selected"], subtree: true });

const gb = bytes => (bytes / 1024 ** 3).toFixed(1);

function part(text, full) {
  const span = document.createElement("span");
  span.textContent = text;
  span.classList.toggle("warn", full);
  return span;
}

function show(data) {
  const parts = [];
  if (typeof data.cpu === "number") parts.push(part(`CPU ${Math.round(data.cpu)}%`, false));
  if (data.ram) parts.push(part(`RAM ${gb(data.ram.used)}/${gb(data.ram.total)} GB`, data.ram.used / data.ram.total >= WARN));
  if (data.gpu_load) {
    const { load, temp } = data.gpu_load;
    const text = ["GPU", typeof load === "number" && `${Math.round(load)}%`, typeof temp === "number" && `${Math.round(temp)}°C`];
    parts.push(part(text.filter(Boolean).join(" "), false));
  }
  if (data.gpu) parts.push(part(`VRAM ${gb(data.gpu.used)}/${gb(data.gpu.total)} GB`, false));
  line.replaceChildren(...parts, free);
  line.hidden = !parts.length;
}

let timer = 0;
async function look() {
  clearTimeout(timer);
  shown = wanted();
  if (shown) {
    try {
      show(await (await fetch("api/stats")).json());
    } catch { line.hidden = true; /* ComfyUI is restarting */ }
  }
  timer = setTimeout(look, document.hidden ? 5000 : 2000);
}
look();
