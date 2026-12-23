// The Ideas tab: look for pictures by a tag on several sites and take their tags.
// The tab bar mounts it with openIdeas() / closeIdeas().
import { tagsReady, allTags, fileTags } from "../prompt/tags.js";
import { merge } from "../prompt/tagfile.js";
import { SITES, SORTS, typedTags } from "./sites.js";
import { SEEDS } from "./seeds.js";
import { createGrid } from "./grid.js";
import { loadNearEnd } from "../tiles/more.js";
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
// Several sites can be on at once; the first time, the one that was chosen before (or the first).
saved.sites = (saved.sites ?? [saved.site]).filter(id => SITES.some(s => s.id === id));
if (!saved.sites.length) saved.sites = [SITES[0].id];
saved.columns ??= 4;
saved.minScore ??= 0;
if (!SORTS.some(([key]) => key === saved.sort)) saved.sort = "now"; // (older versions kept Civitai's own words here) with no tag typed, what is popular now

const $ = selector => view.querySelector(selector);
const form = $(".ideas-search");
const input = form.elements.q;
const status = $(".ideas-status");
const scroller = $(".ideas-scroll");
const sort = $("[name=sort]");
const nsfw = $("[name=nsfw]");
const columns = $("[name=columns]");
const minScore = $("[name=minScore]");

async function copyItem(item) {
  try { await item.ensure?.(); } catch { /* the text below says it */ }
  const text = promptOf(item);
  if (text) copyText(text); else copyText.empty();
}
const grid = createGrid($(".ideas-wall"), { onOpen: i => openViewer(grid.items.map(toViewerImage), i, () => false, [], complete), onCopy: copyItem, scroller });
const enabled = () => SITES.filter(s => saved.sites.includes(s.id));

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

// The sites are switches: any number can be on, but one stays on. Only the filters that every site that is on can honour are shown.
function drawSites() {
  $(".ideas-sites").replaceChildren(...SITES.map(s => {
    const on = saved.sites.includes(s.id);
    const tab = Object.assign(document.createElement("button"), { type: "button", textContent: s.name });
    tab.setAttribute("aria-pressed", on);
    tab.addEventListener("click", () => {
      if (on && saved.sites.length === 1) return;
      saved.sites = on ? saved.sites.filter(id => id !== s.id) : [...saved.sites, s.id];
      store(); drawSites(); drawOptions(); search();
    });
    return tab;
  }));
}
const scored = () => enabled().every(s => s.scored !== false);
// The orders that every site that is on can honour (some take them only with no tag typed). A site that has no order
// of its own (`anyOrder`: it gives its best matches) does not narrow the list; with such sites alone there is nothing to choose.
const orders = () => {
  const ordered = enabled().filter(s => !s.anyOrder);
  if (!ordered.length) return SORTS.slice(0, 1);
  return SORTS.filter(([key]) => ordered.every(s => (typeof s.sorts === "function" ? s.sorts(typedTags(input.value).length) : s.sorts).includes(key)));
};
const order = () => { const list = orders(); return list.some(([key]) => key === saved.sort) ? saved.sort : list[0][0]; };
function drawOptions() {
  minScore.closest("label").hidden = !scored();
  const list = orders();
  sort.hidden = list.length < 2; // one order only: nothing to choose
  sort.replaceChildren(...list.map(([value, label]) => new Option(label, value)));
  sort.value = order();
}

// One search at a time: a newer one makes an older answer ignored.
let ticket = 0;
let cursors = {}; // where each site on stands; null = it has nothing more
let more = false;
let loading = false;

function search() {
  ticket++;
  grid.clear();
  cursors = {};
  more = true;
  loading = false;
  status.textContent = "";
  drawOptions(); // what can be ordered depends on the tags typed
  loadMore();
}
function run(text) {
  input.value = text;
  search();
}

// The pictures of the sites that are on, mixed one by one, so that no site fills the wall alone.
function mix(lists) {
  const out = [];
  for (let i = 0; lists.some(list => i < list.length); i++) for (const list of lists) if (i < list.length) out.push(list[i]);
  return out;
}

async function loadMore() {
  if (loading || !more) return;
  loading = true;
  const mine = ticket;
  status.textContent = t("Завантаження…");
  const sites = enabled();
  const floor = scored() ? Number(saved.minScore) || 0 : 0;
  try {
    // Pictures without tags are dropped, and Civitai has no search by word, so its pages are read and filtered here.
    // What is found is shown at once; the search goes on until there is a screenful.
    let found = 0;
    let message = "";
    const failed = new Map();
    for (let tries = 0; tries < 15 && more && found < 16; tries++) {
      if (tries) status.textContent = t("Шукаю далі… переглянуто сторінок: {0}, знайдено: {1}", tries, found);
      const asked = sites.filter(s => cursors[s.id] !== null);
      const options = { query: input.value, nsfw: nsfw.checked, sort: order(), floor };
      const answers = await Promise.all(asked.map(s => s.search({ ...options, cursor: cursors[s.id] }).catch(error => ({ error }))));
      if (mine !== ticket) return;
      const lists = [];
      answers.forEach((answer, i) => {
        const id = asked[i].id;
        if (answer.error) { cursors[id] = null; failed.set(asked[i].name, /429/.test(answer.error.message) ? t("просить почекати: забагато запитів") : answer.error.message); return; }
        cursors[id] = answer.next;
        message ||= answer.message ?? "";
        for (const item of answer.items) item.site ??= asked[i].name;
        lists.push(answer.items.filter(item => (item.score ?? 0) >= floor));
      });
      more = sites.some(s => cursors[s.id] !== null);
      found += grid.add(mix(lists));
    }
    // One site that does not answer does not stop the others: they go on, and its name is said.
    const silent = failed.size ? t("Не відповіли: {0}.", [...failed].map(([name, why]) => `${name} (${why})`).join("; ")) : "";
    if (grid.items.length) status.textContent = [more ? "" : t("Це все."), silent].filter(Boolean).join(" ");
    else if (failed.size && failed.size === sites.length) throw new Error([...failed].map(([name, why]) => `${name}: ${why}`).join("; "));
    else status.textContent = message || (floor ? t("Нічого не знайдено. Спробуй менше реакцій, інший тег або сайт.") : t("Нічого не знайдено. Спробуй інший тег або сайт."));
  } catch (error) {
    if (mine !== ticket) return;
    more = false;
    status.textContent = t("Не вдалося завантажити ({0}). Спробуй ще раз або обери інший сайт.", error.message);
  }
  loading = false;
  if (mine === ticket && more) nearEnd(); // the end may still be near: a tall screen, or tiles that are small yet
}
const nearEnd = loadNearEnd(scroller, loadMore);

form.addEventListener("submit", event => { event.preventDefault(); search(); });
$(".dice").addEventListener("click", () => { drawExamples(); run(pick(1)[0]); });
attachSuggest(input, suggestions, run);

sort.addEventListener("change", () => { saved.sort = sort.value; store(); search(); });
minScore.value = saved.minScore || "";
minScore.addEventListener("change", () => { saved.minScore = Math.max(0, Math.floor(Number(minScore.value) || 0)); minScore.value = saved.minScore || ""; store(); search(); });
nsfw.checked = !!saved.nsfw;
nsfw.addEventListener("change", () => { saved.nsfw = nsfw.checked; store(); search(); });
columns.value = saved.columns;
function applyColumns() { grid.columns(columns.value); $("output").textContent = columns.value; }
columns.addEventListener("input", () => { saved.columns = Number(columns.value); store(); applyColumns(); });
applyColumns();

// Opening the tab for the first time takes a random tag and shows its pictures.
let started = false;
let scrolled = 0;
export async function openIdeas() {
  view.hidden = false;
  scroller.scrollTop = scrolled; // a hidden box forgets where it was scrolled
  if (started) return;
  started = true;
  drawSites();
  drawOptions();
  await Promise.race([tagsReady, new Promise(resolve => setTimeout(resolve, 2000))]);
  drawExamples();
  run(pick(1)[0]);
}
export function closeIdeas() {
  if (!view.hidden) scrolled = scroller.scrollTop;
  view.hidden = true;
}
