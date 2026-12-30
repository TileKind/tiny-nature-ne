// NE Nature Pro: offline copy
const CACHE_NAME = "tiny-nature-ne-pro-v3-33-acfb709f";
const ASSETS = ["./", "./index.html", "./styles.css", "./safety.js", "./core.js", "./app.js", "./manifest.json",
  "./icons/icon-180.png", "./icons/icon-192.png", "./icons/icon-512.png",
  "./vendor/ort.wasm.min.js", "./vendor/ort-wasm-simd-threaded.mjs", "./vendor/ort-wasm-simd-threaded.wasm",
  "./vendor/overpass.woff2", "./vendor/overpass-italic.woff2",
  "./model/inat_ne_int8.onnx", "./model/plantnet_1081_int8.onnx", "./model/species_catalog.json",
  "./model/qa_ne.jpg", "./model/qa_global.jpg"];

// "reload" skips the browser's own cache so a new version never picks up old files.
// The new version then waits until the person restarts the app.
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" })))));
});
self.addEventListener("message", (e) => { if (e.data === "activate") self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("tiny-nature-ne-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE_NAME).then(async (c) => {
    const hit = await c.match(req.mode === "navigate" ? "./index.html" : req, { ignoreSearch: true });
    return hit || fetch(req);
  }));
});
