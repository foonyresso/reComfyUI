"""Python side of the Ideas tab: passes a search through to an image site.

The browser cannot ask these sites directly (some send no CORS headers, some want a user agent). The page builds the
address; only the hosts below are fetched, and only for the extension's own page on this computer.
"""
import asyncio
import urllib.error
import urllib.parse
import urllib.request

from aiohttp import web

NO_CACHE = {"Cache-Control": "no-store"}
HOSTS = {"danbooru.donmai.us", "civitai.com", "safebooru.org", "konachan.net", "konachan.com", "yande.re"}


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "reComfyUI", "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.read(8_000_000)


def setup(routes, require_own_page):
    @routes.get("/recomfy/api/ideas")
    async def ideas(request):
        require_own_page(request)
        url = request.query.get("url", "")
        parts = urllib.parse.urlsplit(url)
        if parts.scheme != "https" or parts.hostname not in HOSTS:
            raise web.HTTPBadRequest()
        try:
            body = await asyncio.get_running_loop().run_in_executor(None, fetch, url)
        except (urllib.error.URLError, OSError) as error:
            return web.json_response({"error": str(error)}, status=502)
        return web.Response(body=body, content_type="application/json", headers=NO_CACHE)
