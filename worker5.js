/* Decodes photos and runs recognition away from the page, so the screen never freezes. */
"use strict";
// Nothing leaves the phone. The page's own rule (its content security policy) doesn't reach in here, so the ways out are closed by hand.
const get = self.fetch.bind(self);
self.fetch = (u, o) => (new URL(u && u.url ? u.url : u, self.location.href).origin === self.location.origin ? get(u, o) : Promise.reject(new TypeError("Only this app\u2019s own files can be loaded.")));
for (const k of ["XMLHttpRequest", "WebSocket", "EventSource", "WebTransport"]) try { self[k] = undefined; } catch (_e) { /* not there */ }
// Lockdown Mode takes WebAssembly away. Photos still open, and the rest of the app works.
const CAN = typeof WebAssembly === "object";
const NO_WASM = "Lockdown Mode on this phone blocks recognition. The species pages and the survival guide still work.";
importScripts("./core5.js");
const C = self.TinyCore;
if (CAN) {
  importScripts("./vendor/ort.wasm.min.js");
  ort.env.wasm.wasmPaths = new URL("./vendor/", self.location.href).href;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
}

let cfg = null;
const sessions = new Map();
const MISSING = "The recognition model isn\u2019t on this phone yet. Open the app once while online.";

// The copy kept for offline use, which is already checked. Without one (private browsing, a full phone), from the network, counting as it goes.
async function load(u, want, seen) {
  const url = new URL(`./${u}`, self.location.href).href;
  const kept = "caches" in self && cfg.cacheName ? await caches.match(url, { cacheName: cfg.cacheName }).catch(() => null) : null;
  if (kept) return new Uint8Array(await kept.arrayBuffer());
  const r = await fetch(url).catch(() => null);
  if (!r || !r.ok) throw new Error(MISSING);
  const chunks = [], rd = r.body.getReader();
  let n = 0, o = 0;
  for (;;) { const { value, done } = await rd.read(); if (done) break; chunks.push(value); n += value.length; if (seen) seen(value.length); }
  const all = new Uint8Array(n);
  for (const c of chunks) { all.set(c, o); o += c.length; }
  if (want && self.crypto.subtle) {
    const d = new Uint8Array(await crypto.subtle.digest("SHA-256", all));
    if (!Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("").startsWith(want)) throw new Error("The recognition model didn\u2019t arrive in one piece. Try again in a few minutes.");
  }
  return all;
}

let runtime = null;
const getRuntime = (seen) => runtime || (runtime = load("vendor/ort-wasm-simd-threaded.wasm", "", seen).then((b) => { ort.env.wasm.wasmBinary = b; }).catch((e) => { runtime = null; throw e; }));

async function session(key) {
  if (!CAN) throw new Error(NO_WASM);
  if (sessions.has(key)) return sessions.get(key);
  const spec = cfg.models[key];
  // Two large models at once can exhaust an iPhone's memory
  if (Object.values(cfg.models).reduce((a, m) => a + m.bytes, 0) > 45e6) for (const [k, p] of sessions) { sessions.delete(k); try { await (await p).release(); } catch (_e) {} }
  const made = (async () => {
    let got = 0;
    const need = spec.bytes + 11.2e6, seen = (n) => { got += n; self.postMessage({ progress: Math.min(0.99, got / need) }); };
    await getRuntime(seen);
    const all = new Uint8Array(spec.bytes);
    let o = 0;
    for (let i = 0; i < spec.parts.length; i++) { const p = await load(spec.parts[i], (spec.hashes || [])[i], seen); if (o + p.length > all.length) throw new Error(MISSING); all.set(p, o); o += p.length; }
    if (o !== all.length) throw new Error(MISSING);
    const ready = await ort.InferenceSession.create(all, { executionProviders: ["wasm"], graphOptimizationLevel: "all", enableCpuMemArena: false, enableMemPattern: false });
    ort.env.wasm.wasmBinary = undefined;                     // 11 MB that isn't needed once the runtime has started
    return ready;
  })();
  sessions.set(key, made);
  made.catch(() => sessions.delete(key));
  return made;
}

function surface(w, h) { const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; return [c, x]; }

// Halve first: one big downscale skips pixels and makes the model less sure
function cut(bmp, box, n) {
  let src = bmp, b = box;
  while (b.side > n * 2) {
    const m = Math.max(n, Math.ceil(b.side / 2)), [c, x] = surface(m, m);
    x.drawImage(src, b.x, b.y, b.side, b.side, 0, 0, m, m);
    src = c; b = { x: 0, y: 0, side: m };
  }
  const [c, x] = surface(n, n);
  x.drawImage(src, b.x, b.y, b.side, b.side, 0, 0, n, n);
  return [c, x];
}
const jpeg = (c, q) => c.convertToBlob({ type: "image/jpeg", quality: q });

// src: a bitmap or a canvas
async function views(src, frame) {
  const box = C.frameBox(src.width, src.height, frame);
  const side = Math.round(Math.max(320, Math.min(1080, box.side)));
  const big = cut(src, box, side)[0], sq = cut(src, box, 448)[0], th = cut(sq, { x: 0, y: 0, side: 448 }, 320)[0];
  const [view, square, thumb] = await Promise.all([jpeg(big, 0.86), jpeg(sq, 0.94), jpeg(th, 0.82)]);
  return { view, square, thumb };
}

const jobs = {
  async init(m) { cfg = m; return true; },

  async warm(m) {
    const s = await session(m.key), n = cfg.models[m.key].input_size;
    await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", new Float32Array(3 * n * n), [1, 3, n, n]) });
    return true;
  },

  // No imageOrientation here: a photo is turned upright anyway, and iOS 16.4 to 17.1 reject "from-image" as an unknown word.
  // A new photo: keep a working copy, and frame the centre the way the accuracy test does
  async open(m) {
    const bmp = m.bitmap || await createImageBitmap(m.file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    if (k === 1 && !m.bitmap) try { return Object.assign({ work: m.file, w: bmp.width, h: bmp.height }, await views(bmp, m.frame)); } finally { bmp.close(); }
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k)), [c, x] = surface(w, h);
    x.drawImage(bmp, 0, 0, w, h); bmp.close();
    const [work, rest] = await Promise.all([jpeg(c, 0.92), views(c, m.frame)]);
    c.width = c.height = 1;                                  // give the memory back now, not at the next clean-up
    return Object.assign({ work, w, h }, rest);
  },

  async reframe(m) {
    const bmp = await createImageBitmap(m.work);
    try { return await views(bmp, m.frame); } finally { bmp.close(); }
  },

  async run(m) {
    const t0 = performance.now(), spec = cfg.models[m.key], n = spec.input_size, s = await session(m.key);
    const bmp = await createImageBitmap(m.blob);
    const box = m.centre ? C.frameBox(bmp.width, bmp.height, { zoom: spec.resize_short_side / n, cx: 0.5, cy: 0.5 }) : { x: 0, y: 0, side: Math.min(bmp.width, bmp.height) };
    const px = cut(bmp, box, n)[1].getImageData(0, 0, n, n).data, plane = n * n, data = new Float32Array(3 * plane);
    bmp.close();
    for (let c = 0; c < 3; c++) for (let i = 0, M = cfg.mean[c], S = cfg.std[c]; i < plane; i++) data[c * plane + i] = (px[i * 4 + c] / 255 - M) / S;
    const t1 = performance.now();
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", data, [1, 3, n, n]) });
    return { probs: C.softmax(out[s.outputNames[0]].data, spec.temperature), ms: performance.now() - t1, total: performance.now() - t0 };
  },
};

// One job at a time, in order. Jobs for a plant the person has left can be dropped before they start.
let chain = Promise.resolve();
const dropped = new Set();
self.onmessage = (e) => {
  const m = e.data;
  if (m.type === "drop") { dropped.add(m.id); return; }
  chain = chain.then(async () => {
    if (dropped.delete(m.id)) { self.postMessage({ id: m.id, dropped: true }); return; }
    try { self.postMessage({ id: m.id, ok: await jobs[m.type](m) }); } catch (err) { self.postMessage({ id: m.id, error: String((err && err.message) || err) }); }
  });
};
