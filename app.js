/* NE Nature Pro v4.0: offline plant and mushroom identification */
(() => {
  "use strict";
  const C = window.TinyCore;
  const $ = (id) => document.getElementById(id);
  const APP_VERSION = "4.0";
  const SAFETY = window.TinySafety || { species: {}, genus: {}, names: {} };
  const cautionFor = (sci) => SAFETY.species[sci] || SAFETY.genus[sci.split(" ")[0]] || "";
  const DB_NAME = "tiny-nature-ne-pro-db", DB_STORE = "sightings";
  const PHOTO_PX = 320, VIEW_PX = 960, PAGE = 40, NOT_NATURE = "Other";
  const REQUIRED = ["./index.html", "./app.js", "./core.js", "./safety.js", "./styles.css", "./vendor/ort.wasm.min.js", "./vendor/ort-wasm-simd-threaded.mjs",
    "./vendor/ort-wasm-simd-threaded.wasm", "./vendor/overpass.woff2", "./model/inat_ne_int8.onnx", "./model/plantnet_1081_int8.onnx", "./model/species_catalog.json"];
  const TITLES = { identify: "Identify", guide: "Field guide", journal: "Journal" };

  let catalog = null, guide = [], bySci = new Map(), byName = new Map(), cfg = null;
  let engine = "hybrid", busy = false, adding = false;
  let photos = [];        // { thumb, blob, ne, global }
  let result = null;      // { verdict, top, topGenus, chosen }
  let runId = 0;          // a newer scan makes older ones stop
  let sheetItem = null, editing = null, gps = null;

  // ---------- Small helpers ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (n) => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const pct = (p) => (p >= 0.995 ? "over 99%" : p < 0.01 ? "under 1%" : `${Math.round(p * 100)}%`);
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const store = { get(k) { try { return localStorage.getItem(k); } catch (_e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_e) {} } };
  const status = (m) => { $("runtime-msg").textContent = m || ""; };
  const safePhoto = (s) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s || "") ? s : "");

  let toastTimer = null;
  function toast(text, action, fn) {
    clearTimeout(toastTimer);
    $("toast-text").textContent = text;
    $("toast-btn").hidden = !action;
    $("toast-btn").textContent = action || "";
    $("toast-btn").onclick = fn || null;
    $("toast").hidden = false;
    if (!action) toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3000);
  }

  function setBusy(on) {
    busy = on;
    document.querySelectorAll("#btn-camera,#btn-gallery,#btn-crop-confirm,#btn-qa,#btn-new-id,#btn-save-sighting,#angles-strip button,#engine-set input").forEach((b) => { b.disabled = on; });
  }

  // "Deadly: text" -> { level, text }
  function caution(item) {
    const s = item && item.caution;
    if (!s) return null;
    const i = s.indexOf(": ");
    return i < 0 ? { level: "Caution", text: s } : { level: s.slice(0, i), text: s.slice(i + 2) };
  }
  function warnHtml(item) {
    const c = caution(item);
    return c ? `<div class="warn ${c.level === "Deadly" ? "deadly" : ""}">${icon("alert")}<p><strong>${esc(c.level)}</strong>${esc(c.text)}</p></div>` : "";
  }

  function view(name) { for (const v of ["start", "crop", "result"]) $(`view-${v}`).hidden = v !== name; window.scrollTo(0, 0); }
  function tab(name) {
    document.querySelectorAll(".nav-btn").forEach((b) => (b.dataset.tab === name ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    for (const t of Object.keys(TITLES)) $(`tab-${t}`).hidden = t !== name;
    $("screen-title").textContent = TITLES[name];
    window.scrollTo(0, 0);
    if (name === "journal") renderJournal();
  }

  // ---------- Appearance ----------
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    const t = store.get("tiny_nature_theme_v2") || "auto";
    const dark = t === "dark" || (t === "auto" && darkQuery.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#14231f" : "#e6ece8";
    const r = document.querySelector(`#theme-set input[value="${t}"]`);
    if (r) r.checked = true;
  }
  darkQuery.addEventListener("change", applyTheme);
  $("theme-set").addEventListener("change", (e) => { store.set("tiny_nature_theme_v2", e.target.value); applyTheme(); });

  // ---------- Catalog ----------
  const row = (r) => ({
    scientific_name: r[0], common_name: cap(r[1] || r[0]), genus: r[2] || r[0].split(" ")[0], family: r[3] || "",
    category: r[4] === "M" ? "Mushroom" : r[4] === "X" ? NOT_NATURE : "Plant", ne_regional: r[5] === 1, cultivated: r[5] === 2, caution: r[6] || cautionFor(r[0]), aliases: r[7] || [],
  });

  async function loadCatalog() {
    const resp = await fetch("./model/species_catalog.json");
    if (!resp.ok) throw new Error("The species list is missing. Reopen the app while online.");
    catalog = await resp.json();
    for (const k of ["ne", "global"]) catalog.models[k].items = catalog.models[k].classes.map(row);
    const num = (v, d) => (typeof v === "number" ? v : d);
    cfg = {
      speciesThreshold: num(catalog.species_conf_threshold, 0.55), genusThreshold: num(catalog.genus_conf_threshold, 0.72),
      nonregionalWeight: num(catalog.nonregional_weight, 0.15), otherThreshold: num(catalog.other_threshold, 0.5),
      skipThreshold: num(catalog.global_skip_threshold, 0.72), mushroomSkipThreshold: num(catalog.mushroom_skip_threshold, 0.45),
      deadlyAlert: num(catalog.deadly_alert_threshold, 0.005), globalPriorOnly: catalog.prior_scope === "global",
    };
    for (const k of ["ne", "global"]) for (const it of catalog.models[k].items) {
      if (it.category === NOT_NATURE || / (x|×|spp\.)$/.test(it.scientific_name)) continue;
      const key = it.scientific_name.toLowerCase(), ex = bySci.get(key);
      if (!ex) bySci.set(key, Object.assign({}, it));
      else { ex.ne_regional = ex.ne_regional || it.ne_regional; ex.caution = ex.caution || it.caution; }
    }
    guide = Array.from(bySci.values()).sort((a, b) => a.common_name.localeCompare(b.common_name));
    for (const g of guide) {
      g.search = [g.common_name, g.scientific_name, g.family, ...g.aliases].join("|").toLowerCase().replace(/[’‘]/g, "'");
      if (!byName.has(g.common_name.toLowerCase())) byName.set(g.common_name.toLowerCase(), g);
    }
    const a = catalog.accuracy;
    $("accuracy-text").textContent = a
      ? `Tested on ${a.tested_photos.toLocaleString()} photos it had never seen: the first answer was right ${Math.round(a.top1)}% of the time, and the right answer was in the top five ${Math.round(a.top5)}% of the time.${a.answered_pct ? ` It was sure enough to name a species in ${Math.round(a.answered_pct)}% of photos, and right in ${Math.round(a.answered_correct)}% of those.` : ""}`
      : "This version hasn’t been measured yet. Treat every answer as a suggestion.";
    const miss = catalog.unrecognized_toxic || [];
    $("missing-text").textContent = miss.length ? `${miss.join(", ")}. This list is not complete. If you photograph one of these, the app will suggest something else.` : "No list is available for this version.";
    document.querySelector('[data-filter="home"]').hidden = !guide.some((g) => g.cultivated);
    renderGuide();
  }

  // ---------- Models: one in memory at a time ----------
  let session = null, sessionKey = null;
  async function load(key) {
    if (session && sessionKey === key) return session;
    if (session) { try { await session.release(); } catch (_e) {} session = null; sessionKey = null; }
    if (typeof ort === "undefined") throw new Error("Recognition files are missing. Reopen the app while online.");
    ort.env.wasm.wasmPaths = new URL("./vendor/", location.href).href;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    session = await ort.InferenceSession.create(catalog.models[key].path, { executionProviders: ["wasm"], graphOptimizationLevel: "all", enableCpuMemArena: false, enableMemPattern: false });
    sessionKey = key;
    return session;
  }

  async function decode(blob) {
    if (typeof createImageBitmap === "function") {
      try { const b = await createImageBitmap(blob, { imageOrientation: "from-image" }); return { src: b, w: b.width, h: b.height, free: () => { try { b.close(); } catch (_e) {} } }; } catch (_e) {}
    }
    const url = URL.createObjectURL(blob);
    const img = new Image();
    try {
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("unreadable")); img.src = url; });
    } catch (e) { URL.revokeObjectURL(url); throw e; }
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, free: () => URL.revokeObjectURL(url) };
  }

  const pre = $("preprocess-canvas"), pctx = pre.getContext("2d", { willReadFrequently: true });
  function tensorData(d, spec, square) {
    const n = spec.input_size, M = catalog.mean, S = catalog.std;
    pre.width = n; pre.height = n;
    pctx.imageSmoothingEnabled = true; pctx.imageSmoothingQuality = "high";
    if (square) pctx.drawImage(d.src, 0, 0, d.w, d.h, 0, 0, n, n);
    else { const c = (n * Math.min(d.w, d.h)) / spec.resize_short_side; pctx.drawImage(d.src, (d.w - c) / 2, (d.h - c) / 2, c, c, 0, 0, n, n); }
    const px = pctx.getImageData(0, 0, n, n).data, plane = n * n, out = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) out[c * plane + i] = (px[i * 4 + c] / 255 - M[c]) / S[c];
    return out;
  }

  async function run(key, blob, square) {
    const spec = catalog.models[key], s = await load(key), d = await decode(blob);
    let data;
    try { data = tensorData(d, spec, square); } finally { d.free(); }
    const input = new ort.Tensor("float32", data, [1, 3, spec.input_size, spec.input_size]);
    const t0 = performance.now();
    const out = await s.run({ [s.inputNames[0]]: input });
    return { probs: C.softmax(out[s.outputNames[0]].data, spec.temperature), ms: performance.now() - t0 };
  }

  // ---------- Crop ----------
  const canvas = $("crop-canvas"), cctx = canvas.getContext("2d"), stage = $("cropper-stage");
  let img = null, zoom = 1, panX = 0, panY = 0, pinch = null, last = null;
  const pointers = new Map();
  function place(size) {
    const base = Math.max(size / img.w, size / img.h) * zoom, w = img.w * base, h = img.h * base, k = size / canvas.width;
    return [(size - w) / 2 + panX * k, (size - h) / 2 + panY * k, w, h];
  }
  function draw() {
    if (!img) return;
    const n = canvas.width, base = Math.max(n / img.w, n / img.h) * zoom;
    const mx = Math.max(0, (img.w * base - n) / 2), my = Math.max(0, (img.h * base - n) / 2);
    panX = Math.max(-mx, Math.min(mx, panX)); panY = Math.max(-my, Math.min(my, panY));
    cctx.imageSmoothingQuality = "high";
    cctx.drawImage(img.src, ...place(n));
  }
  function setZoom(z) { const old = zoom; zoom = Math.max(1, Math.min(6, z)); panX *= zoom / old; panY *= zoom / old; $("zoom-slider").value = zoom.toFixed(2); draw(); }
  function closeCrop() { if (img) img.free(); img = null; pointers.clear(); last = null; pinch = null; }

  async function openCrop(file) {
    closeCrop();
    status("Opening photo…");
    try { img = await decode(file); } catch (_e) { status("That photo couldn’t be opened. Choose a JPEG or PNG, or take a new one."); return; }
    status("");
    zoom = 1; panX = 0; panY = 0; $("zoom-slider").value = "1";
    view("crop"); draw();
  }

  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = Array.from(pointers.values());
    last = p.length === 1 ? p[0] : null;
    pinch = p.length === 2 ? { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), z: zoom } : null;
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);
    if (pointers.size === 1 && last) {
      const k = canvas.width / Math.max(1, stage.clientWidth);
      panX += (now.x - last.x) * k; panY += (now.y - last.y) * k; last = now; draw();
    } else if (pinch && pinch.d > 0) {
      const p = Array.from(pointers.values());
      setZoom((pinch.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / pinch.d);
    }
  });
  const up = (e) => { pointers.delete(e.pointerId); pinch = null; last = pointers.size === 1 ? Array.from(pointers.values())[0] : null; };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  $("zoom-slider").addEventListener("input", (e) => setZoom(parseFloat(e.target.value)));
  $("btn-crop-cancel").addEventListener("click", () => { closeCrop(); if (photos.length) backToResult(); else view("start"); });

  $("btn-crop-confirm").addEventListener("click", async () => {
    if (busy || !img) return;
    const c = document.createElement("canvas");
    c.width = c.height = PHOTO_PX;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img.src, ...place(PHOTO_PX));
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92));
    // A sharper copy, only for showing on screen
    const big = document.createElement("canvas"), side = Math.round(Math.max(PHOTO_PX, Math.min(VIEW_PX, Math.min(img.w, img.h) / zoom)));
    big.width = big.height = side;
    const bx = big.getContext("2d"); bx.imageSmoothingQuality = "high"; bx.drawImage(img.src, ...place(side));
    const view960 = big.toDataURL("image/jpeg", 0.85);
    closeCrop();
    if (!blob) { view("start"); status("The photo couldn’t be prepared. Try again."); return; }
    if (!adding) photos = [];
    adding = false;
    photos.push({ thumb: c.toDataURL("image/jpeg", 0.8), view: view960, blob, ne: null, global: null });
    identify();
  });

  // ---------- Identify ----------
  async function identify() {
    if (!photos.length) return;
    const mine = ++runId, set = photos;
    setBusy(true); view("result"); renderPhotos();
    $("result-main").innerHTML = ""; $("result-others").innerHTML = ""; $("result-actions").hidden = true;
    status("Identifying…");
    try {
      const fill = async (key) => { for (const p of set) if (!p[key]) p[key] = (await run(key, p.blob, true)).probs; return C.average(set.map((p) => p[key])); };
      const M = catalog.models;
      const ne = engine === "global" ? null : await fill("ne");
      const gl = engine === "global" || (engine === "hybrid" && C.needsGlobal(ne, M.ne.items, cfg)) ? await fill("global") : null;
      if (mine !== runId) return;
      result = C.fuse(ne, gl, M.ne.items, M.global.items, Object.assign({ hybrid: engine === "hybrid" }, cfg));
      result.verdict = C.verdict(result, cfg); result.chosen = null;
      status(""); renderResult();
    } catch (err) {
      console.error(err);
      if (mine === runId) status(`Couldn’t identify this photo. ${err.message || ""}`);
    } finally { if (mine === runId) { setBusy(false); $("result-actions").hidden = !result; } }
  }

  function renderPhotos() {
    $("result-photo").src = photos[photos.length - 1].view;
    const strip = $("angles-strip");
    strip.innerHTML = "";
    if (photos.length > 1) photos.forEach((p, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "thumb"; b.setAttribute("aria-label", `Remove photo ${i + 1}`);
      b.innerHTML = `<img src="${p.thumb}" alt="">${icon("close")}`;
      b.onclick = () => { photos = photos.filter((q) => q !== p); identify(); };
      strip.appendChild(b);
    });
    const add = document.createElement("button");
    add.type = "button"; add.className = "add"; add.innerHTML = `${icon("plus")}Add another view`;
    add.onclick = () => { adding = true; startView(); };
    strip.appendChild(add);
  }

  const blazes = (n) => `<div class="blazes ${n < 2 ? "low" : ""}" role="img" aria-label="Confidence ${n} of 3">${[3, 2, 1].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</div>`;

  function renderResult() {
    const best = result.chosen || result.top[0], v = result.chosen ? "chosen" : result.verdict;
    let say = "", name = "", sub = "", n = 0, extra = "";
    if (v === "other") {
      name = "No plant or mushroom found"; extra = "Zoom in so one leaf, flower or cap fills the frame, then try again.";
    } else if (v === "genus") {
      n = 2; say = `Probably this genus, ${pct(result.topGenus.prob)}`; name = result.topGenus.genus; sub = result.topGenus.family;
      extra = "Several species in this group look alike. Add a view of the bark, stem or underside to narrow it down.";
    } else if (v === "unsure") {
      n = 1; say = "Not sure"; name = "No confident match";
      extra = "Move closer to a single leaf, flower or cap, or add another view. The best guesses are below.";
    } else {
      n = v === "likely" ? 2 : 3; name = best.common_name; sub = best.scientific_name;
      say = v === "chosen" ? "Your choice" : `${v === "strong" ? "Strong match" : "Likely match"}, ${pct(best.probability)}`;
    }
    const named = ["strong", "likely", "chosen"].includes(v);
    // With no confident match, still surface the worst warning among the guesses.
    const order = ["Deadly", "Toxic", "Irritant", "Lookalike"];
    const risky = named ? null : result.top.filter((t) => t.caution && t.probability >= 0.03).sort((a, b) => order.indexOf(caution(a).level) - order.indexOf(caution(b).level))[0];
    const alike = named ? C.deadlyLookalike(result, best, cfg) : null;
    $("result-main").innerHTML = `<div class="answer">${v === "other" ? "" : blazes(n)}<div>${say ? `<p class="say">${esc(say)}</p>` : ""}<h2>${esc(name)}</h2>${sub ? `<p class="sci">${esc(sub)}</p>` : ""}</div></div>` +
      (extra ? `<p class="note">${esc(extra)}</p>` : "") +
      (alike ? `<div class="warn deadly">${icon("alert")}<p><strong>Possible deadly lookalike</strong>This photo also looks a little like ${esc(alike.common_name)}. ${esc(caution(alike).text)} Don’t eat it, and have an expert check it.</p></div>` : "") +
      (named ? warnHtml(best) : risky && v !== "other" ? `<div class="warn">${icon("alert")}<p><strong>Could be harmful</strong>One guess is ${esc(risky.common_name)}. ${esc(caution(risky).text)}</p></div>` : "") +
      (named ? `<button class="link" type="button" id="btn-about">About this species</button>` : "");
    if (named) $("btn-about").onclick = () => openSpecies(best, false);
    $("btn-save-sighting").hidden = v === "other";
    const rest = v === "other" ? [] : result.top.filter((t) => t !== best || !named).filter((t) => t.probability >= 0.01).slice(0, 4);
    const box = $("result-others");
    box.innerHTML = rest.length ? `<h3>${named ? "It could also be" : "Best guesses"}</h3><div class="rows"></div>` : "";
    rest.forEach((t) => box.lastChild.appendChild(speciesRow(t, `<span class="pct">${pct(t.probability)}</span>`, () => openSpecies(t, true))));
  }

  function speciesRow(it, tail, fn) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "row";
    b.innerHTML = `<span><b>${esc(it.common_name)}</b><em>${esc(it.common_name === it.scientific_name ? it.family : it.scientific_name)}</em></span>${it.caution ? icon("alert").replace('aria-hidden="true"', `role="img" aria-label="${esc(caution(it).level)} warning"`) : ""}${tail || ""}`;
    b.onclick = fn;
    return b;
  }

  function startView() {
    view("start");
    $("start-title").textContent = adding ? "Add another view" : "What did you find?";
    $("start-text").textContent = adding ? "Try the bark, the stem, or the underside of the leaf or cap." : "Fill the frame with one leaf, flower or cap.";
    $("btn-cancel-extra").hidden = !adding;
    $("recent").classList.toggle("off", adding);
    status("");
    if (!adding) renderRecent(); else $("recent").hidden = true;
  }
  function backToResult() { adding = false; view("result"); }
  $("btn-cancel-extra").addEventListener("click", backToResult);
  $("btn-new-id").addEventListener("click", () => { runId += 1; photos = []; result = null; adding = false; startView(); });
  for (const s of ["camera", "gallery"]) {
    $(`btn-${s}`).addEventListener("click", () => { $(`${s}-input`).value = ""; $(`${s}-input`).click(); });
    $(`${s}-input`).addEventListener("change", (e) => { if (e.target.files[0]) openCrop(e.target.files[0]); });
  }

  // ---------- Species sheet ----------
  function openSpecies(item, canChoose) {
    const s = bySci.get(item.scientific_name.toLowerCase()) || item;
    sheetItem = item;
    $("species-title").textContent = s.common_name; $("species-sci").textContent = s.scientific_name;
    const other = s.aliases.filter((a) => a.toLowerCase() !== s.common_name.toLowerCase());
    $("species-body").innerHTML = warnHtml(s) + `<dl><dt>Type</dt><dd>${esc(s.category)}</dd>${s.family ? `<dt>Family</dt><dd>${esc(s.family)}</dd>` : ""}` +
      `${other.length ? `<dt>Also called</dt><dd>${esc(other.join(", "))}</dd>` : ""}<dt>Range</dt><dd>${s.ne_regional ? "Recorded in the Northeast" : s.cultivated ? "Grown indoors or in gardens" : "Not known from the Northeast in this app’s data"}</dd></dl>`;
    const kin = guide.filter((g) => g.genus === s.genus).length;
    $("btn-species-genus").hidden = kin < 2;
    $("btn-species-genus").textContent = `Compare ${kin} ${s.genus} species`;
    $("btn-use-species").hidden = !canChoose;
    $("sheet-species").showModal();
  }
  $("btn-use-species").addEventListener("click", () => { result.chosen = sheetItem; $("sheet-species").close(); renderResult(); window.scrollTo(0, 0); });
  $("btn-species-genus").addEventListener("click", () => { $("sheet-species").close(); $("guide-search").value = sheetItem.genus; setFilter("all"); tab("guide"); });
  document.querySelectorAll("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); }));

  // ---------- Field guide ----------
  let filter = "ne", shown = [], count = 0, timer = null;
  function setFilter(f) { filter = f; document.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.filter === f))); renderGuide(); }
  function renderGuide() {
    const q = $("guide-search").value.trim().toLowerCase().replace(/[’‘]/g, "'");
    const ok = { ne: (i) => i.ne_regional, plant: (i) => i.category === "Plant", mushroom: (i) => i.category === "Mushroom", toxic: (i) => i.caution, home: (i) => i.cultivated, all: () => true }[filter];
    shown = guide.filter((i) => ok(i) && (!q || i.search.includes(q)));
    if (q) shown.sort((a, b) => b.common_name.toLowerCase().startsWith(q) - a.common_name.toLowerCase().startsWith(q));
    count = 0; $("guide-list").innerHTML = "";
    $("guide-count").textContent = shown.length ? `${shown.length.toLocaleString()} species` : filter === "all" ? "Nothing matches that name." : "Nothing matches here. Try Everything.";
    moreGuide();
  }
  function moreGuide() {
    const f = document.createDocumentFragment();
    shown.slice(count, count + PAGE).forEach((i) => f.appendChild(speciesRow(i, "", () => openSpecies(i, false))));
    count += PAGE; $("guide-list").appendChild(f);
    $("btn-guide-more").hidden = count >= shown.length;
  }
  $("btn-guide-more").addEventListener("click", moreGuide);
  $("guide-search").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(renderGuide, 120); });
  $("guide-filters").addEventListener("click", (e) => { if (e.target.dataset.filter) setFilter(e.target.dataset.filter); });

  // ---------- Journal storage ----------
  let dbp = null;
  function db() {
    if (!dbp) {
      dbp = new Promise((ok, no) => {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(DB_STORE)) r.result.createObjectStore(DB_STORE, { keyPath: "id", autoIncrement: true }); };
        r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
      });
      dbp.catch(() => { dbp = null; });
    }
    return dbp;
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((ok, no) => { const t = d.transaction(DB_STORE, mode), r = fn(t.objectStore(DB_STORE)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error("storage is full")); });
  }
  const allFinds = async () => (await tx("readonly", (s) => s.getAll())).sort((a, b) => b.timestamp - a.timestamp);
  const findName = (s) => (s.uncertain && !s.confirmed ? `Maybe ${s.common_name}` : cap(s.common_name));

  function findRow(s) {
    const b = document.createElement("button"), ph = safePhoto(s.thumbUrl);
    b.type = "button"; b.className = "row";
    const bits = [new Date(s.timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })];
    if (s.confirmed) bits.push("checked");
    if (s.gps) bits.push("location saved");
    b.innerHTML = `${ph ? `<img src="${ph}" alt="">` : ""}<span><b>${esc(findName(s))}</b><small>${esc(bits.join(", "))}</small>${s.note ? `<br><small>${esc(s.note.length > 70 ? `${s.note.slice(0, 70)}…` : s.note)}</small>` : ""}</span>`;
    b.onclick = () => openSave(s);
    return b;
  }
  async function renderJournal() {
    const box = $("sightings-list");
    try {
      const items = await allFinds();
      $("journal-count").textContent = items.length ? `${items.length} ${items.length === 1 ? "find" : "finds"}` : "";
      $("btn-export-log").hidden = !items.length;
      box.innerHTML = "";
      if (!items.length) {
        box.innerHTML = `<div class="empty"><h2>Your journal is empty</h2><p>Identify something, then save it here with a note and location.</p><button class="btn primary" type="button">Take a photo</button></div>`;
        box.querySelector("button").onclick = () => tab("identify");
      }
      items.forEach((s) => box.appendChild(findRow(s)));
    } catch (e) { box.innerHTML = `<p class="error">The journal couldn’t be opened. ${esc(e && e.message)}</p>`; }
  }
  async function renderRecent() {
    try {
      const items = (await allFinds()).filter((s) => safePhoto(s.thumbUrl)).slice(0, 8), strip = $("recent-strip");
      if (adding) return;
      $("recent").hidden = !items.length; strip.innerHTML = "";
      items.forEach((s) => { const b = document.createElement("button"); b.type = "button"; b.innerHTML = `<img src="${safePhoto(s.thumbUrl)}" alt="">${esc(findName(s))}`; b.onclick = () => openSave(s); strip.appendChild(b); });
    } catch (_e) { $("recent").hidden = true; }
  }

  // ---------- Save / edit ----------
  function openSave(existing) {
    editing = existing || null;
    const named = result && (result.chosen || ["strong", "likely"].includes(result.verdict)), best = result && (result.chosen || result.top[0]);
    $("save-title").textContent = editing ? "Edit find" : "Save to journal";
    $("btn-confirm-save").textContent = editing ? "Save changes" : "Save to journal";
    $("save-name").value = editing ? cap(editing.common_name) : named ? best.common_name : result.verdict === "genus" ? `${result.topGenus.genus} (genus)` : best.common_name;
    $("save-confirmed").checked = Boolean(editing && editing.confirmed);
    $("save-note").value = editing ? editing.note || "" : "";
    gps = editing ? editing.gps || null : null;
    $("gps-status").textContent = gps ? `${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}` : "";
    $("btn-delete").hidden = !editing; $("save-error").textContent = "";
    $("sheet-save").showModal();
  }
  $("btn-save-sighting").addEventListener("click", () => { if (result) openSave(null); });
  $("save-name").addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    $("species-names").innerHTML = q.length < 2 ? "" : guide.filter((g) => g.search.includes(q)).slice(0, 12).map((g) => `<option value="${esc(g.common_name)}">${esc(g.scientific_name)}</option>`).join("");
  });
  $("btn-gps-tag").addEventListener("click", () => {
    if (!navigator.geolocation) { $("gps-status").textContent = "Location isn’t available here."; return; }
    $("gps-status").textContent = "Finding you…";
    navigator.geolocation.getCurrentPosition(
      (p) => { gps = { lat: p.coords.latitude, lng: p.coords.longitude }; $("gps-status").textContent = `${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}`; },
      (e) => { $("gps-status").textContent = e.code === 1 ? "Location is blocked in your phone’s settings." : "No location yet. Try again in the open."; },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
  });
  $("save-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("save-name").value.trim();
    if (!name) { $("save-error").textContent = "Enter a name first."; return; }
    const base = editing || (() => {
      const b = result.chosen || result.top[0];
      return { common_name: b.common_name, scientific_name: b.scientific_name, genus: b.genus, category: b.category, probability: b.probability || 0, uncertain: !result.chosen && !["strong", "likely"].includes(result.verdict),
        guesses: result.top.slice(0, 3).map((t) => ({ common: t.common_name, sci: t.scientific_name, prob: Number(t.probability.toFixed(3)) })), caution: b.caution || "", thumbUrl: photos.length ? photos[photos.length - 1].thumb : "", timestamp: Date.now() };
    })();
    const rec = Object.assign({}, base, { note: $("save-note").value.trim(), gps, confirmed: $("save-confirmed").checked });
    if (name.toLowerCase() !== String(base.common_name).toLowerCase()) {
      const hit = byName.get(name.toLowerCase());
      Object.assign(rec, hit ? { common_name: hit.common_name, scientific_name: hit.scientific_name, genus: hit.genus, category: hit.category, caution: hit.caution } : { common_name: name, scientific_name: "", caution: "" }, { uncertain: false, probability: null });
    }
    try { await tx("readwrite", (s) => s.put(rec)); } catch (err) { $("save-error").textContent = `Not saved: ${(err && err.message) || "storage is unavailable"}.`; return; }
    $("sheet-save").close();
    toast(editing ? "Changes saved" : "Saved to journal");
    refreshFinds();
  });
  $("btn-delete").addEventListener("click", async () => {
    const old = editing;
    try { await tx("readwrite", (s) => s.delete(old.id)); } catch (_e) { $("save-error").textContent = "Couldn’t delete this find."; return; }
    $("sheet-save").close(); refreshFinds();
    toast("Deleted from journal", "Undo", async () => { await tx("readwrite", (s) => s.put(old)); $("toast").hidden = true; refreshFinds(); });
    toastTimer = setTimeout(() => { $("toast").hidden = true; }, 8000);
  });
  function refreshFinds() { if (!$("tab-journal").hidden) renderJournal(); if (!$("view-start").hidden) renderRecent(); }

  // ---------- Export, backup, restore ----------
  function download(name, type, text) {
    const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const today = () => new Date().toISOString().slice(0, 10);
  $("btn-export-log").addEventListener("click", async () => {
    // A leading = + - @ would run as a formula in a spreadsheet
    const cell = (v) => { let s = String(v == null ? "" : v); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
    const lines = [["Date", "Name", "Scientific name", "Checked", "App confidence", "Note", "Latitude", "Longitude"]];
    for (const s of await allFinds()) lines.push([new Date(s.timestamp).toISOString(), s.common_name, s.scientific_name, s.confirmed ? "yes" : "no", s.probability ? Number(s.probability.toFixed(3)) : "", s.note, s.gps ? s.gps.lat : "", s.gps ? s.gps.lng : ""]);
    download(`nature-journal-${today()}.csv`, "text/csv", `\ufeff${lines.map((l) => l.map(cell).join(",")).join("\r\n")}`);
  });
  $("btn-backup").addEventListener("click", async () => download(`nature-journal-backup-${today()}.json`, "application/json", JSON.stringify({ app: "tiny-nature", finds: await allFinds() })));
  $("btn-restore").addEventListener("click", () => { $("restore-input").value = ""; $("restore-input").click(); });
  $("restore-input").addEventListener("change", async (e) => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      if (!j || j.app !== "tiny-nature" || !Array.isArray(j.finds)) throw new Error("bad");
      const have = new Set((await allFinds()).map((s) => s.timestamp));
      const okNum = (n) => typeof n === "number" && isFinite(n), str = (v) => (typeof v === "string" ? v.slice(0, 2000) : "");
      const add = j.finds.filter((s) => s && okNum(s.timestamp) && !have.has(s.timestamp)).map((s) => ({
        common_name: str(s.common_name) || "Unnamed", scientific_name: str(s.scientific_name), genus: str(s.genus), category: str(s.category), caution: str(s.caution), note: str(s.note), timestamp: s.timestamp,
        probability: okNum(s.probability) ? s.probability : null, uncertain: Boolean(s.uncertain), confirmed: Boolean(s.confirmed), thumbUrl: safePhoto(s.thumbUrl), gps: s.gps && okNum(s.gps.lat) && okNum(s.gps.lng) ? { lat: s.gps.lat, lng: s.gps.lng } : null }));
      await tx("readwrite", (s) => { add.forEach((r) => s.add(r)); });
      $("backup-msg").textContent = add.length ? `Restored ${add.length} ${add.length === 1 ? "find" : "finds"}.` : "Everything in that copy is already here.";
      refreshFinds();
    } catch (_e) { $("backup-msg").textContent = "That file isn’t a journal backup from this app."; }
  });

  // ---------- Settings ----------
  $("btn-settings").addEventListener("click", () => { $("sheet-settings").showModal(); $("sheet-settings").scrollTop = 0; checkOffline(); });
  $("btn-missing").addEventListener("click", () => { $("sheet-settings").showModal(); $("missing-title").scrollIntoView(); });
  $("engine-set").addEventListener("change", (e) => { engine = e.target.value; store.set("tiny_nature_engine", engine); if (photos.length && !busy) identify(); });

  $("btn-qa").addEventListener("click", async () => {
    if (busy || !catalog) return;
    setBusy(true);
    const box = $("qa-box");
    box.hidden = false; box.className = "qa"; box.textContent = "Testing…";
    try {
      const lines = []; let good = true;
      for (const k of ["ne", "global"]) {
        const spec = catalog.models[k], ref = spec.qa, resp = await fetch(ref.image_path);
        if (!resp.ok) throw new Error("a test photo is missing");
        const { probs, ms } = await run(k, await resp.blob(), false), p = probs[ref.expected_index];
        const ok = probs.filter((x) => x > p).length < 3 && Math.abs(p - ref.expected_prob) <= 0.12;
        good = good && ok;
        lines.push(`${k === "ne" ? "Northeast" : "Worldwide"} model: ${ok ? "working" : "not matching"}. ${cap(ref.expected_common)} scored ${pct(p)}, expected ${pct(ref.expected_prob)}, in ${ms.toFixed(0)} ms.`);
      }
      box.className = good ? "qa" : "qa fail";
      box.innerHTML = lines.map((l) => `<p>${esc(l)}</p>`).join("");
    } catch (e) { box.className = "qa fail"; box.textContent = `The test couldn’t run: ${e.message || e}.`; } finally { setBusy(false); }
  });

  // ---------- Offline copy and updates ----------
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  async function checkOffline() {
    const pill = $("offline-pill");
    let have = 0;
    if ("caches" in window && "serviceWorker" in navigator) for (const u of REQUIRED) if (await caches.match(new URL(u, location.href).href, { ignoreSearch: true })) have += 1;
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration("./") : null;
    if (reg) offerUpdate(reg);
    const ready = Boolean(reg && reg.active && have === REQUIRED.length);
    pill.textContent = ready ? "Works offline" : navigator.onLine ? "Saving for offline…" : "Not saved for offline";
    pill.className = ready ? "offline" : "offline warn";
    $("cache-health-msg").textContent = `${ready ? "Everything needed is on this phone." : `${have} of ${REQUIRED.length} files saved. Keep the app open while online.`} Version ${APP_VERSION}${catalog ? ` (species list ${catalog.build_id})` : ""}.`;
    $("install-hint").hidden = standalone || !/iPhone|iPad|iPod/.test(navigator.userAgent);
    return ready;
  }
  let restart = false;
  function offerUpdate(reg) {
    if (reg.waiting && navigator.serviceWorker.controller && $("toast-btn").hidden !== false) toast("An update is ready.", "Restart app", () => { restart = true; const w = reg.waiting; if (w) w.postMessage("activate"); else location.reload(); });
  }
  async function initOffline() {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if ("serviceWorker" in navigator) {
      const had = Boolean(navigator.serviceWorker.controller);
      let reloading = false;
      // The page, species list and models must come from the same version
      navigator.serviceWorker.addEventListener("controllerchange", () => { if ((had || restart) && !reloading) { reloading = true; location.reload(); } else checkOffline(); });
      try {
        const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
        offerUpdate(reg);
        const watch = (w) => w && w.addEventListener("statechange", () => { offerUpdate(reg); checkOffline(); });
        watch(reg.installing);
        reg.addEventListener("updatefound", () => watch(reg.installing));
        const look = () => { if (navigator.onLine) reg.update().catch(() => {}); };
        look();
        document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
      } catch (e) { console.warn("Offline copy unavailable:", e); }
    }
    checkOffline(); setTimeout(checkOffline, 4000);
  }
  $("btn-sw-update").addEventListener("click", async () => {
    const m = $("cache-health-msg");
    m.textContent = "Checking…";
    try {
      const reg = await navigator.serviceWorker.getRegistration("./");
      await reg.update();
      if (reg.installing || reg.waiting) { m.textContent = "Downloading an update. The app will offer to restart when it’s ready."; offerUpdate(reg); } else m.textContent = "You have the latest version.";
    } catch (_e) { m.textContent = "Couldn’t check. Connect to the internet and try again."; }
  });

  // ---------- Start ----------
  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => tab(b.dataset.tab)));
  (async () => {
    applyTheme();
    const saved = store.get("tiny_nature_engine");
    if (["hybrid", "ne", "global"].includes(saved)) { engine = saved; document.querySelector(`#engine-set input[value="${saved}"]`).checked = true; }
    setBusy(true);
    try { await loadCatalog(); setBusy(false); startView(); } catch (e) { console.error(e); status(e.message || "The app couldn’t start."); }
    initOffline();
    document.documentElement.dataset.ready = "1";
  })();
})();
