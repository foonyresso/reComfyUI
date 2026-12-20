// Tag suggestions from the CSV files in the extension's tags folder, and the choice of files.
import { loadWildcards } from "../dynamic.js";
import { t, locale } from "../lang/index.js";
import { parseTags, merge, search, currentToken, insertion, TYPES } from "./tagfile.js";

const list = document.getElementById("tag-files");
const hint = document.getElementById("tag-hint");
let names = [];
let off = new Set(JSON.parse(localStorage.recomfyTagsOff ?? "[]"));
const loaded = new Map(); // file name -> parsed tags
let tags = [];

async function load(name) {
  if (!loaded.has(name)) {
    const response = await fetch(`api/tags/${encodeURIComponent(name)}`);
    loaded.set(name, response.ok ? parseTags(await response.text()) : []);
  }
  return loaded.get(name);
}

async function refresh() {
  tags = merge(await Promise.all(names.filter(n => !off.has(n)).map(load)));
  hint.textContent = !names.length ? t("Файлів тегів немає. Скачай їх у налаштуваннях, вкладка «Файли».")
    : tags.length ? t("Тегів: {0}", tags.length.toLocaleString(locale)) : t("Жодного файлу не обрано.");
}

function drawFiles() {
  list.replaceChildren(...names.map(name => {
    const label = document.createElement("label");
    label.className = "toggle";
    const input = Object.assign(document.createElement("input"), { type: "checkbox", checked: !off.has(name) });
    input.setAttribute("role", "switch");
    input.addEventListener("change", () => { input.checked ? off.delete(name) : off.add(name); store(); });
    label.append(name, input);
    return label;
  }));
}

function store() {
  localStorage.recomfyTagsOff = JSON.stringify([...off]);
  refresh();
}

export async function setupTags(container, prefs) {
  let box = null;
  let wild = [];
  loadWildcards().then(found => { wild = Object.keys(found).sort(); });
  const menu = Object.assign(document.createElement("ul"), { id: "suggest", hidden: true });
  document.querySelector("footer").append(menu);
  let found = [];
  let chosen = 0;
  let token = null;

  const close = () => { menu.hidden = true; found = []; };
  function draw() {
    menu.replaceChildren(...found.map(({ tag, alias }, i) => {
      const item = document.createElement("li");
      item.className = `type-${TYPES[tag.type] ?? tag.type ?? "general"}`;
      if (i === chosen) item.setAttribute("aria-selected", "true");
      const name = document.createElement("span");
      name.textContent = tag.type === "wild" ? tag.name : tag.name.replace(/_/g, " ");
      item.append(name);
      if (alias) item.append(Object.assign(document.createElement("em"), { textContent: alias }));
      if (tag.count) item.append(Object.assign(document.createElement("small"), { textContent: tag.count.toLocaleString(locale) }));
      item.addEventListener("pointerdown", event => { event.preventDefault(); accept(i); });
      return item;
    }));
    menu.hidden = !found.length;
  }

  function update() {
    if (!prefs.complete || box.selectionStart !== box.selectionEnd) return close();
    token = currentToken(box.value, box.selectionStart);
    if (/^__[^\s]*$/.test(token.text)) {
      const query = token.text.slice(2).replace(/_+$/, "").toLowerCase();
      found = wild.filter(name => name.toLowerCase().includes(query)).slice(0, 8)
        .map(name => ({ tag: { name: `__${name}__`, type: "wild", count: 0, aliases: [] }, wild: true }));
    } else found = tags.length && token.text.length >= 2 ? search(tags, token.text) : [];
    chosen = 0;
    draw();
  }

  function accept(index) {
    const { tag, wild: isWild } = found[index];
    const text = isWild ? tag.name : insertion(tag.name, prefs) + ", ";
    box.focus();
    box.setSelectionRange(token.start, box.selectionStart);
    if (!document.execCommand("insertText", false, text)) {
      box.setRangeText(text, token.start, box.selectionStart, "end");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    }
    close();
  }

  container.addEventListener("input", event => {
    if (!(event.target instanceof HTMLTextAreaElement)) return;
    box = event.target;
    update();
  });
  container.addEventListener("focusout", close);
  // In the capture phase, so that Enter picks a tag instead of starting the generation.
  container.addEventListener("keydown", event => {
    if (menu.hidden || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.code];
    if (step) chosen = (chosen + step + found.length) % found.length;
    else if (event.code === "Tab" || event.code === "Enter" || event.code === "NumpadEnter") accept(chosen);
    else if (event.code === "Escape") close();
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (step) draw();
  }, true);

  document.querySelector("[data-tags]")?.parentElement.addEventListener("click", event => {
    const mode = event.target.dataset?.tags;
    if (!mode) return;
    off = new Set(mode === "none" ? names : []);
    drawFiles();
    store();
  });

  // A file was downloaded or deleted.
  addEventListener("recomfy-files", () => { loaded.clear(); readNames(); });
  await readNames();
}

async function readNames() {
  try {
    names = await (await fetch("api/tags")).json();
  } catch { names = []; }
  drawFiles();
  await refresh();
}
