// The image sites. Each one turns a search into a page of pictures that have tags:
//   search({ query, page, cursor, nsfw, sort, period }) -> { items, next }
//   item: { id, thumb, full, original, width, height, tags: [{ name, type }], page, raw }
// `next` is the cursor for the following page, or null when there is nothing more.
// Pictures without tags are dropped, as asked: the tab is for taking tags.
import { t } from "../lang/index.js";

const PER_PAGE = 40;
const KEEP_EXTENSIONS = /^(jpe?g|png|webp|gif|avif)$/i;

// Danbooru's firewall turns away our Python (it wants a real browser), but it lets the browser itself in and sends
// CORS headers, so it is asked from the page first.
async function direct(url) {
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(response.status);
  return response.json();
}

async function get(url, ownBrowser = false) {
  let first = "";
  if (ownBrowser) { try { return await direct(url); } catch (error) { first = `${error.message}; `; /* then through ComfyUI */ } }
  const response = await fetch(`api/ideas?url=${encodeURIComponent(url)}`, { headers: { "X-reComfyUI": "1" } });
  const text = await response.text();
  if (!response.ok) {
    let why = response.status;
    try { why = JSON.parse(text).error ?? why; } catch { /* the route is missing: restart ComfyUI */ }
    throw new Error(`${new URL(url).hostname}: ${first && `from the page ${first}`}${why}`);
  }
  if (!text.trim()) return []; // some sites answer an empty search with an empty body
  return JSON.parse(text);
}

const tagList = (string, type = 0) => string.split(/\s+/).filter(Boolean).map(name => ({ name, type }));
// Booru sites use underscores in tags, so a typed "long hair" is searched as long_hair.
const booruTag = query => query.trim().replace(/\s+/g, "_");
const query = params => new URLSearchParams(params).toString();

const danbooru = {
  id: "danbooru",
  name: "Danbooru",
  async search({ query: text, cursor = 1, nsfw }) {
    // A free account may use two tags: the typed one and the rating.
    const tags = booruTag(text) + (nsfw ? "" : " rating:g");
    const posts = await get(`https://danbooru.donmai.us/posts.json?${query({ tags, limit: PER_PAGE, page: cursor })}`, true);
    const items = posts.filter(p => (p.large_file_url || p.file_url) && KEEP_EXTENSIONS.test(p.file_ext ?? "")).map(p => {
      const named = [...tagList(p.tag_string_character, 4), ...tagList(p.tag_string_copyright, 3), ...tagList(p.tag_string_general, 0)];
      const sample = p.variants?.find(v => v.type === "720x720")?.url;
      return {
        id: `danbooru-${p.id}`, page: `https://danbooru.donmai.us/posts/${p.id}`,
        thumb: sample ?? p.preview_file_url ?? p.large_file_url, full: p.large_file_url || p.file_url, original: p.file_url,
        width: p.image_width, height: p.image_height, tags: named, artists: tagList(p.tag_string_artist, 1),
      };
    }).filter(item => item.tags.length);
    return { items, next: posts.length ? cursor + 1 : null };
  },
};

const safebooru = {
  id: "safebooru",
  name: "Safebooru",
  async search({ query: text, cursor = 0 }) {
    const posts = await get(`https://safebooru.org/index.php?${query({ page: "dapi", s: "post", q: "index", json: 1, tags: booruTag(text), limit: PER_PAGE, pid: cursor })}`);
    const items = posts.filter(p => p.image && p.tags?.trim()).map(p => {
      const base = p.image.replace(/\.\w+$/, "");
      const full = `https://safebooru.org/images/${p.directory}/${p.image}`;
      return {
        id: `safebooru-${p.id}`, page: `https://safebooru.org/index.php?page=post&s=view&id=${p.id}`,
        thumb: Number(p.sample) ? `https://safebooru.org/samples/${p.directory}/sample_${base}.jpg` : full, full, original: full,
        width: p.width, height: p.height, tags: tagList(p.tags),
      };
    });
    return { items, next: posts.length ? cursor + 1 : null };
  },
};

// Konachan and yande.re share the Moebooru software, so one function serves both.
function moebooru(id, name, host, safeTag) {
  return {
    id, name,
    async search({ query: text, cursor = 1, nsfw }) {
      const tags = booruTag(text) + (nsfw ? "" : ` ${safeTag}`);
      const posts = await get(`https://${host(nsfw)}/post.json?${query({ tags, limit: PER_PAGE, page: cursor })}`);
      const items = posts.filter(p => p.file_url && p.tags?.trim() && KEEP_EXTENSIONS.test(p.file_ext ?? p.file_url.split(".").pop())).map(p => ({
        id: `${id}-${p.id}`, page: `https://${host(nsfw)}/post/show/${p.id}`,
        thumb: p.sample_url || p.file_url, full: p.sample_url || p.file_url, original: p.file_url,
        width: p.width, height: p.height, tags: tagList(p.tags),
      }));
      return { items, next: posts.length ? cursor + 1 : null };
    },
  };
}
const konachan = moebooru("konachan", "Konachan", nsfw => nsfw ? "konachan.com" : "konachan.net", "rating:safe");
const yandere = moebooru("yandere", "yande.re", () => "yande.re", "rating:s");

// Civitai keeps the whole prompt, which is what is copied. Only pictures that carry one are shown.
const normal = text => text.toLowerCase().replace(/_/g, " ");
const civitai = {
  id: "civitai",
  name: "Civitai",
  sorts: [["Most Reactions", t("За реакціями")], ["Most Comments", t("За коментарями")], ["Newest", t("Найновіші")]],
  periods: [["AllTime", t("За весь час")], ["Year", t("За рік")], ["Month", t("За місяць")], ["Week", t("За тиждень")], ["Day", t("За день")]],
  async search({ query: text, cursor, nsfw, sort = "Most Reactions", period = "AllTime" }) {
    // withMeta is what makes Civitai send the prompts. Its search by word is not for pictures, so the words are
    // looked for in the prompts here, in big pages.
    const params = { limit: 100, sort, period, withMeta: "true", nsfw: nsfw ? "X" : "None" };
    if (cursor) params.cursor = cursor;
    const data = await get(`https://civitai.red/api/v1/images?${query(params)}`);
    const words = normal(text).split(/\s+/).filter(Boolean);
    const items = (data.items ?? []).filter(p => p.url && p.meta?.prompt?.trim()).filter(p => {
      const prompt = normal(p.meta.prompt);
      return words.every(word => prompt.includes(word)); // the search may be loose, the result must not be
    }).map(p => ({
      id: `civitai-${p.id}`, page: `https://civitai.red/images/${p.id}`,
      thumb: p.url.replace(/\/(width|original)=[^/]+/, "/width=450"), full: p.url.replace(/\/(width|original)=[^/]+/, "/width=1600"), original: p.url,
      width: p.width, height: p.height, raw: true,
      tags: p.meta.prompt.split(",").map(name => name.trim()).filter(Boolean).map(name => ({ name, type: 0 })),
      prompt: p.meta.prompt.trim(),
    }));
    return { items, next: data.metadata?.nextCursor ?? null };
  },
};

export const SITES = [civitai, danbooru, safebooru, konachan, yandere];
