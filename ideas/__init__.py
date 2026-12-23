"""Python side of the Ideas tab: passes a search through to an image site.

The browser cannot ask these sites directly (some send no CORS headers, some want a user agent). The page builds the
address; only the hosts below are fetched, and only for the extension's own page on this computer.
"""
from urllib.parse import urlsplit

import aiohttp
from aiohttp import web

NO_CACHE = {"Cache-Control": "no-store"}
CIVITAI = {"civitai.com", "civitai.red"}  # the only hosts that get the user's Civitai key (it opens the 18+ pictures)
HOSTS = {"danbooru.donmai.us", "aibooru.online", "civitai.com", "civitai.red", "safebooru.org", "tbib.org", "e621.net",
         "konachan.net", "konachan.com", "yande.re",
         "wallhaven.cc", "api.openverse.org", "commons.wikimedia.org", "backend.deviantart.com"}
# Danbooru's firewall lets a plain command-line client in and turns away anything that pretends to be a browser
# (found by trying from the user's computer), so it is asked as one. The other sites want a browser-like client.
CURL = {"User-Agent": "curl/8.4.0", "Accept": "*/*"}
# e621 wants a client that names the project.
E621 = {"User-Agent": "reComfyUI/1.0 (image idea search)", "Accept": "*/*"}
PLAIN = {"danbooru.donmai.us": CURL, "aibooru.online": CURL, "e621.net": E621, "wallhaven.cc": E621,
         "api.openverse.org": E621, "commons.wikimedia.org": E621, "backend.deviantart.com": E621}
FEEDS = ("application/xml", "text/xml", "application/rss+xml")  # DeviantArt answers with RSS; the rest is JSON
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
}


# Danbooru's picture server turns away browsers the same way, so its pictures come through here too.
# The others are shown straight from the site; they are here for the Tagger, which needs the file itself: a page may show
# a picture of another site but not read it.
PICTURE = {**HEADERS, "Accept": "image/webp,image/png,image/jpeg,*/*;q=0.5"}
PICTURE_HOSTS = {"cdn.donmai.us": CURL, "cdn.aibooru.download": CURL, "static1.e621.net": E621,
                 **dict.fromkeys(("image.civitai.com", "safebooru.org", "tbib.org", "konachan.net", "konachan.com",
                                  "files.yande.re", "assets.yande.re", "w.wallhaven.cc", "th.wallhaven.cc"), PICTURE),
                 **dict.fromkeys(("api.openverse.org", "upload.wikimedia.org"), E621)}


def picture_headers(host):
    if host and host.startswith("images-wixmp-") and host.endswith(".wixmp.com"):  # DeviantArt's pictures
        return PICTURE
    return PICTURE_HOSTS.get(host)


KINDS = ("image/jpeg", "image/png", "image/webp", "image/gif", "image/avif")


def setup(routes, require_own_page, key, on_this_computer):
    """`key` gives the user's Civitai key (the Models tab keeps it), or an empty string."""
    @routes.get("/recomfy/api/ideas/image")
    async def picture(request):
        # An <img> cannot send our header; the browser itself says the request comes from our own page.
        if not on_this_computer(request) or request.headers.get("Sec-Fetch-Site") != "same-origin":
            raise web.HTTPForbidden()
        url = request.query.get("url", "")
        parts = urlsplit(url)
        headers = picture_headers(parts.hostname)
        if parts.scheme != "https" or not headers:
            raise web.HTTPBadRequest()
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=40)) as response:
                    body = await response.read()
                    kind = response.content_type
        except (aiohttp.ClientError, TimeoutError):
            raise web.HTTPBadGateway()
        if response.status >= 400 or kind not in KINDS or len(body) > 30_000_000:
            raise web.HTTPBadGateway()
        return web.Response(body=body, content_type=kind, headers={"Cache-Control": "private, max-age=86400"})

    @routes.get("/recomfy/api/ideas")
    async def ideas(request):
        require_own_page(request)
        url = request.query.get("url", "")
        parts = urlsplit(url)
        if parts.scheme != "https" or parts.hostname not in HOSTS:
            raise web.HTTPBadRequest()
        headers = dict(PLAIN.get(parts.hostname, HEADERS))
        if parts.hostname in CIVITAI and key():
            headers["Authorization"] = f"Bearer {key()}"
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=25)) as response:
                    body = await response.read()  # the whole answer: `content.read(n)` gives only what has arrived so far
                    if len(body) > 8_000_000:
                        return web.json_response({"error": "The answer is too big"}, status=502)
                    if response.status >= 400:  # the page shows what the site said
                        return web.json_response({"error": f"HTTP {response.status}", "detail": body[:300].decode("utf-8", "replace")}, status=502)
        except (aiohttp.ClientError, TimeoutError) as error:
            return web.json_response({"error": f"{type(error).__name__}: {error}"}, status=502)
        kind = response.content_type if response.content_type in FEEDS else "application/json"
        return web.Response(body=body, content_type=kind, headers=NO_CACHE)
