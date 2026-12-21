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

async function viaComfy(url, asText = false) {
  const response = await fetch(`api/ideas?url=${encodeURIComponent(url)}`, { headers: { "X-reComfyUI": "1" } });
  const text = await response.text();
  if (!response.ok) {
    let why = response.status;
    try { why = JSON.parse(text).error ?? why; } catch { /* the route is missing: restart ComfyUI */ }
    throw new Error(`${new URL(url).hostname}: ${why}`);
  }
  if (asText) return text;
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
// The same thing is called differently on different sites: "girl" is "1girl" on the Danbooru family and "female" on e621.
// Only the words listed here are changed; any other tag is searched as typed.
const SYNONYMS = { girl: { all: "1girl", e621: "female" }, boy: { all: "1boy", e621: "male" } };
const forSite = (site, text) => typedTags(text).map(tag => SYNONYMS[tag]?.[site] ?? SYNONYMS[tag]?.all ?? tag);
// A site finds nothing for a tag it does not have, so each typed tag is looked up first: itself when the site has it,
// else the most used tag that contains it. `find(word, loose)` gives the site's tags [{ name, count }], most used first.
function tagResolver(find) {
  const known = new Map();
  return async tag => {
    if (known.has(tag)) return known.get(tag);
    let answer = tag;
    try {
      // A tag the site has but hardly anyone used ("red_eye", one picture) is a typing slip, so it is swapped too.
      const exact = (await find(tag, false)).find(found => found.name === tag);
      if (!exact || exact.count < 20) {
        let list = await find(tag, true);
        if (!list.length && /^\d/.test(tag)) list = await find(tag.replace(/^\d+/, ""), true);
        answer = exact ? (list[0]?.count >= exact.count * 20 ? list[0].name : tag) : list.find(found => found.name === tag)?.name ?? list[0]?.name ?? tag;
      }
    } catch { /* the typed tag is searched as it is */ }
    known.set(tag, answer);
    return answer;
  };
}
// Danbooru's software (Danbooru, Aibooru, e621): `*word*` is a part of a name.
const danbooruTags = host => async (word, loose) =>
  (await get(`https://${host}/tags.json?${query({ "search[name_matches]": loose ? `*${word}*` : word, "search[order]": "count", limit: 20 })}`))
    .map(tag => ({ name: tag.name, count: tag.post_count })).filter(tag => tag.count > 0);
// Safebooru and TBIB answer the tag list in XML.
const gelbooruTags = host => async (word, loose) => {
  const xml = new DOMParser().parseFromString(await viaComfy(`https://${host}/index.php?${query({ page: "dapi", s: "tag", q: "index", ...(loose ? { name_pattern: `%${word}%`, limit: 100 } : { name: word }) })}`, true), "text/xml");
  return [...xml.querySelectorAll("tag")].map(tag => ({ name: tag.getAttribute("name"), count: Number(tag.getAttribute("count")) }))
    .filter(tag => tag.count > 0).sort((a, b) => b.count - a.count);
};
const hasAll = (names, wanted) => wanted.every(tag => names.includes(tag));
// Booru sites use underscores in tags, so a typed "long hair" is searched as long_hair.
const booruTag = query => query.trim().replace(/\s+/g, "_");
// Danbooru's picture server refuses browsers, so its pictures come through ComfyUI (ideas/__init__.py).
const viaPictures = url => (url ? `api/ideas/image?url=${encodeURIComponent(url)}` : url);
const query = params => new URLSearchParams(params).toString();

// Danbooru and Aibooru (Danbooru's software, for pictures made with AI) speak the same way.
function danbooruLike(id, name, host) {
  const nearest = tagResolver(danbooruTags(host));
  return {
    id,
    name,
    sorts: ["new", "now", "week", "month", "all"],
    async search({ query: text, cursor = 1, nsfw, sort = "new", floor = 0 }) {
      const [first, ...rest] = await Promise.all(forSite(id, text).map(booruTag).map(nearest)).then(list => list.map(tag => tag.replace(/_/g, " "))); // a free account may search for two tags, the rating takes one (the order does not count)
      // With a floor of reactions the site itself drops the weak ones (a new picture has few, so reading pages here would crawl);
      // a free account takes two tags, so then the rating is checked below instead of being asked for.
      const score = floor ? `score:>=${floor}` : "";
      const askRating = !nsfw && !(floor && first);
      const find = async order => get(`https://${host}/posts.json?${query({ tags: `${booruTag(first ?? "")} ${askRating ? "rating:g" : ""} ${score} ${order}`.replace(/\s+/g, " ").trim(), limit: PER_PAGE, page: cursor })}`, true);
      const order = { new: "", now: "order:rank", week: "order:score age:<1w", month: "order:score age:<1mo", all: "order:score" }[sort] ?? "";
      // The whole history of a very common tag is more than its database can sort in time: the last month then.
      const posts = await find(order).catch(error => (sort === "all" ? find("order:score age:<1mo") : Promise.reject(error)));
      const items = posts.filter(p => (p.large_file_url || p.file_url) && KEEP_EXTENSIONS.test(p.file_ext ?? "") && (nsfw || askRating || p.rating === "g")).map(p => {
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

const safeNearest = tagResolver(gelbooruTags("safebooru.org"));
const safebooru = {
  id: "safebooru",
  name: "Safebooru",
  sorts: ["new"], // it has no votes to order by
  scored: false, // its votes are empty (null or 1), so "least reactions" would mean nothing there
  async search({ query: text, cursor = 0 }) {
    const posts = await get(`https://safebooru.org/index.php?${query({ page: "dapi", s: "post", q: "index", json: 1, tags: (await Promise.all(forSite("safebooru", text).map(booruTag).map(safeNearest))).join(" "), limit: PER_PAGE, pid: cursor })}`);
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
const tbibNearest = tagResolver(gelbooruTags("tbib.org"));
const tbib = {
  id: "tbib",
  name: "TBIB",
  sorts: ["new"],
  scored: false,
  async search({ query: text, cursor = 0, nsfw }) {
    const tags = [...(await Promise.all(forSite("tbib", text).map(booruTag).map(tbibNearest))), nsfw ? "" : "rating:safe"].filter(Boolean).join(" ");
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
const e621Nearest = tagResolver(danbooruTags("e621.net"));
const e621 = {
  id: "e621",
  name: "e621",
  sorts: ["new", "now", "week", "month", "all"],
  async search({ query: text, cursor = 1, nsfw, sort = "new", floor = 0 }) {
    const order = { new: "", now: "order:score date:day", week: "order:score date:week", month: "order:score date:month", all: "order:score" }[sort] ?? "";
    const tags = [...(await Promise.all(forSite("e621", text).map(booruTag).map(e621Nearest))), nsfw ? "" : "rating:s", floor ? `score:>=${floor}` : "", order].filter(Boolean).join(" ");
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
  // Their own vocabulary: "1girl" is rare on Konachan and absent on yande.re. `tag.json` takes a part of a name.
  const nearest = tagResolver(async word => (await get(`https://${host(false)}/tag.json?${query({ name: word, order: "count", limit: 20 })}`)).filter(tag => tag.count > 0));
  return {
    id, name,
    sorts: tags => (tags ? ["new", "all"] : ["new", "now", "week", "month", "all"]),
    async search({ query: text, cursor = 1, nsfw, sort = "new", floor = 0 }) {
      const wanted = await Promise.all(forSite(id, text).map(booruTag).map(nearest));
      const popular = PERIODS[sort] && !wanted.length;
      if (popular && cursor > 1) return { items: [], next: null }; // the list comes whole
      const tags = wanted.join(" ") + (sort === "all" ? " order:score" : "") + (floor && !popular ? ` score:>=${floor}` : "") + (nsfw ? "" : ` ${safeTag}`);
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
// Civitai answers "too many requests" (429) when asked fast. Then the question waits a little and is asked again,
// and when it still does not go through, the message says to wait instead of showing a code.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const trpc = async (name, input) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return (await get(`${CIVITAI_HOST}/api/trpc/${name}?input=${encodeURIComponent(JSON.stringify({ json: input }))}`)).result.data.json;
    } catch (error) {
      if (!/429/.test(error.message)) throw error;
      if (attempt >= 3) throw Object.assign(new Error(t("Civitai просить почекати: забагато запитів. Спробуй через хвилину.")), { busy: true });
      await wait(1500 * attempt);
    }
  }
};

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
const generation = new Map();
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
      if (!generation.has(p.id)) generation.set(p.id, trpc("image.getGenerationData", { id: p.id }).catch(error => { generation.delete(p.id); throw error; }));
      const data = await generation.get(p.id); // each picture is asked for once
      const meta = data.meta ?? {};
      item.meta = Object.fromEntries(Object.entries(meta).filter(([, value]) => ["string", "number"].includes(typeof value) && String(value).length < 8000));
      item.resources = (data.resources ?? []).map(r => ({ name: r.modelName, version: r.versionName, type: r.modelType, weight: r.strength, versionId: r.versionId }));
      item.prompt = (meta.prompt ?? "").trim();
      item.tags = promptTags(item.prompt);
    },
  };
  return item;
}

// A prompt shorter than this tells nothing worth copying.
const MIN_PROMPT = 65;
// The prompts are loaded a few at a time, and an item that is long enough and has all the words stays.
// When Civitai asks to slow down, the rest of the page is shown unchecked rather than lost or turned into an error.
async function keepWith(items, words = []) {
  const kept = new Set();
  let next = 0;
  let busy = false;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      if (busy) { if (!words.length) kept.add(item); continue; }
      try { await item.ensure(); } catch (error) { busy ||= !!error.busy; if (!words.length) kept.add(item); continue; }
      const text = item.prompt.toLowerCase().replace(/_/g, " ");
      if (item.prompt.length >= MIN_PROMPT && words.every(word => text.includes(word))) kept.add(item);
    }
  };
  await Promise.all(Array.from({ length: 3 }, worker));
  return items.filter(item => kept.has(item)); // the order of the feed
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
    // Their prompts are read for that, and a short one drops the picture.
    items = await keepWith(items, rest);
    return { items, next: data.nextCursor ?? null };
  },
};

// ---- Sites that give a title, a description or keywords instead of tags: the text is what is copied (`item.text`).
const plain = html => new DOMParser().parseFromString(html ?? "", "text/html").body.textContent.replace(/\s+/g, " ").trim();
const words = tags => typedTags(tags).join(" ");
const joinText = (...parts) => parts.map(part => (part ?? "").trim()).filter(Boolean).join(", ");

// Openverse: openly licensed pictures from Flickr, museums and the like. No key (a limited number of questions).
const openverse = {
  id: "openverse",
  name: "Openverse",
  anyOrder: true, // it gives its best matches
  scored: false,
  async search({ query: text, cursor = 1, nsfw }) {
    const data = await get(`https://api.openverse.org/v1/images/?${query({ q: words(text), page: cursor, page_size: PER_PAGE, mature: !!nsfw })}`);
    const items = (data.results ?? []).filter(r => r.url && r.thumbnail && (r.title || r.tags?.length)).map(r => {
      const names = (r.tags ?? []).map(tag => tag.name).filter(Boolean);
      return {
        id: `openverse-${r.id}`, page: r.foreign_landing_url || r.detail_url,
        thumb: r.thumbnail, full: r.url, original: r.url, width: r.width, height: r.height, user: r.creator,
        text: joinText(r.title, names.join(", ")), tags: names.map(name => ({ name, type: 0 })),
      };
    });
    return { items, next: cursor < (data.page_count ?? 0) ? cursor + 1 : null };
  },
};

// Wikimedia Commons: the description and the categories of a file. Its search is sometimes "too busy": asked once more.
const COMMONS_NOISE = /licen[cs]e|^cc[- ]|^pd[- ]|files? |uploaded|self-published|media |images? |needing|^extracted|^wikimedia|^commons|template|^photographs? by|^category:/i;
const commons = {
  id: "commons",
  name: "Wikimedia Commons",
  anyOrder: true,
  scored: false,
  async search({ query: text, cursor = 0 }) {
    const ask = () => get(`https://commons.wikimedia.org/w/api.php?${query({
      action: "query", generator: "search", gsrnamespace: 6, gsrsearch: `${words(text)} filetype:bitmap`, gsrlimit: PER_PAGE, gsroffset: cursor,
      prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: 800, format: "json", formatversion: 2, origin: "*",
    })}`);
    let data = await ask();
    if (data.error) data = await ask();
    if (data.error) throw new Error(`Wikimedia Commons: ${data.error.code}`);
    const items = (data.query?.pages ?? []).filter(page => page.imageinfo?.[0]?.thumburl && /^image\/(jpeg|png|webp)$/.test(page.imageinfo[0].mime)).map(page => {
      const info = page.imageinfo[0];
      const meta = info.extmetadata ?? {};
      const categories = (meta.Categories?.value ?? "").split("|").map(name => name.trim()).filter(name => name && !COMMONS_NOISE.test(name));
      const title = plain(meta.ObjectName?.value) || page.title.replace(/^File:/, "").replace(/\.\w+$/, "");
      return {
        id: `commons-${page.pageid}`, page: info.descriptionurl,
        thumb: info.thumburl, full: info.thumburl, original: info.url, width: info.thumbwidth, height: info.thumbheight,
        user: plain(meta.Artist?.value).slice(0, 60) || undefined,
        text: joinText(title, plain(meta.ImageDescription?.value).slice(0, 300), categories.join(", ")),
        tags: [title, ...categories].map(name => ({ name, type: 0 })),
      };
    });
    return { items, next: data.continue?.gsroffset ?? null };
  },
};

// DeviantArt: its public RSS feed (title, keywords, description, the picture). Pages are 60 items by offset.
const DEVIANT_PAGE = 60;
const deviantart = {
  id: "deviantart",
  name: "DeviantArt",
  anyOrder: true,
  scored: false,
  async search({ query: text, cursor = 0, nsfw }) {
    const xml = await viaComfy(`https://backend.deviantart.com/rss.xml?${query({ type: "deviation", q: words(text), offset: cursor })}`, true);
    const feed = new DOMParser().parseFromString(xml, "text/xml");
    const first = (item, name) => item.getElementsByTagName(name)[0];
    const entries = [...feed.getElementsByTagName("item")];
    const items = entries.filter(item => first(item, "media:content")?.getAttribute("medium") === "image" && (nsfw || first(item, "media:rating")?.textContent.trim() !== "adult")).map(item => {
      const content = first(item, "media:content");
      const thumbs = [...item.getElementsByTagName("media:thumbnail")].sort((a, b) => Number(b.getAttribute("width")) - Number(a.getAttribute("width")));
      const keywords = (first(item, "media:keywords")?.textContent ?? "").split(",").map(word => word.trim()).filter(Boolean);
      const link = first(item, "link")?.textContent ?? "";
      const title = first(item, "media:title")?.textContent.trim() || first(item, "title")?.textContent.trim() || "";
      return {
        id: `deviantart-${first(item, "guid")?.textContent ?? link}`, page: link,
        thumb: thumbs[0]?.getAttribute("url") ?? content.getAttribute("url"), full: content.getAttribute("url"), original: content.getAttribute("url"),
        width: Number(content.getAttribute("width")) || undefined, height: Number(content.getAttribute("height")) || undefined,
        user: first(item, "media:credit")?.textContent.trim(),
        text: joinText(title, keywords.join(", "), plain(first(item, "media:description")?.textContent).slice(0, 300)),
        tags: [title, ...keywords].filter(Boolean).map(name => ({ name, type: 0 })),
      };
    }).filter(item => item.text && item.thumb?.startsWith("https://"));
    return { items, next: entries.length ? cursor + DEVIANT_PAGE : null };
  },
};

// Wallhaven: wallpapers. The list has no tags, so a picture asks for its own when copied or opened.
const WALLHAVEN = { now: "1d", week: "1w", month: "1M" };
const wallhaven = {
  id: "wallhaven",
  name: "Wallhaven",
  sorts: ["new", "now", "week", "month", "all"],
  async search({ query: text, cursor = 1, nsfw, sort = "new" }) {
    const wanted = typedTags(text).map(tag => (tag.includes(" ") ? `+"${tag}"` : `+${tag}`)).join(" ");
    const options = { q: wanted, page: cursor, categories: "110", purity: nsfw ? "110" : "100" };
    if (WALLHAVEN[sort]) Object.assign(options, { sorting: "toplist", topRange: WALLHAVEN[sort] });
    else options.sorting = sort === "all" ? "favorites" : "date_added";
    const data = await get(`https://wallhaven.cc/api/v1/search?${query(options)}`);
    const items = (data.data ?? []).filter(w => w.path && w.thumbs?.large).map(w => {
      const item = {
        id: `wallhaven-${w.id}`, page: w.url, thumb: w.thumbs.large, full: w.thumbs.original || w.path, original: w.path,
        width: w.dimension_x, height: w.dimension_y, score: w.favorites ?? 0, tags: [],
        async ensure() {
          if (item.tags.length) return;
          const detail = await get(`https://wallhaven.cc/api/v1/w/${w.id}`);
          item.tags = (detail.data?.tags ?? []).map(tag => ({ name: tag.name, type: 0 }));
        },
      };
      return item;
    });
    return { items, next: data.meta && cursor < data.meta.last_page ? cursor + 1 : null };
  },
};

export const SITES = [civitai, danbooru, aibooru, safebooru, tbib, e621, konachan, yandere, wallhaven, openverse, commons, deviantart];
