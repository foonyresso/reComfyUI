// The way between the page and the owner's computer: adds the key, trusts only the certificate from the archive, and
// answers itself what belongs to this computer (saving, folders, the Ideas tab).
const { X509Certificate } = require("crypto");
const { local } = require("./local.js");

exports.start = ({ session, connection, host, home }) => {
  const key = `Bearer ${connection.key}`;
  const right = new X509Certificate(connection.certificate).fingerprint256;
  const fetchOutside = (url, init) => session.fetch(url, { ...init, bypassCustomProtocolHandlers: true });

  session.setCertificateVerifyProc((request, answer) => {
    if (request.hostname !== host) return answer(-3); // as Chromium says
    let same = false;
    try { same = new X509Certificate(request.certificate.data).fingerprint256 === right; } catch { /* not readable: refused */ }
    answer(same ? 0 : -2);
  });
  // The websocket does not pass the handler below. The key goes to the owner's computer only.
  session.webRequest.onBeforeSendHeaders({ urls: [`wss://${host}/*`] }, ({ requestHeaders }, answer) =>
    answer({ requestHeaders: { ...requestHeaders, Authorization: key } }));

  const ask = (path, { headers, ...init } = {}) =>
    fetchOutside(`https://${host}${path}`, { ...init, headers: { ...headers, Authorization: key }, cache: "no-store" });
  const answers = local({ ask, fetchOutside, home });

  session.protocol.handle("https", async request => {
    const url = new URL(request.url);
    if (url.host !== host) return fetchOutside(request);
    const body = request.method === "GET" ? undefined : await request.arrayBuffer();
    const type = request.headers.get("content-type");
    const pass = () => ask(url.pathname + url.search, { method: request.method, body, headers: type ? { "Content-Type": type } : {} });
    try {
      return await answers({ method: request.method, path: url.pathname, query: url.searchParams, body, type, pass }) ?? await pass();
    } catch { return new Response(null, { status: 502 }); }
  });
  return { ask };
};
