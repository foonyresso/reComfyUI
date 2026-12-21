// The image sites. Each one turns a search into a page of pictures that have tags:
//   search({ query, cursor, nsfw, sort }) -> { items, next }
//   item: { id, thumb, full, original, width, height, tags: [{ name, type }], page, raw, score, md5 }
// `md5` is the file's hash where the site gives it: the same picture on two sites (Danbooru and Safebooru share many) is shown once.
// `score` is the site's count of reactions (votes, likes), what the "least reactions" filter reads.
// A site with `scored: false` has no usable reaction count. 
// `next` is the cursor for the following page, or null when there is nothing more.
// Pictures without tags are dropped, as asked: the tab is for taking tags.
import { t } from "../lang/index.js";

const PER_PAGE = 40;
const KEEP_EXTENSIONS = /^(jpe?g|png|webp|gif|avif)$/i;

// Danbooru is asked through ComfyUI first (Python, with the client its firewall lets in); if that fails, from the page itself.
async function direct(url) {
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(response.status);
  return response.json();
}

async function get(url, ownBrowser = false) {
  try {
    return await viaComfy(url);
  } catch (error) {
    if (!ownBrowser) throw error;
    try { return await direct(url); } catch (second) { throw new Error(`${error.message}; from the page ${second.message}`); }
  }
}

async function viaComfy(url) {
  const response = await fetch(`api/ideas?url=${encodeURIComponent(url)}`, { headers: { "X-reComfyUI": "1" } });
  const text = await response.text();
  if (!response.ok) {
    let why = response.status;
    try { why = JSON.parse(text).error ?? why; } catch { /* the route is missing: restart ComfyUI */ }
    throw new Error(`${new URL(url).hostname}: ${why}`);
  }
  if (!text.trim()) return []; // some sites answer an empty search with an empty body
  return JSON.parse(text);
}

const tagList = (string, type = 0) => string.split(/\s+/).filter(Boolean).map(name => ({ name, type }));
// Several tags are typed with commas ("red eyes, white hair"). Where a site cannot search for all of them at once,
// the first is searched there and the page keeps only the pictures that also have the others.
export const typedTags = text => text.split(",").map(name => name.trim().toLowerCase().replace(/_/g, " ")).filter(Boolean);
// How the pictures are ordered. Each site lists the keys it can honour (`sorts`, a list or a function of the typed tags),
// and the page offers only those that every site that is on can.
export const SORTS = [
  ["new", t("Нові")], ["now", t("Популярні зараз")], ["week", t("Популярні за тиждень")],
  ["month", t("Популярні за місяць")], ["all", t("Популярні за весь час")],
];
const hasAll = (names, wanted) => wanted.every(tag => names.includes(tag));
// Booru sites use underscores in tags, so a typed "long hair" is searched as long_hair.
const booruTag = query => query.trim().replace(/\s+/g, "_");
// Danbooru's picture server refuses browsers, so its pictures come through ComfyUI (ideas/__init__.py).
const viaPictures = url => (url ? `api/ideas/image?url=${encodeURIComponent(url)}` : url);
const query = params => new URLSearchParams(params).toString();

// Danbooru and Aibooru (Danbooru's software, for pictures made with AI) speak the same way.
function danbooruLike(id, name, host) {
  return {
    id,
    name,
    sorts: ["new", "now", "week", "month", "all"],
    async search({ query: text, cursor = 1, nsfw, sort = "new" }) {
      const [first, ...rest] = typedTags(text); // a free account may search for two tags, the rating takes one (the order does not count)
      const find = async order => get(`https://${host}/posts.json?${query({ tags: `${booruTag(first ?? "")} ${nsfw ? "" : "rating:g"} ${order}`.replace(/\s+/g, " ").trim(), limit: PER_PAGE, page: cursor })}`, true);
      const order = { new: "", now: "order:rank", week: "order:score age:<1w", month: "order:score age:<1mo", all: "order:score" }[sort] ?? "";
      // The whole history of a very common tag is more than its database can sort in time: the last month then.
      const posts = await find(order).catch(error => (sort === "all" ? find("order:score age:<1mo") : Promise.reject(error)));
      const items = posts.filter(p => (p.large_file_url || p.file_url) && KEEP_EXTENSIONS.test(p.file_ext ?? "")).map(p => {
        const named = [...tagList(p.tag_string_character, 4), ...tagList(p.tag_string_copyright, 3), ...tagList(p.tag_string_general, 0)];
        const sample = p.variants?.find(v => v.type === "720x720")?.url;
        return {
          id: `${id}-${p.id}`, page: `https://${host}/posts/${p.id}`,
          thumb: viaPictures(sample ?? p.preview_file_url ?? p.large_file_url), full: viaPictures(p.large_file_url || p.file_url), original: viaPictures(p.file_url),
          width: p.image_width, height: p.image_height, score: p.score ?? 0, md5: p.md5, tags: named, artists: tagList(p.tag_string_artist, 1),
        };
      }).filter(item => item.tags.length && hasAll(item.tags.map(tag => tag.name.replace(/_/g, " ")), rest));
      return { items, next: posts.length ? cursor + 1 : null };
    },
  };
}
const danbooru = danbooruLike("danbooru", "Danbooru", "danbooru.donmai.us");
const aibooru = danbooruLike("aibooru", "Aibooru", "aibooru.online");

const safebooru = {
  id: "safebooru",
  name: "Safebooru",
  sorts: ["new"], // it has no votes to order by
  scored: false, // its votes are empty (null or 1), so "least reactions" would mean nothing there
  async search({ query: text, cursor = 0 }) {
    const posts = await get(`https://safebooru.org/index.php?${query({ page: "dapi", s: "post", q: "index", json: 1, tags: typedTags(text).map(booruTag).join(" "), limit: PER_PAGE, pid: cursor })}`);
    const items = posts.filter(p => p.image && p.tags?.trim()).map(p => {
      const base = p.image.replace(/\.\w+$/, "");
      const full = `https://safebooru.org/images/${p.directory}/${p.image}`;
      return {
        id: `safebooru-${p.id}`, page: `https://safebooru.org/index.php?page=post&s=view&id=${p.id}`,
        thumb: Number(p.sample) ? `https://safebooru.org/samples/${p.directory}/sample_${base}.jpg` : full, full, original: full,
        width: p.width, height: p.height, score: Number(p.score) || 0, md5: p.hash, tags: tagList(p.tags),
      };
    });
    return { items, next: posts.length ? cursor + 1 : null };
  },
};

// TBIB speaks like Safebooru but has every rating, and its pictures are Danbooru's (the same file shows once, by md5).
const tbib = {
  id: "tbib",
  name: "TBIB",
  sorts: ["new"],
  scored: false,
  async search({ query: text, cursor = 0, nsfw }) {
    const tags = [...typedTags(text).map(booruTag), nsfw ? "" : "rating:safe"].filter(Boolean).join(" ");
    const posts = await get(`https://tbib.org/index.php?${query({ page: "dapi", s: "post", q: "index", json: 1, tags, limit: PER_PAGE, pid: cursor })}`);
    const items = posts.filter(p => p.image && p.tags?.trim()).map(p => {
      const base = p.image.replace(/\.\w+$/, "");
      const full = `https://tbib.org/images/${p.directory}/${p.image}`;
      return {
        id: `tbib-${p.id}`, page: `https://tbib.org/index.php?page=post&s=view&id=${p.id}`,
        thumb: p.sample === true || Number(p.sample) ? `https://tbib.org/samples/${p.directory}/sample_${base}.jpg` : full, full, original: full,
        width: p.width, height: p.height, score: Number(p.score) || 0, md5: p.hash, tags: tagList(p.tags),
      };
    });
    return { items, next: posts.length ? cursor + 1 : null };
  },
};

// e621: its pictures are asked for through ComfyUI too (it wants a client that names the project). Tags come as one list.
const e621 = {
  id: "e621",
  name: "e621",
  sorts: ["new", "now", "week", "month", "all"],
  async search({ query: text, cursor = 1, nsfw, sort = "new" }) {
    const order = { new: "", now: "order:score date:day", week: "order:score date:week", month: "order:score date:month", all: "order:score" }[sort] ?? "";
    const tags = [...typedTags(text).map(booruTag), nsfw ? "" : "rating:s", order].filter(Boolean).join(" ");
    const answer = await get(`https://e621.net/posts.json?${query({ tags, limit: PER_PAGE, page: cursor })}`);
    const posts = Array.isArray(answer) ? answer : answer.posts ?? [];
    const items = posts.filter(p => KEEP_EXTENSIONS.test(p.files?.meta?.ext ?? "") && p.files?.original?.url && p.tags?.length).map(p => {
      const files = p.files;
      const sample = files.sample?.jpg ?? files.original.url;
      return {
        id: `e621-${p.id}`, page: `https://e621.net/posts/${p.id}`,
        thumb: viaPictures(sample), full: viaPictures(sample), original: viaPictures(files.original.url),
        width: files.original.width, height: files.original.height, score: p.stats?.score?.total ?? 0, md5: files.meta.md5,
        tags: p.tags.map(name => ({ name, type: 0 })),
      };
    });
    return { items, next: posts.length ? cursor + 1 : null };
  },
};

// Konachan and yande.re share the Moebooru software, so one function serves both.
// They order by score, and their "popular lately" lists (a day, a week, a month) take no tags.
const PERIODS = { now: "1d", week: "1w", month: "1m" };
function moebooru(id, name, host, safeTag) {
  return {
    id, name,
    sorts: tags => (tags ? ["new", "all"] : ["new", "now", "week", "month", "all"]),
    async search({ query: text, cursor = 1, nsfw, sort = "new" }) {
      const wanted = typedTags(text);
      const popular = PERIODS[sort] && !wanted.length;
      if (popular && cursor > 1) return { items: [], next: null }; // the list comes whole
      const tags = wanted.map(booruTag).join(" ") + (sort === "all" ? " order:score" : "") + (nsfw ? "" : ` ${safeTag}`);
      const url = popular ? `https://${host(nsfw)}/post/popular_recent.json?period=${PERIODS[sort]}` : `https://${host(nsfw)}/post.json?${query({ tags: tags.trim(), limit: PER_PAGE, page: cursor })}`;
      let posts = await get(url);
      if (popular && !nsfw) posts = posts.filter(p => p.rating === "s"); // the popular lists have every rating
      const items = posts.filter(p => p.file_url && p.tags?.trim() && KEEP_EXTENSIONS.test(p.file_ext ?? p.file_url.split(".").pop())).map(p => ({
        id: `${id}-${p.id}`, page: `https://${host(nsfw)}/post/show/${p.id}`,
        thumb: p.sample_url || p.file_url, full: p.sample_url || p.file_url, original: p.file_url,
        width: p.width, height: p.height, score: Number(p.score) || 0, md5: p.md5, tags: tagList(p.tags),
      }));
      return { items, next: popular ? null : posts.length ? cursor + 1 : null };
    },
  };
}
const konachan = moebooru("konachan", "Konachan", nsfw => nsfw ? "konachan.com" : "konachan.net", "rating:safe");
const yandere = moebooru("yandere", "yande.re", () => "yande.re", "rating:s");

// Civitai: its own tags (the block of tags on a picture's page) are looked up by name and give the id that the site's
// feed filters by. This is the site's internal API (tRPC), the one its pages use; the public REST one cannot filter by tag.
// The prompt is what is copied, and it comes with the picture only on request, so each item loads it when needed.
const CIVITAI_HOST = "https://civitai.red";
const CIVITAI_CDN = "https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA"; // the same for every picture
const trpc = async (name, input) =>
  (await get(`${CIVITAI_HOST}/api/trpc/${name}?input=${encodeURIComponent(JSON.stringify({ json: input }))}`)).result.data.json;

const tagIds = new Map();
async function exactTag(key) {
  if (!tagIds.has(key)) {
    const found = await trpc("tag.getAll", { limit: 20, query: key, entityType: ["Image"], sort: "Most Images" });
    tagIds.set(key, found.items.find(tag => tag.name.toLowerCase() === key)?.id ?? null);
  }
  return tagIds.get(key);
}
// The tag as typed, or, when Civitai has no such tag, the longest word of it that is one ("pearl necklace" -> "necklace").
async function civitaiTag(name) {
  const key = name.trim().toLowerCase().replace(/_/g, " ");
  const id = await exactTag(key);
  if (id != null) return id;
  for (const word of key.split(" ").filter(w => w.length > 2).sort((a, b) => b.length - a.length)) {
    const found = await exactTag(word);
    if (found != null) return found;
  }
  return null;
}

const promptTags = prompt => prompt.split(",").map(name => name.trim()).filter(Boolean).map(name => ({ name, type: 0 }));
const STATS = ["likeCount", "heartCount", "laughCount", "cryCount", "tippedAmountCount", "commentCount"];
function civitaiItem(p) {
  const picture = size => `${CIVITAI_CDN}/${p.url}/${size}/${p.url}.jpeg`;
  const stats = Object.fromEntries(STATS.map(key => [key, p.stats?.[`${key}AllTime`]]).filter(([, value]) => value));
  const item = {
    id: `civitai-${p.id}`, page: `${CIVITAI_HOST}/images/${p.id}`,
    thumb: picture("width=450"), full: picture("width=1600"), original: picture("original=true"),
    width: p.width, height: p.height, raw: true, tags: [], prompt: "", meta: {}, resources: [],
    user: p.user?.username, created: p.createdAt, nsfw: p.nsfwLevel, stats: p.stats ? stats : undefined,
    score: ["likeCount", "heartCount", "laughCount", "cryCount"].reduce((sum, key) => sum + (stats[key] ?? 0), 0),
    async ensure() { // how the picture was made, asked for when it is first needed
      if (item.prompt) return;
      const data = await trpc("image.getGenerationData", { id: p.id });
      const meta = data.meta ?? {};
      item.meta = Object.fromEntries(Object.entries(meta).filter(([, value]) => ["string", "number"].includes(typeof value) && String(value).length < 8000));
      item.resources = (data.resources ?? []).map(r => ({ name: r.modelName, version: r.versionName, type: r.modelType, weight: r.strength, versionId: r.versionId }));
      item.prompt = (meta.prompt ?? "").trim();
      item.tags = promptTags(item.prompt);
    },
  };
  return item;
}

// The prompts are loaded a few at a time, and an item that has all the words stays.
async function keepWith(items, words) {
  const kept = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      try { await item.ensure(); } catch { continue; }
      const text = item.prompt.toLowerCase().replace(/_/g, " ");
      if (words.every(word => text.includes(word))) kept.push(item);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return items.filter(item => kept.includes(item)); // the order of the feed
}

const civitai = {
  id: "civitai",
  name: "Civitai",
  sorts: ["new", "now", "week", "month", "all"],
  async search({ query: text, cursor, nsfw, sort = "new" }) {
    const [first, ...rest] = typedTags(text);
    const id = first ? await civitaiTag(first) : null;
    if (first && id == null) return { items: [], next: null, message: t("На Civitai немає такого тегу. Спробуй інший або інший сайт.") };
    const order = { new: ["Newest", "AllTime"], now: ["Most Reactions", "Day"], week: ["Most Reactions", "Week"], month: ["Most Reactions", "Month"], all: ["Most Reactions", "AllTime"] }[sort] ?? ["Newest", "AllTime"];
    const input = { limit: 50, sort: order[0], period: order[1], browsingLevel: nsfw ? 31 : 1, useIndex: false, withMeta: true };
    if (id != null) input.tags = [id];
    if (cursor) input.cursor = cursor;
    const data = await trpc("image.getInfinite", input);
    // Only pictures that have a prompt to take, and no videos.
    let items = data.items.filter(p => p.type === "image" && p.hasPositivePrompt && p.url).map(civitaiItem);
    // The feed filters by one tag (more of them would mean "any of"), so the others are looked for in the prompt.
    if (rest.length) items = await keepWith(items, rest);
    return { items, next: data.nextCursor ?? null };
  },
};

export const SITES = [civitai, danbooru, aibooru, safebooru, tbib, e621, konachan, yandere];
