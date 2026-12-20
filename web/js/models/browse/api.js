// The server side of the Civitai browser: search, and the downloads it runs. Nothing is stored here.
const header = { "X-reComfyUI": "1" };
const post = (url, body) => fetch(url, { method: "POST", headers: header, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({ error: "network" }));

// {items, next} or {error: "key" | "network"}.
export const search = params => fetch(`api/civitai/search?${new URLSearchParams(params)}`, { headers: header })
  .then(r => r.ok ? r.json() : { error: "network" }).catch(() => ({ error: "network" }));
// {found: true, model} (shaped like a search result, the file's own version first), {found: false} or {error}.
export const modelByHash = hash => fetch(`api/civitai/model-by-hash?hash=${encodeURIComponent(hash)}`, { headers: header })
  .then(r => r.ok ? r.json() : { error: "network" }).catch(() => ({ error: "network" }));
export const jobs = () => fetch("api/civitai/download", { headers: header }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
// {ok: true} or {error: "key" | "network" | "exists" | "unsupported"}.
export const startDownload = version => post("api/civitai/download", { version });
export const cancelDownload = version => post("api/civitai/download/cancel", { version });
