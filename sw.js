// NE Nature Pro: offline copy
const BUILD = "46fa1e5a", CACHE_NAME = `tiny-nature-ne-pro-v5-${BUILD}`, PHOTO_CACHE = "tiny-nature-photos-v5", PARTS = `${CACHE_NAME}-parts`;
// On an iPhone cache.keys() without an address reads every stored file into memory. Nothing here may list a whole cache: files are asked for one at a time.
// ["./file", first 12 hex of its SHA-256, bytes], in the order a new phone needs them
const ASSETS = [["./index.html", "1ec29f1b9244", 29022], ["./styles5.css", "f6b8639e59b2", 44816], ["./app5.js", "be92a86d7b95", 170174], ["./core5.js", "87cb5e08c72e", 29913], ["./worker5.js", "278f106ab7b9", 7955], ["./manifest.json", "b824dd4d68f0", 513], ["./vendor/overpass.woff2", "374ee904ab8d", 39916], ["./icons/icon-180.png", "366dde56b5db", 17737], ["./model/catalog.json", "28aa2ebd8d98", 320798], ["./guide/guide.js", "2d361e353351", 240482], ["./guide/guide.json", "af5b1c1cba43", 298891], ["./guide/guide.css", "3803ebe3fc92", 33012], ["./guide/figs.json", "4395e0402f98", 232979], ["./icons/icon-192.png", "8f6d048c913f", 19097], ["./icons/icon-512.png", "294035ac506f", 51146], ["./model/v4_northeast.0.bin", "ba2130b2d94e", 5000000], ["./model/v4_northeast.1.bin", "ef5f81c580ce", 5000000], ["./model/v4_northeast.2.bin", "daecdb3604bb", 5000000], ["./model/v4_northeast.3.bin", "2c6f8a18ba29", 1718629], ["./model/v4_worldwide.0.bin", "7020d964812c", 5000000], ["./model/v4_worldwide.1.bin", "9f0cde53eb0a", 280847], ["./vendor/ort.wasm.min.js", "65e09376df69", 48327], ["./vendor/ort-wasm-simd-threaded.mjs", "30dd851d9c00", 20856], ["./vendor/ort-wasm-simd-threaded.wasm", "71aef04959c5", 11210254], ["./guide/model.bin", "368be48f8f5a", 2149820], ["./data/lookalikes.json", "9514d9ee163c", 60807], ["./data/map.bin", "f8b36273d127", 547235], ["./data/places.json", "2c1612c18dec", 28452], ["./data/profiles-0.json", "73dcebb1bdce", 677432], ["./data/profiles-1.json", "53b07914d9b1", 662677], ["./data/profiles-2.json", "8f6e4c63e834", 699795], ["./data/profiles-3.json", "73ed99c1d8bc", 614149], ["./data/profiles-4.json", "b31eceabac75", 708222], ["./data/profiles-5.json", "c24f05b31f37", 424410], ["./data/range.bin", "ab487785dc31", 1665520], ["./data/refs.json", "f061c0234c39", 203776], ["./data/sources.json", "46cc4b96c97e", 7237], ["./map.js", "1fdf5ce33e59", 44923], ["./model/qa_v4_northeast.jpg", "ce0d5455e69e", 124262], ["./model/qa_v4_worldwide.jpg", "3672f854cb91", 102655], ["./vendor/overpass-italic.woff2", "cb9c30c88e4f", 41696]];
// Written last. While it's missing, this version isn't complete and is never used.
const HASHES = "./__hashes.json";
// Chrome ends an install after five minutes. Stop before that, keep what arrived, and let the page start it again.
const LIMIT = 240e3, PIECE = 524288;
const FIRST = /^\.\/(model\/|vendor\/ort)/;                     // what the first answer waits for
// A first install stores only these, so the app and the emergency pages open without signal within seconds. The page then asks for the rest.
const HELP = /^\.\/((index\.html|manifest\.json|(styles|app|core|worker)5?\.(css|js))$|vendor\/overpass\.woff2$|icons\/|model\/catalog\.json$|guide\/[^/]+\.(js|json|css)$)/;
const HELP_LIST = "./__help.json";                              // written when those are stored
const SOLO = /^\.\/(model\/.*\.(bin|onnx)|vendor\/.*\.wasm)$/;  // big files the page never fetches itself: no second copy in the browser's cache

const hex = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (x) => x.toString(16).padStart(2, "0")).join("").slice(0, 12);
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const fault = (why, text) => Object.assign(new Error(text), { why });
const isFull = (e) => e && e.name === "QuotaExceededError";
const list = (items) => new Response(JSON.stringify(Object.fromEntries(items)), { headers: { "Content-Type": "application/json" } });
// Every app on one github.io address shares the same caches: leave another folder's alone
const ours = async (k) => {
  if (k.endsWith("-parts")) k = k.slice(0, -6);
  if (!(await caches.has(k))) return true;
  const c = await caches.open(k);
  for (const u of ["./index.html", "./"]) if (await c.match(u)) return true;
  const q = (await c.keys())[0]; return !q || q.url.startsWith(self.registration.scope);
};

async function tell(m) { for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: "window" })) c.postMessage({ offline: Object.assign({ build: BUILD }, m) }); }

// One file, checked before it counts. Large files are kept in pieces as they arrive, so a cut connection loses little.
async function download(cache, u, want, size, signal, seen) {
  const bits = size > PIECE ? await caches.open(PARTS) : null, big = Boolean(bits), name = (i) => `./__piece/${want}/${i}`;
  let parts = [], n = 0, kept = 0, type = "";
  const clear = async () => { for (let i = 0; i < kept; i++) await bits.delete(name(i)); parts = []; n = kept = 0; seen(0); };
  if (big) for (let r; (r = await bits.match(name(kept))); kept++) { const b = new Uint8Array(await r.arrayBuffer()); parts.push(b); n += b.length; type = r.headers.get("Content-Type"); }
  seen(n);
  let fresh = [], held = 0;
  const keep = async () => {
    if (!held) return;
    const b = new Uint8Array(held); let o = 0;
    for (const c of fresh) { b.set(c, o); o += c.length; }
    fresh = []; held = 0; parts.push(b);
    if (big) { await bits.put(name(kept), new Response(b, { headers: { "Content-Type": type } })); kept += 1; }
  };
  for (let slips = 0, wrong = 0; ;) {
    if (n < size) try {
      const r = await fetch(new Request(u, { cache: wrong ? "reload" : n || SOLO.test(u) ? "no-store" : "default", headers: n ? { Range: `bytes=${n}-` } : {}, signal }));
      if (!r.ok) throw fault("network", `${u}: ${r.status}`);
      let again = n && !(r.status === 206 && (r.headers.get("Content-Range") || "").startsWith(`bytes ${n}-`)) ? n : 0;   // the server sent it from the start: pass over what's here already
      type = r.headers.get("Content-Type") || "application/octet-stream";
      const rd = r.body.getReader();
      try {
        for (;;) { let { value, done } = await rd.read(); if (done) break; if (again >= value.length) { again -= value.length; continue; } if (again) { value = value.subarray(again); again = 0; } fresh.push(value); held += value.length; n += value.length; seen(Math.min(n, size)); if (big && held >= PIECE) await keep(); }
      } finally { await keep(); }
      slips = 0;
    } catch (e) {
      if (isFull(e) || signal.aborted || ++slips > 2) throw e;
      await pause(800 * slips); continue;
    }
    const all = parts.length === 1 ? parts[0] : new Uint8Array(await new Blob(parts).arrayBuffer());
    if (n === size && await hex(all) === want) {
      await cache.put(u, new Response(all, { headers: { "Content-Type": type, "Content-Length": String(size) } }));
      for (let i = 0; i < kept; i++) await bits.delete(name(i));
      return;
    }
    await clear();
    if (++wrong > 1) throw fault("wrong", `${u} isn\u2019t the file this version expects`);   // a half-finished upload: nothing of it is kept
  }
}

// Brings in every file that's missing. Safe to stop and start at any point. part: only the files in HELP
async function collect(part) {
  const cache = await caches.open(CACHE_NAME), others = [], help = ASSETS.filter((x) => HELP.test(x[0])), todo = part ? help.slice() : help.concat(ASSETS.filter((x) => !HELP.test(x[0]))), got = new Map(), stop = new AbortController();
  for (const k of await caches.keys()) if (k.startsWith("tiny-nature-ne-") && k !== CACHE_NAME && !k.endsWith("-parts")) others.push(await caches.open(k));
  const sum = (list) => list.reduce((a, x) => [a[0] + Math.min(got.get(x[0]) || 0, x[2]), a[1] + x[2]], [0, 0]), first = ASSETS.filter((x) => FIRST.test(x[0]));
  let last = 0;
  const report = (now) => { if (!now && Date.now() - last < 250) return; last = Date.now(); const [done, total] = sum(ASSETS), [ready, need] = sum(first); return tell({ done, total, ready, need }).catch(() => {}); };
  const one = async ([u, want, size]) => {
    const seen = (n) => { got.set(u, n); report(); };
    if (await cache.match(u)) return seen(size);                 // only checked files are ever put here
    for (const c of others) {                                    // the same file in an older version
      const r = await c.match(u), b = r && await r.arrayBuffer();
      if (b && b.byteLength === size && await hex(b) === want) { await cache.put(u, new Response(b, { headers: { "Content-Type": r.headers.get("Content-Type") || "application/octet-stream", "Content-Length": String(size) } })); return seen(size); }
    }
    return download(cache, u, want, size, stop.signal, seen);
  };
  let timedOut = false, error = null;
  const timer = setTimeout(() => { timedOut = true; stop.abort(); }, LIMIT);
  const lane = async () => { while (todo.length && !stop.signal.aborted) try { await one(todo.shift()); } catch (e) { if (!error) error = e; stop.abort(); } };
  await report(true);
  await Promise.all([lane(), lane(), lane(), lane()]);
  clearTimeout(timer);
  if (error || timedOut) {
    const why = timedOut ? "paused" : isFull(error) ? "full" : error.why || "network";
    if (why === "full") {                                          // give the space back, but keep the emergency pages of the version in use
      await caches.delete(PARTS);
      if (self.registration.installing || !(await cache.match(HELP_LIST))) await caches.delete(CACHE_NAME);
      else for (const [u] of ASSETS) if (!HELP.test(u)) await cache.delete(u);
    }
    await report(true); await tell({ stopped: why });
    throw error || new Error("paused");
  }
  await cache.put(HELP_LIST, list(help));
  if (part) { await report(true); await tell({ help: true }); return; }
  await cache.put(HASHES, list(ASSETS));
  await caches.delete(PARTS);
  await report(true); await tell({ complete: true });
}
let busy = null;
const fill = (part) => busy || (busy = collect(part).finally(() => { busy = null; }));

// Over an older version, v4 included, it's all or nothing: that one keeps working until this one is complete
self.addEventListener("install", (e) => e.waitUntil(fill(!self.registration.active)));
self.addEventListener("message", (e) => {
  const m = e.data || {}, word = typeof m === "string" ? m : m.type || m.action || m.cmd || "";
  if (word === "build") { if (e.ports[0]) e.ports[0].postMessage(BUILD); return; }
  // The new version waits until the person restarts the app. Version 4's page may ask in its own words.
  if (/^(activate|skip_?waiting)$/i.test(word)) e.waitUntil((async () => { if (!m.alone || (await self.clients.matchAll({ includeUncontrolled: true, type: "window" })).length < 2) await self.skipWaiting(); })());
  else if (word === "fill" && m.build === BUILD) e.waitUntil(fill().catch(() => {}));   // the rest of a first install, or files the phone lost
});
self.addEventListener("activate", (e) => {
  const tidy = async () => { for (const k of await caches.keys()) if (k.startsWith("tiny-nature-ne-") && k !== CACHE_NAME && k !== PARTS && await ours(k)) await caches.delete(k); };
  // No page opens while this runs, so it gets four seconds. The page clears out whatever is left.
  e.waitUntil((async () => { await Promise.race([tidy().catch(() => {}), pause(4000)]); await self.clients.claim(); })());
});
const MORE = new URL("./guide/more/", self.location.href).href, WANT = new Map(ASSETS.map((x) => [new URL(x[0], self.location.href).href, x]));
// Everything was stored once, and now a file is missing: bring it back
let looked = false;
async function repair() {
  if (looked || busy) return;
  looked = true;
  const cache = await caches.open(CACHE_NAME);
  if (await cache.match(HASHES)) { await cache.delete(HASHES); await fill().catch(() => {}); }
}
// A file of this version that isn't stored yet. The site may already hold the next version, and facts or photos of another species list must never show under a name from this one.
async function checked(req, url, e) {
  const r = await fetch(req), x = WANT.get(url);
  if (req.mode === "navigate" && r.ok) e.waitUntil(repair());
  if (!x || !r.ok || SOLO.test(x[0]) || req.mode === "navigate") return r;        // the worker that reads the big files checks them itself
  const b = await r.arrayBuffer();
  if (b.byteLength !== x[2] || await hex(b) !== x[1]) return new Response("", { status: 409 });
  e.waitUntil(repair());
  return new Response(b, { headers: { "Content-Type": r.headers.get("Content-Type") || "application/octet-stream" } });
}
self.addEventListener("fetch", (e) => {
  const req = e.request, url = req.url.split(/[?#]/)[0];
  // Nothing leaves the phone: the app has no reason to reach another address, so it can't
  if (new URL(req.url).origin !== self.location.origin) { if (/^http/.test(req.url)) e.respondWith(Response.error()); return; }
  if (req.method !== "GET") { e.respondWith(Response.error()); return; }
  e.respondWith((async () => {
    const more = req.url.startsWith(MORE);                        // stored beside the photos, a little after the app itself
    if (more && req.url.includes("?fresh=")) return fetch(req);    // the app is replacing it
    const hit = await caches.match(req.mode === "navigate" && !more ? new URL("./index.html", self.location.href).href : req, { ignoreSearch: true, cacheName: more ? PHOTO_CACHE : CACHE_NAME });
    return hit || checked(req, url, e);
  })());
});
