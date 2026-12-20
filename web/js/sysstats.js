// The line in the bottom right corner: processor, memory, video memory. Plain English text (hardware names, same in every language); memory turns red near the limit.
// Quiet "Free RAM" and "Free VRAM" buttons sit beside their numbers (not while generating).
// Shown only in the sections that load the PC: Generation, Tagger, Model Merger, 3D, Video.

const VIEWS = ["generate", "tagger", "merger", "3d", "video"];
const WARN = 0.8; // share of memory in use from which it turns red
const line = document.createElement("p");
line.id = "sysstats";
line.hidden = true;
document.body.append(line);

// What each button does: ComfyUI's /free flags (done by ComfyUI between generations), and for RAM also our own trim.
const BUTTONS = {
  RAM: { label: "Free RAM", title: "Clear ComfyUI's caches, unload models, return memory to the system", body: { free_memory: true, unload_models: true }, trim: true },
  VRAM: { label: "Free VRAM", title: "Unload the models from the video card", body: { unload_models: true } },
};

function freeButton(kind) {
  const { label, title, body, trim } = BUTTONS[kind];
  const button = document.createElement("button");
  button.type = "button";
  button.className = "free";
  button.textContent = label;
  button.title = title;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const queue = await (await fetch("/queue")).json();
      if (queue.queue_running?.length || queue.queue_pending?.length) {
        button.textContent = "Busy generating";
      } else {
        const answer = await fetch("/free", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (answer.ok && trim) await fetch("api/trim", { method: "POST", headers: { "X-reComfyUI": "1" } });
        button.textContent = answer.ok ? "Done" : "Failed";
      }
    } catch { button.textContent = "Failed"; }
    setTimeout(() => { button.textContent = label; button.disabled = false; }, 2000);
  });
  return button;
}
const freeRam = freeButton("RAM");
const freeVram = freeButton("VRAM");

const tabs = document.getElementById("tabs");
const wanted = () => VIEWS.includes(tabs.querySelector('[aria-selected="true"]')?.dataset.view);
let shown = false;
new MutationObserver(() => { shown = wanted(); if (!shown) line.hidden = true; else look(); })
  .observe(tabs, { attributes: true, attributeFilter: ["aria-selected"], subtree: true });

const gb = bytes => (bytes / 1024 ** 3).toFixed(1);

function part(text, full, button) {
  const span = document.createElement("span");
  const label = document.createElement("span");
  label.textContent = text;
  label.classList.toggle("warn", full);
  span.append(label);
  if (button) span.append(button);
  return span;
}

function show(data) {
  const parts = [];
  if (typeof data.cpu === "number") parts.push(part(`CPU ${Math.round(data.cpu)}%`, false));
  if (data.ram) parts.push(part(`RAM ${gb(data.ram.used)}/${gb(data.ram.total)} GB`, data.ram.used / data.ram.total >= WARN, freeRam));
  if (data.gpu_load) {
    const { load, temp } = data.gpu_load;
    const text = ["GPU", typeof load === "number" && `${Math.round(load)}%`, typeof temp === "number" && `${Math.round(temp)}°C`];
    parts.push(part(text.filter(Boolean).join(" "), false));
  }
  if (data.gpu) parts.push(part(`VRAM ${gb(data.gpu.used)}/${gb(data.gpu.total)} GB`, false, freeVram));
  line.replaceChildren(...parts);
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
