// The Ideas tab asks the image sites from this computer, without anybody's Civitai key. The same sites and the same
// ways of asking as in ideas/__init__.py: change them together.
const CURL = { "User-Agent": "curl/8.4.0", Accept: "*/*" };
const NAMED = { "User-Agent": "reComfyUI/1.0 (image idea search)", Accept: "*/*" };
const BROWSER = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  Accept: "application/json, text/plain, */*" };
const SITES = { "danbooru.donmai.us": CURL, "aibooru.online": CURL, "civitai.com": BROWSER, "civitai.red": BROWSER,
  "safebooru.org": BROWSER, "tbib.org": BROWSER, "e621.net": NAMED, "konachan.net": BROWSER, "konachan.com": BROWSER,
  "yande.re": BROWSER, "wallhaven.cc": NAMED, "api.openverse.org": NAMED, "commons.wikimedia.org": NAMED,
  "backend.deviantart.com": NAMED };
const PICTURES = { "cdn.donmai.us": CURL, "cdn.aibooru.download": CURL, "static1.e621.net": NAMED };

async function get(fetchOutside, sites, address, seconds) {
  const url = URL.canParse(address ?? "") ? new URL(address) : null;
  if (url?.protocol !== "https:" || !Object.hasOwn(sites, url.host)) return null;
  return fetchOutside(url.href, { headers: sites[url.host], credentials: "omit", signal: AbortSignal.timeout(seconds * 1000) });
}

exports.search = async (fetchOutside, address) => {
  try {
    const response = await get(fetchOutside, SITES, address, 25);
    if (!response) return new Response(null, { status: 400 });
    const text = await response.text();
    if (!response.ok) return Response.json({ error: `HTTP ${response.status}`, detail: text.slice(0, 300) }, { status: 502 });
    const type = response.headers.get("content-type") ?? "";
    return new Response(text, { headers: { "Content-Type": /xml/.test(type) ? type : "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (error) { return Response.json({ error: error.message }, { status: 502 }); }
};

exports.picture = async (fetchOutside, address) => {
  const response = await get(fetchOutside, PICTURES, address, 40);
  const type = response?.headers.get("content-type") ?? "";
  if (!response?.ok || !type.startsWith("image/")) return new Response(null, { status: response ? 502 : 400 });
  return new Response(response.body, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
};
