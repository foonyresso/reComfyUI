// The Ideas tab: look for pictures by a tag on several sites and take their tags.
// The tab bar mounts it with openIdeas() / closeIdeas().
import { tagsReady, allTags, fileTags } from "../prompt/tags.js";
import { merge } from "../prompt/tagfile.js";
import { SITES } from "./sites.js";
import { SEEDS } from "./seeds.js";
import { createGrid } from "./grid.js";
import { openViewer } from "../models/viewer.js";
import { toViewerImage, complete } from "./shape.js";
import { attachSuggest } from "./suggest.js";
import { allTags as promptOf, copyText } from "./copy.js";
import { t } from "../lang/index.js";

const MIN_COUNT = 10000; // a tag used less often is too rare to make a good first picture
const POOL = 200;
const view = document.getElementById("ideas");

const saved = JSON.parse(localStorage.recomfyIdeas ?? "{}");
const store = () => { localStorage.recomfyIdeas = JSON.stringify(saved); };
saved.site = SITES.some(s => s.id === saved.site) ? saved.site : SITES[0].id;
saved.columns ??= 4;

const $ = selector => view.querySelector(selector);
const form = $(".ideas-search");
const input = form.elements.q;
const status = $(".ideas-status");
const scroller = $(".ideas-scroll");
const sort = $("[name=sort]");
const period = $("[name=period]");
const nsfw = $("[name=nsfw]");
const columns = $("[name=columns]");

async function copyItem(item) {
  try { await item.ensure?.(); } catch { /* the text below says it */ }
  const text = promptOf(item);
  if (text) copyText(text); else copyText.empty();
}
const grid = createGrid($(".ideas-wall"), { onOpen: i => openViewer(grid.items.map(toViewerImage), i, () => false, [], complete), onCopy: copyItem });
const site = () => SITES.find(s => s.id === saved.site);

// The pictures are tagged the booru way, so tags come from the Danbooru files. Dictionaries and the like are no use
// here; without such a file the built-in list is used for random tags, and every file for suggestions.
let merged = { key: "", tags: null }; // merging a few hundred thousand tags is slow, so it is done once per set of files
function boorus() {
  const own = fileTags().filter(file => /danbooru/i.test(file.name));
  const key = own.map(file => `${file.name}:${file.tags.length}`).join("|");
  if (key !== merged.key) merged = { key, tags: own.length ? merge(own.map(file => file.tags)) : null };
  return merged.tags;
}
const suggestions = () => boorus() ?? allTags();

// Random tags: well-used general tags of those files, or the built-in list when there are none.
function pool() {
  const general = (boorus() ?? []).filter(tag => !tag.type && /^[a-z0-9_]+$/.test(tag.name));
  const used = general.filter(tag => tag.count >= MIN_COUNT);
  const list = used.length >= 20 ? used : general.slice(0, POOL);
  return list.length ? list.map(tag => tag.name.replace(/_/g, " ")) : SEEDS.map(name => name.replace(/_/g, " "));
}
function pick(count) {
  const list = pool();
  const chosen = new Set();
  while (chosen.size < Math.min(count, list.length)) chosen.add(list[Math.floor(Math.random() * list.length)]);
  return [...chosen];
}
function drawExamples() {
  $(".chips").replaceChildren(...pick(6).map(name => {
    const chip = Object.assign(document.createElement("button"), { type: "button", textContent: name });
    chip.addEventListener("click", () => run(name));
    return chip;
  }));
}

function drawSites() {
  $(".ideas-sites").replaceChildren(...SITES.map(s => {
    const tab = Object.assign(document.createElement("button"), { type: "button", textContent: s.name });
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", s.id === saved.site);
    tab.addEventListener("click", () => { saved.site = s.id; store(); drawSites(); drawOptions(); search(); });
    return tab;
  }));
}
function drawOptions() {
  const s = site();
  for (const [select, list, key] of [[sort, s.sorts, "sort"], [period, s.periods, "period"]]) {
    select.hidden = !list;
    if (!list) continue;
    select.replaceChildren(...list.map(([value, label]) => new Option(label, value)));
    select.value = list.some(([value]) => value === saved[key]) ? saved[key] : list[0][0];
  }
}

// One search at a time: a newer one makes an older answer ignored.
let ticket = 0;
let cursor;
let more = false;
let loading = false;

function search() {
  ticket++;
  grid.clear();
  cursor = undefined;
  more = true;
  loading = false;
  status.textContent = "";
  if (!input.value.trim()) { more = false; status.textContent = t("Введи тег, щоб знайти картинки."); return; }
  loadMore();
}
function run(text) {
  input.value = text;
  search();
}

async function loadMore() {
  if (loading || !more) return;
  loading = true;
  const mine = ticket;
  status.textContent = t("Завантаження…");
  try {
    // Pictures without tags are dropped, and Civitai has no search by word, so its pages are read and filtered here.
    // What is found is shown at once; the search goes on until there is a screenful.
    let found = 0;
    let message = "";
    for (let tries = 0; tries < 15 && more && found < 16; tries++) {
      if (tries) status.textContent = t("Шукаю у промптах… переглянуто сторінок: {0}, знайдено: {1}", tries, found);
      const result = await site().search({ query: input.value, cursor, nsfw: nsfw.checked, sort: sort.value, period: period.value });
      if (mine !== ticket) return;
      cursor = result.next;
      more = result.next != null;
      found += grid.add(result.items);
      message ||= result.message ?? "";
    }
    status.textContent = grid.items.length ? (more ? "" : t("Це все.")) : (message || t("Нічого не знайдено. Спробуй інший тег або сайт."));
  } catch (error) {
    if (mine !== ticket) return;
    more = false;
    status.textContent = t("Не вдалося завантажити ({0}). Спробуй ще раз або обери інший сайт.", error.message);
  }
  loading = false;
  // A tall screen may be still empty after one page.
  if (mine === ticket && more && scroller.scrollHeight <= scroller.clientHeight + 200) loadMore();
}
new IntersectionObserver(entries => { if (entries[0].isIntersecting) loadMore(); }, { root: scroller, rootMargin: "800px" })
  .observe($(".ideas-end"));

form.addEventListener("submit", event => { event.preventDefault(); search(); });
$(".dice").addEventListener("click", () => { drawExamples(); run(pick(1)[0]); });
attachSuggest(input, suggestions, run);

for (const [select, key] of [[sort, "sort"], [period, "period"]])
  select.addEventListener("change", () => { saved[key] = select.value; store(); search(); });
nsfw.checked = !!saved.nsfw;
nsfw.addEventListener("change", () => { saved.nsfw = nsfw.checked; store(); search(); });
columns.value = saved.columns;
function applyColumns() { grid.columns(columns.value); $("output").textContent = columns.value; }
columns.addEventListener("input", () => { saved.columns = Number(columns.value); store(); applyColumns(); });
applyColumns();

// Opening the tab for the first time takes a random tag and shows its pictures.
let started = false;
export async function openIdeas() {
  view.hidden = false;
  if (started) return;
  started = true;
  drawSites();
  drawOptions();
  await Promise.race([tagsReady, new Promise(resolve => setTimeout(resolve, 2000))]);
  drawExamples();
  run(pick(1)[0]);
}
export function closeIdeas() { view.hidden = true; }
