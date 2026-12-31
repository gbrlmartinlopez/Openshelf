/* OpenShelf service worker: makes repeat visits open instantly, even on a bad connection.
 *  - app code and starter data (shell.json, boot.json): network first, cached copy after 3 s
 *  - catalog, app details, what's new: cached copy at once, refreshed in the background
 *  - icons, card images, screenshots: cached copy at once, refreshed in the background
 *  - pages: network first, cached copy after 4 s or when offline
 * Only same-origin GET requests are touched. */
const CACHE = "openshelf-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const timeout = (ms) => new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms));

async function networkFirst(req, ms) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; });
  try { return await Promise.race([net, timeout(ms)]); }
  catch { return (await c.match(req)) || net; }
}

async function staleWhileRevalidate(req, ev) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; });
  if (hit) { ev.waitUntil(net.catch(() => {})); return hit; }
  return net;
}

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (p === "/data/shell.json" || p === "/data/boot.json") ev.respondWith(networkFirst(req, 3000));
  else if (p.startsWith("/data/") && p.endsWith(".json")) ev.respondWith(staleWhileRevalidate(req, ev));
  else if (/^\/(icon|thumb|shot)\//.test(p)) ev.respondWith(staleWhileRevalidate(req, ev));
  else if (req.mode === "navigate") ev.respondWith(networkFirst(req, 4000));
});
