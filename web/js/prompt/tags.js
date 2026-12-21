// Tag suggestions from the CSV files in the extension's tags folder, and the choice of files.
import { loadWildcards } from "../dynamic.js";
import { t, locale } from "../lang/index.js";
import { parseTags, merge, search, currentToken, insertion, mark, TYPES } from "./tagfile.js";

const list = document.getElementById("tag-files");
const hint = document.getElementById("tag-hint");
let names = []; // in the order of priority
let off = new Set(JSON.parse(localStorage.recomfyTagsOff ?? "[]"));
let order = JSON.parse(localStorage.recomfyTagsOrder ?? "[]");
const loaded = new Map(); // file name -> parsed tags
let tags = [];
let ready;
// Resolves once the tag files are read; the Ideas tab takes suggestions and random tags from them.
export const tagsReady = new Promise(resolve => { ready = resolve; });
export const allTags = () => tags;
// The tags of each switched-on file: [{ name, tags }].
export const fileTags = () => names.filter(n => !off.has(n) && loaded.has(n)).map(n => ({ name: n, tags: loaded.get(n) }));
let artists = []; // what "@" looks in: the artist tags, or everything when the files have no types

async function load(name) {
  if (!loaded.has(name)) {
    const response = await fetch(`api/tags/${encodeURIComponent(name)}`);
    loaded.set(name, response.ok ? parseTags(await response.text()) : []);
  }
  return loaded.get(name);
}

async function refresh() {
  tags = merge(await Promise.all(names.filter(n => !off.has(n)).map(load)));
  artists = tags.filter(tag => tag.type === 1);
  if (!artists.length) artists = tags;
  hint.textContent = !names.length ? t("Файлів тегів немає. Скачай їх у налаштуваннях, вкладка «Файли».")
    : tags.length ? t("Тегів: {0}", tags.length.toLocaleString(locale)) : t("Жодного файлу не обрано.");
  drawFiles();
}

// Each file has its own switch and its place in the list: a tag from a higher file comes first.
function drawFiles() {
  list.replaceChildren(...names.map((name, i) => {
    const row = Object.assign(document.createElement("div"), { className: "file-row" });
    const label = Object.assign(document.createElement("label"), { className: "toggle" });
    const input = Object.assign(document.createElement("input"), { type: "checkbox", checked: !off.has(name) });
    input.setAttribute("role", "switch");
    input.addEventListener("change", () => { input.checked ? off.delete(name) : off.add(name); store(); });
    const title = Object.assign(document.createElement("span"), { textContent: name });
    const size = loaded.has(name) && !off.has(name)
      ? Object.assign(document.createElement("small"), { textContent: loaded.get(name).length.toLocaleString(locale) }) : "";
    label.append(title, size, input);
    const move = (by, text) => {
      const button = Object.assign(document.createElement("button"), { type: "button", textContent: text, title: t("Вищий пріоритет") });
      button.title = by < 0 ? t("Вище в списку: його теги йдуть першими") : t("Нижче в списку");
      button.setAttribute("aria-label", button.title);
      button.disabled = i + by < 0 || i + by >= names.length;
      button.addEventListener("click", () => {
        [names[i], names[i + by]] = [names[i + by], names[i]];
        order = [...names];
        localStorage.recomfyTagsOrder = JSON.stringify(order);
        refresh();
      });
      return button;
    };
    row.append(label, move(-1, "▲"), move(1, "▼"));
    return row;
  }));
}

function store() {
  localStorage.recomfyTagsOff = JSON.stringify([...off]);
  refresh();
}

// One list of suggestions for the page; it moves into the box being typed in (`host` places it).
const menu = Object.assign(document.createElement("ul"), { id: "suggest", hidden: true });

// Suggestions for the text boxes inside `container`: the prompt box, and others such as the ADetailer prompts.
export function attachTags(container, prefs, host = container) {
  let box = null;
  let wild = [];
  loadWildcards().then(found => { wild = Object.keys(found).sort(); });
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
    // Artists are written "@name", the files have "name".
    const { mark: prefix, query } = mark(token.text);
    if (/^__[^\s]*$/.test(token.text)) {
      const query = token.text.slice(2).replace(/_+$/, "").toLowerCase();
      found = wild.filter(name => name.toLowerCase().includes(query)).slice(0, 8)
        .map(name => ({ tag: { name: `__${name}__`, type: "wild", count: 0, aliases: [] }, wild: true }));
    } else {
      // A letter needs a second letter; a digit or a symbol ("1", ":)") is enough alone, and "@" shows the artists.
      const need = !prefix && /^\p{L}/u.test(query) ? 2 : 1;
      const pool = prefix ? artists : tags;
      if (prefix && !query) found = pool.slice(0, 8).map(tag => ({ tag }));
      else found = pool.length && query.length >= need ? search(pool, query) : [];
      // Several words without a comma ("masterpiece 1g"): the last word is the tag being typed.
      const space = query.lastIndexOf(" ");
      if (!found.length && space > 0 && query.length - space > 2) {
        found = search(tags, query.slice(space + 1));
        if (found.length) token = { start: token.start + prefix.length + space + 1, text: query.slice(space + 1) };
      } else token = { ...token, start: token.start + prefix.length };
    }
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
    if (menu.parentElement !== host) { close(); host.append(menu); }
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
}

export async function setupTags(container, prefs) {
  attachTags(container, prefs, document.querySelector("footer"));

  document.querySelector("[data-tags]")?.parentElement.addEventListener("click", event => {
    const mode = event.target.dataset?.tags;
    if (!mode) return;
    off = new Set(mode === "none" ? names : []);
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
  // The saved order first, then the new files.
  names = [...order.filter(n => names.includes(n)), ...names.filter(n => !order.includes(n))];
  drawFiles();
  await refresh();
  ready(tags);
}
