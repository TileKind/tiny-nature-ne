/* NE Nature Pro v5: offline plant and mushroom identification */
(() => {
  "use strict";
  const C = window.TinyCore;
  const $ = (id) => document.getElementById(id);
  const APP_VERSION = "5.0";
  const DB_NAME = "tiny-nature-ne-pro-db", DB_STORE = "sightings", PHOTO_CACHE = "tiny-nature-photos-v5";
  const PAGE = 40, MAX_ANGLES = 8, MAX_KEPT = 30, GRID = 24;
  const TITLES = { identify: "Identify", guide: "Species", journal: "Journal", map: "Map", survival: "Survival" };
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const LEVELS = ["Deadly", "Toxic", "Touch", "Irritant", "Lookalike", "Mild"];
  // Share of all plant (P) and mushroom (M) records in each month, northeastern North America, iNaturalist Open Data. catalog.month_share replaces it.
  const MONTH_SHARE = { P: [0.0094, 0.0133, 0.0416, 0.0955, 0.1383, 0.1541, 0.1554, 0.1464, 0.1211, 0.0763, 0.0342, 0.0143], M: [0.0256, 0.0248, 0.0378, 0.06, 0.0764, 0.0894, 0.1174, 0.1535, 0.1679, 0.1349, 0.0749, 0.0374] };

  let catalog = null, species = [], bySci = new Map(), byName = new Map(), T = null, guideReady = false, guide = [];
  let range = null, places = [], outline = "", alike = new Map(), alikeData = null;
  let engine = "hybrid";

  // One object per plant. A photo belongs to exactly one plant, so nothing can carry over.
  // kept: the plants before it, newest first. Those not in the journal yet are shown on the first screen and survive a closed app.
  let current = null, kept = [], photoNo = 0;
  Object.defineProperty(window, "__openPlant", { get: () => Boolean(current) });

  // ---------- Small helpers ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (n) => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const pct = (p) => (p >= 0.995 ? "over 99%" : p < 0.01 ? "under 1%" : `${Math.round(p * 100)}%`);
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const mb = (b) => `${b < 1e7 ? (b / 1e6).toFixed(1) : Math.round(b / 1e6)} MB`;
  const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const store = { get(k) { try { return localStorage.getItem(k); } catch (_e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_e) {} } };
  const status = (m) => { $("runtime-msg").textContent = m || ""; };
  const safePhoto = (s) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s || "") ? s : "");
  const safeLink = (u) => (/^https?:\/\/[^\s"'<>]+$/.test(u || "") ? u : "");
  // An iPad calls itself a Mac. Only its touch screen gives it away.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };      // writing the same words again makes VoiceOver read them again
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 60));
  const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} is missing`); return r.json(); };
  const isDeadly = (s) => /^Deadly/.test(species[s].caution);
  const nameOf = (s) => species[s].common, inText = (s) => species[s].raw;
  // "Poison hemlock. Every part..." right after the name would say it twice
  const why = (s) => { const t = caution(species[s].caution).text, n = species[s].raw.toLowerCase(); return t.toLowerCase().startsWith(`${n}. `) ? t.slice(n.length + 2) : t; };

  // Messages sit under the title bar and push the page down, so they never lie over an answer or a warning.
  // One with a button stays on an answer until the next step: nothing moves under a reader's finger.
  let toastTimer = null;
  function toast(text, action, fn, ms) {
    clearTimeout(toastTimer);
    $("toast-text").textContent = text;
    $("toast-btn").hidden = !action;
    $("toast-btn").textContent = action || "";
    $("toast-btn").onclick = fn ? () => { hideToast(); fn(); } : null;
    $("toast").hidden = false;
    const stay = ms === 0 || (ms == null && action && here() === "identify" && $("view-start").hidden);
    if (!stay) toastTimer = setTimeout(hideToast, ms || (action ? 8000 : 4000));
  }
  function hideToast() { clearTimeout(toastTimer); $("toast").hidden = true; }

  // "Deadly: text" -> { level, text }
  function caution(c) {
    if (!c) return null;
    const i = c.indexOf(": ");
    return i < 0 ? { level: "Caution", text: c } : { level: c.slice(0, i), text: c.slice(i + 2) };
  }
  // Ends every Deadly and Toxic box. full: on the species page and a deadly alert
  const toGuide = (topic, text, sci) => (catalog && catalog.guide ? `<button class="link" type="button" data-guide="${topic}"${sci ? ` data-sci="${esc(sci)}"` : ""}>${text}</button>` : "");
  const sos = (level, full) => (/^(Deadly|Toxic)$/.test(level) ? `<div class="sos"><p class="ask">Eaten some? ${toGuide("poison", "What to do now")}</p><a class="tel" href="tel:+18002221222"><b>Poison Help <span>1-800-222-1222</span></b></a>${full ? "<p>Call 911 if they collapse, have a seizure or can\u2019t breathe.</p>" : ""}</div>` : "");
  const warnBox = (level, title, body, full, sci) => `<div class="warn ${level === "Deadly" ? "deadly" : ""}">${icon("alert")}<div><p><strong>${esc(title)}</strong>${body}</p>${level === "Touch" ? toGuide("rash", "Touched it? Wash now", sci) : sos(level, full)}</div></div>`;
  const BOX = { Touch: "Don\u2019t touch", Lookalike: "Dangerous lookalikes" }, WORD = { Touch: "Don\u2019t touch", Lookalike: "Dangerous lookalikes", Mild: "" };
  // Mild gets no box: quietHtml says it in one line on the species page
  function warnHtml(c, full, sci) {
    const w = caution(c);
    return w && w.level !== "Mild" ? warnBox(w.level, BOX[w.level] || w.level, esc(w.text), full, sci) : "";
  }
  const quietHtml = (c) => (levelOf(c) === "Mild" ? `<p class="quiet">If eaten: ${esc(caution(c).text.replace(/^if eaten[:,]?\s*/i, "").replace(/^[A-Z](?=[a-z ])/, (x) => x.toLowerCase()))}</p>` : "");
  const wordOf = (c) => { const l = levelOf(c); return l in WORD ? WORD[l] : l; };
  const levelOf = (c) => (c ? caution(c).level : "");
  const rank = (c) => { const i = LEVELS.indexOf(levelOf(c)); return i < 0 ? LEVELS.length : i; };
  const worse = (a, b) => (rank(a) <= rank(b) ? a || b : b);

  function view(name) {
    const was = ["start", "frame", "result"].find((v) => !$(`view-${v}`).hidden);
    for (const v of ["start", "frame", "result"]) $(`view-${v}`).hidden = v !== name;
    $("plant-bar").hidden = name !== "result" || $("tab-identify").hidden;
    if (was === "start" && name === "result") trail.push({ start: true });
    if (name === "start") for (let i = trail.length - 1; i >= 0; i--) if (trail[i].start) trail.splice(i, 1);
    signal(); barSpace(); marked();
    window.scrollTo(0, 0);
  }
  // Keep the last line of the page clear of the bar. On a small screen or with large text the fixed parts shrink, then stop being fixed.
  function barSpace() {
    const root = document.documentElement, fixed = () => [".top", "#plant-bar", "nav"].reduce((a, q) => a + document.querySelector(q).offsetHeight, 0) / window.innerHeight;
    root.classList.remove("tight", "tighter"); root.classList.toggle("snug", window.innerHeight < 720);
    if (window.innerHeight < 620 || fixed() > 0.33) root.classList.add("tight");
    if (window.innerHeight < 430 || fixed() > 0.4) root.classList.add("tighter");
    root.style.setProperty("--bar-h", $("plant-bar").hidden ? "0px" : `${$("plant-bar").offsetHeight}px`);
  }
  window.addEventListener("resize", barSpace);

  // Screen readers and keyboards carry on from the new heading, not from the top of the page
  const live = (text) => { $("live").textContent = text; };
  const sheetOpen = () => Boolean(document.querySelector("dialog[open]"));
  function focusTitle() {
    const e = here() !== "identify" ? $("screen-title") : !$("view-start").hidden ? $("start-title") : $("answer-title");
    if (e && !sheetOpen() && document.documentElement.dataset.ready) e.focus({ preventScroll: true });
  }
  const focusLost = () => { const e = document.activeElement; return !e || e === document.body || !e.getClientRects().length; };

  // ---------- Back ----------
  // trail: where the person was, newest last. Back goes there again: the tab, how far down it was, and the pages open over it.
  const sheets = [], trail = [], ys = {}, here = () => document.querySelector(".nav-btn[aria-current]").dataset.tab;
  const deep = () => sheets.length > 0 || trail.length > 0 || here() !== "identify" || $("view-start").hidden;
  const marked = () => { if (deep() && !(history.state && history.state.deep)) history.pushState({ deep: 1 }, ""); };
  const spot = () => ({ tab: here(), y: window.scrollY, back: !$("btn-map-back").hidden, open: sheets.filter((d) => d.again).map((d) => ({ again: d.again, d, top: d.scrollTop })) });
  const guideHead = () => { const h = $("survival-box").querySelector("h1, h2"); return h ? h.textContent : ""; };
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function goBack() {
    if (sheets.length) { sheets[sheets.length - 1].close(); return; }
    if (here() === "identify" && !$("view-frame").hidden) { $("btn-crop-cancel").click(); return; }
    const last = trail[trail.length - 1], arrived = last && last.jump && last.jump === guideHead();      // the guide page that was opened from elsewhere
    if (here() === "survival" && field && !arrived && field.back()) return;
    if (!last) { if (here() !== "identify") tab("identify", { back: true }); else if (!$("view-result").hidden) newPlant(); return; }
    trail.pop();
    if (last.start) { newPlant(); return; }
    tab(last.tab, { back: true, numbers: last.back, y: last.y });
    for (const s of last.open) { s.again(); const put = () => { s.d.scrollTop = s.top; }; put(); setTimeout(put, 120); setTimeout(put, 400); }
  }
  window.addEventListener("popstate", () => { goBack(); setTimeout(marked, 0); });

  // o.from: the place to come back to when it isn't simply this tab. o.back: on the way back, so nothing is noted.
  async function tab(name, o = {}) {
    const was = here();
    if (name !== was) ys[was] = window.scrollY;
    if (o.from || (name !== was && !o.back)) { trail.push(o.from || spot()); if (trail.length > 30) trail.shift(); }
    document.querySelectorAll(".nav-btn").forEach((b) => (b.dataset.tab === name ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    for (const t of Object.keys(TITLES)) $(`tab-${t}`).hidden = t !== name;
    $("screen-title").textContent = TITLES[name];
    $("btn-field").hidden = name === "survival";
    $("btn-map-back").hidden = name !== "map" || !o.numbers;
    $("plant-bar").hidden = name !== "identify" || $("view-result").hidden;
    if (name !== was) hideToast();
    signal(); barSpace(); marked();
    const y = o.y != null ? o.y : ys[name] || 0, land = () => { if (here() === name) window.scrollTo(0, y); };
    window.scrollTo(0, 0); if (y) { land(); requestAnimationFrame(land); }
    if (name !== "survival" && window.speechSynthesis) window.speechSynthesis.cancel();      // the guide can read aloud
    if (name === "identify") renderUnsaved();
    if (name === "journal") { await renderJournal(); if (y) land(); }
    if (name === "guide") openGuide();
    if (name === "map") openMap();
    if (name === "survival") openSurvival();
  }
  // Said on every screen but the answer, where the room is needed
  function signal() {
    $("no-signal").hidden = navigator.onLine !== false || !phone.checked || (here() === "identify" && !$("view-result").hidden);
    put($("no-signal"), `No signal. ${phone.stored ? "Everything here still works." : phone.help ? "The survival guide works. The rest wasn\u2019t fully saved yet." : "The app wasn\u2019t fully saved yet."}`);
  }
  window.addEventListener("online", signal); window.addEventListener("offline", signal);

  // ---------- Appearance ----------
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => document.documentElement.dataset.theme === "dark";
  function applyTheme() {
    const t = store.get("tiny_nature_theme_v2") || "auto";
    const dark = t === "dark" || (t === "auto" && darkQuery.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#14231f" : "#e6ece8";
    const r = document.querySelector(`#theme-set input[value="${t}"]`);
    if (r) r.checked = true;
    if (map && map.setTheme) map.setTheme(dark ? "dark" : "light");
    if (field) field.setTheme(dark ? "dark" : "light");
  }
  darkQuery.addEventListener("change", applyTheme);
  $("theme-set").addEventListener("change", (e) => { store.set("tiny_nature_theme_v2", e.target.value); applyTheme(); });

  // ---------- Catalog ----------
  async function loadCatalog() {
    try { catalog = await json("./model/catalog.json"); } catch (_e) { throw new Error("The species list is missing. Reopen the app while online."); }
    species = catalog.species.map((r, i) => ({ i, sci: r[0], common: cap(r[1] || r[0]), raw: r[1] || r[0], aliases: r[2] || [], genus: r[3] || r[0].split(" ")[0], family: r[4] || "", kind: r[5], tier: r[6], caution: r[7] || "", tid: r[8] || 0 }));
    for (const s of species) bySci.set(s.sci.toLowerCase(), s);
    T = Object.assign({ species: 0.55, strong: 0.85, genus: 0.72, other: 0.5, deadly_alert: 0.005 }, catalog.thresholds);
    $("engine-set").hidden = !catalog.fusion;
    document.querySelector('.nav-btn[data-tab="survival"]').hidden = !catalog.guide;
    $("version-text").textContent = `Version ${APP_VERSION}, species list ${catalog.build_id}, ${catalog.edition === "sellable" ? "commercial" : "free"} edition.`;
    if (!catalog.fusion) engine = "hybrid";
    const a = catalog.accuracy, r = Math.round, strict = a && a.deadly_named_without_deadly_warning, missed = a && (strict == null ? a.deadly_missed : strict);
    $("accuracy-text").textContent = a
      ? `Tested on ${a.tested_photos.toLocaleString()} ${a.photos_from ? `${a.photos_from} ` : "photos "}it had never seen: the first answer was right ${r(a.top1)}% of the time, and the right answer was in the top five ${r(a.top5)}% of the time.` +
        (a.answered_pct ? ` It was sure enough to name a species in ${r(a.answered_pct)}% of photos, and right in ${r(a.answered_correct)}% of those${a.untaught_share ? `, if 1 photo in ${r(1 / a.untaught_share)} is a species it was never taught` : " in this test"}.` : "") +
        (a.untaught_named_pct != null ? ` It wrongly named ${r(a.untaught_named_pct)}% of plants and mushrooms it was never taught.` : "") +
        (a.deadly_photos && missed != null ? ` Of ${a.deadly_photos.toLocaleString()} photos of deadly species, ${missed === 0 ? "none was" : plural(missed, "was", "were")} named as something else without ${strict == null ? "any warning" : "a deadly warning"}.` : "")
      : "This version hasn\u2019t been measured yet. Treat every answer as a suggestion.";
    const miss = catalog.unrecognized_toxic || [];
    $("btn-missing").hidden = !miss.length;
    $("missing-text").textContent = miss.length ? `${miss.join(", ")}. This list is not complete. If you photograph one of these, the app will suggest something else.` : "No list is available for this version.";
  }

  // Everything that can wait until the first screen is up
  async function loadExtras() {
    const quiet = (p) => p.catch((e) => { console.warn(e); return null; });
    const [buf, pl, al] = await Promise.all([
      quiet(fetch("./data/range.bin").then((r) => { if (!r.ok) throw new Error("range.bin is missing"); return r.arrayBuffer(); })), quiet(json("./data/places.json")), quiet(json("./data/lookalikes.json"))]);
    if (buf) { try { range = C.parseRange(buf); if (range.n !== species.length) { console.warn("range.bin doesn\u2019t match the species list"); range = null; } } catch (e) { console.warn(e); } }
    if (pl) { places = pl.groups.flatMap((g) => g.places.map((p) => Object.assign({ group: g.name }, p))); outline = pl.outline || ""; fillPlaces(pl.groups); }
    if (al) {
      alikeData = al;
      for (const p of al.pairs || []) for (const k of [p.a, p.b]) { const key = k.toLowerCase(); if (!alike.has(key)) alike.set(key, []); alike.get(key).push(p); }
    }
    renderUsing();
    if (current && current.result) { await identify(current); }
  }

  // ---------- What's on the phone so far ----------
  // done and total: bytes of the whole app. ready and need: of what the first answer waits for. Sent by sw.js as files arrive.
  const phone = { coming: "serviceWorker" in navigator && "caches" in window, stored: false, rest: 0, done: 0, total: 0, ready: 0, need: 0, stopped: "", updateStopped: "", direct: 0, missing: false, help: false, checked: false };
  const naps = new Set(), modelHere = new Set();
  const cacheName = () => `tiny-nature-ne-pro-v5-${catalog.build_id}`;
  const appComing = () => phone.coming && !phone.stored && phone.stopped !== "full";
  function waitText() {
    if (modelHere.has("main") ? !(phone.direct > 0 && phone.direct < 0.99) : !phone.missing) return "";
    if (!navigator.onLine) return "No connection. Connect once so the app can get ready. Your photo is kept.";
    if (phone.stopped === "wrong") return "The newest version is still being put online. The app tries again by itself. Your photo is kept.";
    const p = modelHere.has("main") ? phone.direct : phone.need ? phone.ready / phone.need : 0;
    return `Getting ready: ${Math.min(99, Math.floor(p * 100))}%${phone.need && !modelHere.has("main") ? `, ${mb(phone.ready)} of ${mb(phone.need)}` : ""}. Your photo is kept.`;
  }
  // The offline copy brings the model. Wait for that one copy instead of downloading a second.
  const modelWait = new Map();
  const modelStored = (key) => { if (!modelWait.has(key)) modelWait.set(key, waitForModel(key).finally(() => modelWait.delete(key))); return modelWait.get(key); };
  async function waitForModel(key) {
    if (modelHere.has(key)) return;
    let need = catalog.models[key].parts.concat("vendor/ort-wasm-simd-threaded.wasm").map((u) => new URL(`./${u}`, location.href).href);
    while (phone.coming && !["full", "wrong"].includes(phone.stopped)) {       // in those cases the worker gets it straight from the network, and checks it
      // An iPhone reads the whole file for each look, so a file that was found isn't looked at again
      need = (await Promise.all(need.map(async (u) => ((await caches.match(u, { cacheName: cacheName() }).catch(() => null)) ? null : u)))).filter(Boolean);
      if (!need.length) break;
      phone.missing = true; showSaving();
      await nap(1000);
    }
    modelHere.add(key); showSaving();
  }

  // ---------- Recognition, in a worker ----------
  const engineRoom = (() => {
    const waiting = new Map();
    let w = null, n = 0;
    function start() {
      if (w) return w;
      if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") throw new Error("Recognition needs a newer browser: iOS 16.4 or later, or an up-to-date Chrome, Edge or Firefox.");
      w = new Worker("./worker5.js");
      w.onmessage = (e) => { if (e.data.progress != null) { phone.direct = e.data.progress; showSaving(); return; } const p = waiting.get(e.data.id); if (!p) return; waiting.delete(e.data.id); if (e.data.error) p.no(new Error(e.data.error)); else if (e.data.dropped) p.no(new Error("dropped")); else p.ok(e.data.ok); };
      w.onerror = (e) => { for (const p of waiting.values()) p.no(new Error(e.message || "Recognition couldn\u2019t start. Reopen the app while online.")); waiting.clear(); w = null; };
      post("init", { cacheName: cacheName(), models: catalog.models, mean: catalog.mean, std: catalog.std });
      return w;
    }
    function post(type, m, transfer) { const id = ++n, p = new Promise((ok, no) => waiting.set(id, { ok, no })); w.postMessage(Object.assign({ type, id }, m), transfer || []); p.catch(() => {}); return p; }
    return { async ask(type, m, transfer) { start(); return post(type, m, transfer); } };
  })();

  const homeFrame = () => { const m = catalog.models.main; return { zoom: Math.max(1, m.resize_short_side / m.input_size), cx: 0.5, cy: 0.5 }; };

  // Shown until the photo is open: nothing for a very large one, because showing it would take the memory twice
  const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const showsNow = (ph) => current && !$("view-result").hidden && ph === current.photos[current.photos.length - 1];
  async function openPhoto(ph) {
    if (typeof OffscreenCanvas === "undefined") throw new Error("That photo couldn\u2019t be opened here. This app needs iOS 16.4 or later, or an up-to-date browser.");
    const notes = C.photoDetails(ph.file).then((d) => {
      ph.meta = d.meta;
      if (!ph.viewUrl && ph.file && d.pixels <= 16e6) { ph.previewUrl = URL.createObjectURL(ph.file); if (showsNow(ph)) $("result-photo").src = ph.previewUrl; }
      return d;
    });
    let got;
    try { got = await engineRoom.ask("open", { file: ph.file, frame: ph.frame }); } catch (_e) {
      // Some formats only open through an image element
      const url = URL.createObjectURL(ph.file), img = new Image(), heic = (await notes).kind === "heif";
      try {
        await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error(heic ? "That photo couldn\u2019t be opened, because this browser can\u2019t read HEIC files. Take a new photo here, or open the old one, take a screenshot of it and choose that." : "That photo couldn\u2019t be opened. Choose a JPEG or PNG, or take a new one.")); img.src = url; });
        const bitmap = await createImageBitmap(img);
        got = await engineRoom.ask("open", { bitmap, frame: ph.frame }, [bitmap]);
      } finally { URL.revokeObjectURL(url); }
    }
    await notes;
    setViews(ph, got);
    if (showsNow(ph)) $("result-photo").src = ph.viewUrl;
    ph.work = got.work; ph.w = got.w; ph.h = got.h; ph.file = null;
  }
  function setViews(ph, got) {
    for (const k of ["view", "thumb"]) { if (ph[`${k}Url`]) URL.revokeObjectURL(ph[`${k}Url`]); ph[k] = got[k]; ph[`${k}Url`] = URL.createObjectURL(got[k]); }
    const old = ph.previewUrl; ph.previewUrl = ph.viewUrl;
    if (/^blob:/.test(old || "")) setTimeout(() => URL.revokeObjectURL(old), 3000);      // pictures on screen may still be loading it
    ph.square = got.square; ph.probs = {}; ph.rev += 1;
  }

  async function probsFor(ph, key) {
    await ph.ready;
    while (!ph.probs[key]) {
      await modelStored(key);
      const rev = ph.rev, r = await engineRoom.ask("run", { key, blob: ph.square });
      if (rev === ph.rev) ph.probs[key] = r.probs;       // framing changed meanwhile: ask again
    }
    return ph.probs[key];
  }

  const combine = (photos, useGlobal) => {
    const M = catalog.models, all = (key) => C.average(photos.map((p) => p.probs[key]));
    if (!catalog.fusion) return C.fromOne(all("main"), M.main.class_to_species, species.length);
    return C.fuse(engine === "global" ? null : all("main"), useGlobal ? all("global") : null, M.main.class_to_species, M.global.class_to_species, species, catalog.fusion, engine === "hybrid");
  };

  async function identify(plant) {
    const run = ++plant.run, M = catalog.models, still = () => plant.run === run;
    plant.busy = plant.photos.some((p) => !p.probs || !p.probs[engine === "global" ? "global" : "main"]);
    plant.error = "";
    if (plant === current && plant.busy) renderPlant();
    try {
      let useGlobal = false;
      if (!catalog.fusion || engine !== "global") for (const ph of plant.photos.slice()) { await probsFor(ph, "main"); if (!still()) return; }
      if (catalog.fusion) {
        useGlobal = engine === "global" || (engine === "hybrid" && C.needsGlobal(C.average(plant.photos.map((p) => p.probs.main)), M.main.class_to_species, species, catalog.fusion, T.other));
        if (useGlobal) for (const ph of plant.photos.slice()) { await probsFor(ph, "global"); if (!still()) return; }
      }
      if (!still()) return;
      plant.img = combine(plant.photos, useGlobal);
      plant.ctx = contextOf(plant);
      // Each photo is also checked alone for a deadly species, so more angles can't thin a warning out
      plant.result = C.decide(plant.img, species, T, range, catalog.prior, plant.ctx, plant.photos.map((p) => combine([p], useGlobal)), catalog);
      const key = catalog.fusion && engine === "global" ? "global" : "main";
      plant.single = plant.photos.map((p) => C.fromOne(p.probs[key], M[key].class_to_species, species.length).p);
      plant.out = C.twoPlants(plant.single, species);
      plant.less = plant.out.length ? "" : whyLess(plant);
      plant.chosen = plant.again; plant.again = null; plant.pick = null;      // again: the choice made before the app was closed
    } catch (err) {
      if (!still()) return;
      console.error(err);
      const bad = plant.photos.filter((p) => p.failed);
      if (bad.length) { plant.photos = plant.photos.filter((p) => !p.failed); if (plant === current) { if (plant.photos.length) { toast(bad[0].failed); identify(plant); } else { abandon(); status(bad[0].failed); } } else if (!plant.photos.length) { kept = kept.filter((k) => k !== plant); toast(bad[0].failed); renderUnsaved(); } return; }
      plant.error = err.message || "Something went wrong.";
    }
    plant.busy = false;
    if (plant === current) renderPlant(true);
    remember(); renderUnsaved();
  }

  // After more photos: one plain line when the app is less sure than it was
  function whyLess(p) {
    const was = p.was, top = p.result.top[0];
    if (!was || !top || p.photos.length <= was.n) return "";
    const fresh = p.single.slice(was.n).map((one, i) => ({ n: was.n + i + 1, s: C.argmax(one) })), other = fresh.find((x) => x.s !== was.s);
    if (top.s !== was.s) return `Photo ${(fresh.find((x) => x.s === top.s) || fresh[0]).n} changed this from ${inText(was.s)}.`;
    if (top.p > was.p - 0.03) return "";
    return other ? `Less sure than before: photo ${other.n} also fits ${inText(other.s)}.` : `Less sure than before: photo ${fresh[0].n} is less clear on its own.`;
  }

  // ---------- Plants and their photos ----------
  const makePlant = () => ({ key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now(), photos: [], batch: 1, run: 0, result: null, chosen: null, again: null, busy: false, error: "", month: null, savedId: null, savedSig: "", out: [], was: null, less: "", spot: null, undoSave: null, say: "" });
  function makePhoto(file, camera) {
    const ph = { no: ++photoNo, at: Date.now(), file, camera, frame: homeFrame(), meta: {}, probs: {}, rev: 0, previewUrl: BLANK };
    ph.ready = openPhoto(ph).catch((e) => { ph.failed = /opened|couldn/.test(e.message) ? e.message : "That photo couldn\u2019t be opened. Try another one."; throw e; });
    ph.ready.then(() => { learnFrom(ph.meta); remember(); }, () => {});
    return ph;
  }
  const bestOf = (p) => (p.chosen != null ? p.chosen : p.result && p.result.top[0] ? p.result.top[0].s : null);
  const named = (p) => p.result && (p.chosen != null || ["strong", "likely"].includes(p.result.verdict));
  const isFungus = (p) => { const b = p.result && (p.result.verdict !== "other" || p.chosen != null) ? bestOf(p) : null; return b != null && species[b].kind === "M"; };
  const thing = (p) => (p && isFungus(p) ? "mushroom" : "plant");
  const titleOf = (p) => { const r = p.result; if (!r) return p.title || "Unnamed plant"; if (p.chosen != null) return nameOf(p.chosen); if (named(p)) return nameOf(r.top[0].s); if (r.verdict === "genus") return `${r.genus.name} (genus)`; if (r.verdict === "family") return C.familyName(r.family.name); return r.verdict === "other" ? "No plant found" : r.top[0] ? `Maybe ${inText(r.top[0].s)}` : "Unnamed plant"; };
  const alertOf = (p) => (p.result ? C.deadlyAlert(p.result, named(p) ? bestOf(p) : null, species, T) : null);
  // Below 70% a name is only the best guess, and is worded that way
  const shaky = (p) => named(p) && p.chosen == null && Math.round(p.result.top[0].p * 100) < 70;
  // The genus the app stops at because photos can't tell its species apart, or "". Nothing on screen may then single out one of them
  const heldGenus = (p) => (p.result && p.chosen == null && p.result.held && p.result.verdict === "genus" ? p.result.genus.name : "");
  const genusDeadly = (name) => species.some((s) => s.genus === name && isDeadly(s.i));
  // The word shown with a plant in lists
  const levelNow = (p) => { if (!p.result) return p.level || ""; const r = p.result; return (named(p) ? isDeadly(bestOf(p)) : r.verdict === "genus" && genusDeadly(r.genus.name)) ? "Deadly" : alertOf(p) ? "Deadly lookalike" : ""; };
  const inHand = () => [current].concat(kept).filter(Boolean);
  const snap = () => { const copy = (p) => p && Object.assign({}, p, { photos: p.photos.slice() }); const a = copy(current), b = kept.map(copy); return () => { for (const p of inHand()) p.run += 1; current = a; kept = b; for (const p of kept) if (p.busy) identify(p); settle(); }; };
  // The plant just left, while its last photo is under three minutes old: only then is it likely that the next photo shows it too
  const lastOne = () => (kept[0] && kept[0].photos.length && Date.now() - Math.max(...kept[0].photos.map((ph) => ph.at || 0)) < 18e4 ? kept[0] : null);
  const unsavedOnes = () => inHand().filter((p) => p.photos.length && !inJournal(p));
  function setAside(p) {
    if (!p || !p.photos.length) return;
    p.at = Date.now(); p.undoSave = null; p.say = "";
    kept = [p].concat(kept.filter((k) => k !== p));
    kept = kept.filter((k, i) => i === 0 || !inJournal(k));
  }
  // Nothing is ever dropped to make room
  const noRoom = () => { if (unsavedOnes().length < MAX_KEPT) return false; if (current) newPlant(); toast(`${MAX_KEPT} plants are waiting here. Save or remove some first.`); return true; };

  // ---------- Plants that aren't in the journal yet, kept on the phone in a database of their own ----------
  const sigOf = (p) => p.photos.map((ph) => ph.no).join();
  const inJournal = (p) => p.savedId != null && p.savedSig === sigOf(p);
  const written = new Map();
  let keeps = true;
  function remember() {
    const now = inHand().filter((p) => p.photos.some((ph) => ph.work) && !inJournal(p));
    for (const p of now) {
      const level = levelNow(p);
      const sig = [p.photos.map((ph) => (ph.work ? `${ph.no}.${ph.rev}` : "")), p.month, p.chosen, titleOf(p), level].join();
      if (written.get(p.key) === sig) continue;
      written.set(p.key, sig);
      const rec = { key: p.key, at: p.at, title: titleOf(p), level, month: p.month, spot: p.spot, chosen: p.chosen == null ? "" : species[p.chosen].sci,
        photos: p.photos.filter((ph) => ph.work).map((ph) => ({ work: ph.work, square: ph.square, view: ph.view, thumb: ph.thumb, w: ph.w, h: ph.h, frame: ph.frame, meta: ph.meta, camera: ph.camera, at: ph.at })) };
      draftsTx("readwrite", (s) => s.put(rec)).then(() => { keeps = true; }, (e) => { console.warn("Not kept:", e); written.delete(p.key); keeps = false; renderUnsaved(); });
    }
    for (const key of written.keys()) if (!now.some((p) => p.key === key)) { written.delete(key); draftsTx("readwrite", (s) => s.delete(key)).catch(() => {}); }
  }
  async function recall() {
    let rows = [];
    try {
      rows = (await draftsTx("readonly", (s) => s.getAll())).sort((a, b) => b.at - a.at);
    } catch (e) { console.warn("Unsaved plants can\u2019t be read:", e); }
    kept = kept.concat(rows.map((r) => {
      const s = bySci.get(String(r.chosen).toLowerCase()), p = Object.assign(makePlant(), { key: r.key, at: r.at, title: r.title, level: r.level, month: r.month, spot: r.spot || null, again: s ? s.i : null });
      p.photos = r.photos.map((q) => { const ph = Object.assign({ no: ++photoNo, file: null, probs: {}, rev: 1, viewUrl: URL.createObjectURL(q.view), thumbUrl: URL.createObjectURL(q.thumb), ready: Promise.resolve() }, q); ph.previewUrl = ph.viewUrl; return ph; });
      written.set(p.key, "");
      return p;
    }));
    renderUnsaved();
  }
  function renderUnsaved() {
    const list = kept.filter((p) => p.photos.length && !inJournal(p)), strip = $("unsaved-strip"), row = $("journal-unsaved"), all = unsavedOnes().length;
    row.hidden = !all; row.innerHTML = all ? `<span><b>${plural(all, "plant isn\u2019t", "plants aren\u2019t")} saved yet</b><small>Tap to see ${all === 1 ? "it" : "them"}</small></span>${icon("next").replace("<svg", '<svg class="go"')}` : "";
    if ($("view-start").hidden) return;
    $("unsaved").hidden = !list.length; strip.innerHTML = "";
    for (const p of list) {
      const t = titleOf(p), lvl = levelNow(p), d = document.createElement("div");
      d.className = "wait";
      d.innerHTML = `<button type="button"><img src="${p.photos[0].thumbUrl || p.photos[0].previewUrl}" alt="">${esc(p.busy ? "Looking\u2026" : t)}${lvl ? `<span class="lvl">${esc(lvl)}</span>` : ""}</button><button class="drop" type="button" aria-label="Remove ${esc(t)}">${icon("close")}</button>`;
      d.firstChild.onclick = () => reopen(p);
      d.lastChild.onclick = () => { const undo = snap(); p.run += 1; kept = kept.filter((k) => k !== p); startView(); remember(); toast(`${t} removed.`, "Undo", undo); };
      strip.appendChild(d);
    }
    $("unsaved").querySelector(".count").textContent = keeps ? "They stay until you save or remove them." : "These go when the app closes. Save the ones you want.";
  }
  $("journal-unsaved").addEventListener("click", () => { if (current) newPlant(); tab("identify", { y: 0 }); $("unsaved").scrollIntoView({ block: "center" }); });

  // Show whatever the state now says, asking again only when something is missing
  function settle() {
    $("sheet-photo").close(); $("sheet-angle").close(); remember();
    if (!current) { startView(); return; }
    view("result");
    if (current.result && !current.busy && current.photos.every((p) => p.probs.main || p.probs.global)) renderPlant(); else identify(current);
  }

  function addToNew(files, camera) {
    if (noRoom()) return null;
    const undo = snap();
    setAside(current);
    current = makePlant();
    const list = files.slice(0, MAX_ANGLES);
    for (const f of list) current.photos.push(makePhoto(f, camera));
    current.batch = 1;
    if (camera) noteSpot(current);
    tab("identify", { back: true }); view("result"); status(""); hideToast();
    identify(current);
    if (files.length > list.length) toast(`The first ${MAX_ANGLES} photos were used. That\u2019s the most for one plant.`);
    return undo;
  }
  // Several photos, each of another plant: all of them go to the first screen, one after the other, so a phone's memory copes
  async function addSeparate(files) {
    setAside(current); current = null; startView();
    const list = files.slice(0, MAX_KEPT - unsavedOnes().length);
    for (let i = 0; i < list.length; i++) {
      const p = makePlant(), ph = makePhoto(list[i], false);
      p.photos.push(ph); kept.splice(i, 0, p);
      toast(`Opening photo ${i + 1} of ${list.length}\u2026`, "", null, 0);
      identify(p); renderUnsaved();
      await ph.ready.catch(() => {});
    }
    if (here() === "identify" && !$("view-start").hidden) toast(list.length < files.length ? `${list.length} plants added. There\u2019s room for ${MAX_KEPT} unsaved plants, so the other ${files.length - list.length} photos were left out.` : `${list.length} plants added. Tap one to open it.`, "", null, 8000);
  }
  function addToSame(files, camera) {
    const plant = current;
    if (!plant) return addToNew(files, camera);
    const room = MAX_ANGLES - plant.photos.length, list = files.slice(0, room);
    if (!list.length) { toast(`A plant can have up to ${MAX_ANGLES} photos.`); return null; }
    const undo = snap();
    plant.was = plant.result && named(plant) && plant.chosen == null ? { s: bestOf(plant), p: plant.result.top[0].p, n: plant.photos.length } : null;
    for (const f of list) plant.photos.push(makePhoto(f, camera));
    plant.batch = list.length; plant.undoSave = null; plant.say = "";
    hideToast(); $("sheet-angle").close(); view("result");
    identify(plant);
    if (files.length > list.length) toast(`Only ${list.length} added. A plant can have up to ${MAX_ANGLES} photos.`, "Undo", undo);
    return undo;
  }
  // Says which plant this is, and offers the one likely correction
  function renderContext(p) {
    const box = $("plant-ctx"), ask = $("split-ask"), n = p.photos.length, prev = lastOne(), b = Math.min(p.batch, n - 1), two = !p.busy && p.result && p.out.length > 0;
    ask.hidden = !two;
    ask.innerHTML = two ? `<p>These look like two different plants. Split them?</p><button class="btn small primary" type="button">Split</button>` : "";
    if (two) ask.querySelector("button").onclick = () => split(p.out.map((i) => p.photos[i]));
    box.hidden = two || (n < 2 && !prev);
    box.className = `plant-ctx${n > 1 ? "" : " last"}`;
    if (box.hidden) { box.innerHTML = ""; return; }
    const t = prev ? titleOf(prev) : "", known = prev && !/^(Unnamed|No plant|Maybe)/.test(t);
    box.innerHTML = n > 1 ? `<p class="tag same">${icon("angles")}${b > 1 ? `${b} angles added` : `Angle ${n} added`}</p><button class="link" type="button" aria-label="${b > 1 ? `Are these ${b} photos a different plant? Move them` : `Is photo ${n} a different plant? Move it`}">Different plant?</button>`
      : `<button class="link" type="button" aria-label="Same plant as ${esc(known ? t : "the last one")}? Join them">Same plant as ${esc(known ? (named(prev) ? inText(bestOf(prev)) : t) : "the last one")}?</button>`;
    box.querySelector("button").onclick = () => (n > 1 ? split(p.photos.slice(n - b)) : join());
  }

  const keptText = (p) => (p.result && p.result.verdict !== "other" ? `${titleOf(p)} kept.` : "Your last plant is kept.");
  function newPlant() {
    const was = current;
    setAside(current);
    current = null; remember();
    hideToast(); startView();
    if (was && was.photos.length && !inJournal(was)) toast(keptText(was), "Go back", () => reopen(was), 0);
  }
  function abandon() { current = null; remember(); startView(); }
  function reopen(p) { hideToast(); kept = kept.filter((k) => k !== p); setAside(current); current = p; settle(); }
  function split(out) {
    const plant = current;
    if (!plant || out.length >= plant.photos.length || !out.every((p) => plant.photos.includes(p))) return;
    const undo = snap(), n = plant.photos.indexOf(out[0]) + 1;
    plant.run += 1;
    plant.photos = plant.photos.filter((p) => !out.includes(p));
    plant.result = null; plant.batch = 1; plant.was = null;
    setAside(plant); current = makePlant();
    current.photos = out.slice(); current.spot = plant.spot;
    const first = identify(plant); settle();
    const say = (rest) => toast(`${out.length > 1 ? `Those ${out.length} photos are now their own plant.` : `Photo ${n} is now its own plant.`}${rest}`, "Undo", undo), mine = current;
    say(" The other one is kept.");
    first.then(() => { if (current === mine && !$("toast").hidden && /now (its|their) own/.test($("toast-text").textContent) && plant.result && plant.result.verdict !== "other") say(` ${keptText(plant)}`); });
  }
  function join() {
    const was = lastOne();
    if (!was || !current) return;
    if (was.photos.length + current.photos.length > MAX_ANGLES) { toast(`A plant can have up to ${MAX_ANGLES} photos.`); return; }
    const undo = snap(), n = current.photos.length;
    current.run += 1;
    was.photos = was.photos.concat(current.photos);
    was.result = null; was.was = null; was.batch = n; current = was; kept = kept.filter((k) => k !== was);
    settle();
    toast(`${n === 1 ? "That photo now counts" : "Those photos now count"} toward the same plant.`, "Undo", undo);
  }
  function removePhoto(ph) {
    const undo = snap(), n = current.photos.indexOf(ph) + 1;
    current.run += 1;
    current.photos = current.photos.filter((p) => p !== ph);
    current.result = null; current.batch = 1; current.was = null;
    if (!current.photos.length) current = null;
    settle();
    toast(`Photo ${n} removed.`, "Undo", undo);
  }

  // ---------- Where and when ----------
  const P = (() => { let p = {}; try { p = JSON.parse(store.get("tiny_nature_place") || "{}") || {}; } catch (_e) {} return { on: p.on !== false, home: typeof p.home === "string" ? p.home : "", own: p.own && isFinite(p.own.lat) && isFinite(p.own.lon) ? p.own : null }; })();
  const savePlace = () => store.set("tiny_nature_place", JSON.stringify(P));
  const homePlace = () => places.find((p) => p.code === P.home) || places.find((p) => p.code === (catalog.prior && catalog.prior.home) || p.code === `US-${catalog.prior && catalog.prior.home}`) || places.find((p) => p.code === "US-MA") || places[0] || null;
  const priorAvailable = () => Boolean(range && catalog.prior && catalog.prior.on && places.length);
  const photoPlace = (plant) => plant && plant.photos.map((p) => p.meta).find((m) => m.lat != null);
  function monthOf(plant) {
    if (!plant) return new Date().getMonth();
    if (plant.month != null) return plant.month < 0 ? null : plant.month;
    const m = plant.photos.map((p) => p.meta).find((x) => x.month != null);
    return m ? m.month : plant.photos.some((p) => p.camera) ? new Date().getMonth() : null;
  }
  function contextOf(plant) {
    if (!P.on || !priorAvailable()) return null;
    const ph = photoPlace(plant), h = homePlace(), where = ph || P.own || h;
    return { lat: where.lat, lon: where.lon, month: monthOf(plant), label: ph ? "the photo\u2019s own place" : P.own ? "your location" : h.name, from: ph ? "photo" : P.own ? "own" : "home" };
  }
  // A place learned from the phone or from a fresh photo is used from then on, unless the person picked one. Rounded to about 10 km:
  // enough for a range map, and less to keep.
  function useHere(lat, lon) { if (P.home) return; P.own = { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 }; savePlace(); renderUsing(); }
  function learnFrom(m) { if (m.lat != null && m.day && Math.abs(Date.now() - new Date(m.year, m.month, m.day, 12)) < 3 * 864e5) useHere(m.lat, m.lon); }
  function usingHtml(plant) {
    if (!priorAvailable()) return "";
    const c = contextOf(plant);
    if (c && plant && c.from === "home" && !P.home && plant.photos.some((p) => p.camera)) return `${icon("pin")}<span>Using ${esc(c.label)}.</span> <button class="link" type="button" data-here>Use where I am?</button>`;
    const when = plant && c ? `, ${c.month == null ? "any season" : MONTHS[c.month]}` : "";
    return `<button class="link" type="button" data-place>${icon("pin")}<span>${c ? `Set to ${esc(c.label)}${when}.` : "Place and season are off."} <u>Change</u></span></button>`;
  }
  function renderUsing() {
    $("start-using").innerHTML = usingHtml(null);
    $("result-using").innerHTML = current ? usingHtml(current) : "";
    const c = contextOf(null);
    $("settings-place-text").textContent = !priorAvailable() ? "Not available in this version" : c ? cap(c.label) : "Off";
    $("settings-place-sub").textContent = !priorAvailable() ? "" : c ? "Favors species recorded near here" : "Turn on to favor species recorded nearby";
    $("btn-settings-place").disabled = !priorAvailable();
  }
  function fillPlaces(groups) {
    $("place-home").innerHTML = groups.map((g) => `<optgroup label="${esc(g.name)}">${g.places.map((p) => `<option value="${esc(p.code)}">${esc(p.name)}</option>`).join("")}</optgroup>`).join("");
  }
  function openPlace() {
    const plant = $("view-result").hidden ? null : current, ph = photoPlace(plant), own = P.own;
    $("place-on").checked = P.on; $("place-rest").hidden = !P.on;
    const sel = $("place-home"), mine = sel.querySelector('option[value="own"]');
    if (own && !mine) sel.insertAdjacentHTML("afterbegin", '<option value="own">Your location</option>'); else if (!own && mine) mine.remove();
    sel.value = own ? "own" : (homePlace() || {}).code || "";
    $("place-photo").hidden = !ph;
    $("place-photo").textContent = ph ? "This photo carries its own place, so the app uses that for this plant." : "";
    $("place-status").textContent = "";
    $("place-month").parentElement.hidden = !plant;
    if (plant) {
      const keep = plant.month; plant.month = null; const auto = monthOf(plant); plant.month = keep;
      $("place-month").innerHTML = `<option value="">Automatic (${auto == null ? "no date in the photo" : MONTHS[auto]})</option>${MONTHS.map((m, i) => `<option value="${i}">${m}</option>`).join("")}<option value="-1">Don\u2019t use the season</option>`;
      $("place-month").value = keep == null ? "" : String(keep);
    }
    if (!$("sheet-place").open) $("sheet-place").showModal();
  }
  function placeChanged() { savePlace(); renderUsing(); if (current && current.photos.length && current.result) { current.chosen = null; identify(current); } }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-place]")) openPlace();
    const g = e.target.closest("[data-guide]"), at = e.target.closest("[data-here]");
    if (g) toTopic(g.dataset.guide, g.dataset.sci);
    if (at) { const said = at.previousElementSibling; locate((c) => { useHere(c.latitude, c.longitude); placeChanged(); }, (m) => { if (said) said.textContent = m; }); }
  });
  $("btn-settings-place").addEventListener("click", openPlace);
  $("place-on").addEventListener("change", (e) => { P.on = e.target.checked; $("place-rest").hidden = !P.on; placeChanged(); });
  $("place-home").addEventListener("change", (e) => { if (e.target.value !== "own") { P.home = e.target.value; P.own = null; } placeChanged(); openPlace(); });
  $("place-month").addEventListener("change", (e) => { if (current) current.month = e.target.value === "" ? null : Number(e.target.value); placeChanged(); });
  function locate(ok, say) {
    if (!navigator.geolocation) { say("Location isn\u2019t available here."); return; }
    say("Finding you\u2026");
    navigator.geolocation.getCurrentPosition((p) => ok(p.coords), (e) => say(e.code === 1 ? "Location is blocked in your phone\u2019s settings." : "No location yet. Try again in the open."), { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
  }
  $("btn-place-me").addEventListener("click", () => locate((c) => { P.home = ""; useHere(c.latitude, c.longitude); placeChanged(); openPlace(); $("place-status").textContent = "Using your location."; }, (m) => { $("place-status").textContent = m; }));

  // The spot of each find, for the journal and its map. Asked once, at the first save.
  const spots = { get on() { return store.get("tiny_nature_find_place") === "on"; }, get asked() { return store.get("tiny_nature_find_place") != null; }, set(v) { store.set("tiny_nature_find_place", v ? "on" : "off"); $("find-place-on").checked = v; } };
  $("find-place-on").addEventListener("change", (e) => spots.set(e.target.checked));
  // Noted when the photo is taken, so a plant saved hours later still gets the right place
  function noteSpot(p) { if (spots.on && navigator.geolocation) locate((c) => { p.spot = { lat: c.latitude, lng: c.longitude }; useHere(c.latitude, c.longitude); remember(); }, () => {}); }

  // ---------- Start screen ----------
  function startView() {
    view("start"); status("");
    const next = Boolean(lastOne());
    $("start-tag").hidden = !next;
    $("start-title").textContent = next ? "What\u2019s the next one?" : "What did you find?";
    renderUnsaved(); renderUsing(); renderRecent(); focusTitle();
  }
  // The phone may close the app while its camera is open. The note is still there at the next start, and gone in every other case.
  const AWAY = "tiny_nature_camera", back = () => store.set(AWAY, "");
  const pickFile = (id) => { $(id).value = ""; if (/camera/.test(id)) store.set(AWAY, String(Date.now())); $(id).click(); };
  for (const id of ["new-camera", "angle-camera"]) for (const ev of ["change", "cancel"]) $(id).addEventListener(ev, back);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && store.get(AWAY)) setTimeout(() => { if (!document.hidden) back(); }, 8000); });
  function cameraCut() { const at = Number(store.get(AWAY) || 0); back(); if (at && Date.now() - at < 9e5) status("The phone closed the app while the camera was open. Take that photo again."); }
  const filesOf = (e) => Array.from(e.target.files || []);
  $("btn-camera").addEventListener("click", () => pickFile("new-camera"));
  $("btn-gallery").addEventListener("click", () => pickFile("new-gallery"));
  $("new-camera").addEventListener("change", (e) => { const f = filesOf(e); if (f.length) addToNew(f, true); });
  $("new-gallery").addEventListener("change", (e) => { const f = filesOf(e); if (f.length > 1) askSame(f); else if (f.length) addToNew(f, false); });
  $("angle-camera").addEventListener("change", (e) => { const f = filesOf(e); if (f.length) addToSame(f, true); });
  $("angle-gallery").addEventListener("change", (e) => { const f = filesOf(e); if (f.length) addToSame(f, false); });
  // The camera opens in the same tap. Behind it waits the first screen, for when it's cancelled.
  const freshPhoto = () => { newPlant(); if (!noRoom()) pickFile("new-camera"); };
  $("btn-new-plant").addEventListener("click", freshPhoto);

  let several = [];
  function askSame(files) {
    if (noRoom()) return;
    several = files;
    const urls = files.slice(0, files.length > 4 ? 3 : 4).map((f) => URL.createObjectURL(f));
    $("same-title").textContent = `${files.length} photos. Same plant?`;
    $("same-strip").innerHTML = urls.map((u) => `<span class="shot-thumb"><img src="${u}" alt=""></span>`).join("") + (files.length > 4 ? `<span class="shot-thumb next" aria-hidden="true">+${files.length - 3}</span>` : "");
    $("btn-same-yes-text").textContent = `Yes, ${files.length} angles of one plant`;
    $("sheet-same").addEventListener("close", () => urls.forEach((u) => URL.revokeObjectURL(u)), { once: true });
    $("sheet-same").showModal();
  }
  $("btn-same-yes").addEventListener("click", () => { const f = several; $("sheet-same").close(); addToNew(f, false); });
  $("btn-same-no").addEventListener("click", () => { const f = several; $("sheet-same").close(); addSeparate(f); });

  // ---------- Another angle of the same plant ----------
  // [on the button, in a sentence]
  const IDEAS = { M: [["underside", "the underside, to show gills or pores"], ["stem base", "the base of the stem, dug out a little"], ["cap", "the cap from above"], ["whole view", "the whole mushroom and what it grows on"]],
    P: [["one leaf", "one leaf, close up"], ["flower", "a flower or fruit"], ["stem", "the stem or bark"], ["whole plant", "the whole plant"]] };
  // Features of the lookalike tables that a photo can show
  const SHOWS = { stem: ["stem", "the stem"], leaves: ["leaves", "the leaves, close up"], flowers: ["flower", "the flowers"], "flower head": ["flower", "the whole flower head"], gills: ["gills", "the gills"], "leaf edge": ["leaf edge", "the edge of one leaf, close up"], fruit: ["fruit", "the fruit"],
    "stem base": ["stem base", "the base of the stem, dug out a little"], ring: ["ring", "the ring on the stem"], underside: ["underside", "the underside"], cap: ["cap", "the cap from above"], "cap surface": ["cap", "the top of the cap, close up"], berries: ["berries", "the berries"], seeds: ["seeds", "the seeds"],
    tendrils: ["tendrils", "the tendrils"], "needle underside": ["needles", "the underside of the needles"], "needle tips": ["needle tips", "the tips of the needles"], leaflets: ["leaflets", "the leaflets, close up"], "leaflet edges": ["leaflet edge", "the edge of a leaflet, close up"], "leaf veins": ["leaf veins", "the veins of one leaf"], "leaf teeth": ["leaf edge", "the teeth of one leaf, close up"], "leaf hairs": ["one leaf", "one leaf, close up"],
    "leaf position": ["leaf pairs", "how the leaves sit on the stem"], "cut top to bottom": ["cut in half", "one cut from top to bottom"], "cut lengthwise": ["cut in half", "one cut lengthwise"], inside: ["cut in half", "the inside"], husk: ["husk", "the husk"], nut: ["nut", "the nut"], "flower center": ["flower", "the middle of the flower"], "flower shape": ["flower", "the flower from the side"], "flower cluster": ["flowers", "the whole flower cluster"],
    "climbing stem": ["stem", "the climbing stem"], "broken stem": ["broken stem", "a broken stem"], bulb: ["bulb", "the bulb"], "stem below the ring": ["stem", "the stem below the ring"], "young plants": ["stem", "the stem"] };
  // The photos that would help most, in order: what separates the answer from its lookalike first, the deadly one before others
  function usefulPhotos(p) {
    const b = bestOf(p), none = !p.result || p.result.verdict === "other" || b == null, list = [], had = new Set(), put = (x) => { if (x && !had.has(x[0])) { had.add(x[0]); list.push(x); } };
    if (!none) {
      const a = alertOf(p), kin = pairsOf(b), pair = (a && kin.find((k) => k.s === a.s)) || (named(p) && kin.sort((x, y) => isDeadly(y.s) - isDeadly(x.s))[0]);
      if (pair) for (const t of pair.pair.tells || []) put(SHOWS[t[0].toLowerCase()]);
    }
    for (const x of IDEAS[none ? "P" : species[b].kind] || IDEAS.P) put(x);
    return list;
  }
  const nextPhoto = (p, skip) => { const l = usefulPhotos(p); return l[(p.photos.length - 1 + (skip || 0)) % l.length]; };
  const stripHtml = (p, next) => p.photos.map((ph, i) => `<button class="shot-thumb${p.out.includes(i) ? " odd" : ""}" type="button" data-photo="${i}" aria-label="Photo ${i + 1} of this ${thing(p)}. Options"><img src="${ph.thumbUrl || ph.previewUrl}" alt=""><span class="num">${i + 1}</span></button>`).join("") +
    (next && p.photos.length < MAX_ANGLES ? `<button class="shot-thumb next" type="button" data-next aria-label="Add angle ${p.photos.length + 1} of this ${thing(p)}"><span>${icon("plus")}<br>${p.photos.length + 1}</span></button>` : "");
  function openAngle() {
    if (!current) return;
    const n = current.photos.length + 1;
    if (n > MAX_ANGLES) { toast(`A plant can have up to ${MAX_ANGLES} photos.`); return; }
    $("angle-tag").textContent = `Same ${thing(current)}`;
    $("angle-title").textContent = `Angle ${n} of this ${thing(current)}`;
    $("btn-angle-gallery-text").textContent = `Choose photos of this ${thing(current)}`;
    $("btn-angle-new").textContent = `It\u2019s a different ${thing(current)}`;
    $("angle-strip").innerHTML = current.photos.map((ph, i) => `<span class="shot-thumb"><img src="${ph.thumbUrl || ph.previewUrl}" alt="Photo ${i + 1}"><span class="num">${i + 1}</span></span>`).join("") + `<span class="shot-thumb next" aria-hidden="true">${n}</span>`;
    $("angle-text").textContent = named(current) ? `The new photo joins ${inText(bestOf(current))} and may change that answer.` : "The new photo joins these and counts toward the same answer.";
    $("angle-ideas").textContent = `Most useful next: ${nextPhoto(current)[1]}, then ${nextPhoto(current, 1)[1]}.`;
    $("btn-angle-camera-text").textContent = `Take angle ${n}`;
    $("sheet-angle").showModal();
  }
  $("btn-angle").addEventListener("click", openAngle);
  $("btn-angle-camera").addEventListener("click", () => pickFile("angle-camera"));
  $("btn-angle-gallery").addEventListener("click", () => pickFile("angle-gallery"));
  $("btn-angle-new").addEventListener("click", () => { $("sheet-angle").close(); freshPhoto(); });

  let sheetPhoto = null;
  function openPhotoSheet(ph) {
    const n = current.photos.indexOf(ph), one = current.single && current.single[n];
    sheetPhoto = ph;
    $("photo-title").textContent = current.photos.length > 1 ? `Photo ${n + 1} of this ${thing(current)}` : `This ${thing(current)}\u2019s photo`;
    $("photo-big").src = ph.viewUrl || ph.previewUrl; $("photo-big").alt = `Photo ${n + 1}`;
    const b = one ? C.argmax(one) : -1;
    $("photo-says").textContent = b >= 0 && current.photos.length > 1 ? `On its own, this photo looks most like ${inText(b)}, ${pct(one[b])}.` : "";
    $("btn-photo-split").hidden = current.photos.length < 2;
    $("sheet-photo").showModal();
  }
  $("btn-photo-frame").addEventListener("click", () => { $("sheet-photo").close(); openFrame(sheetPhoto); });
  $("btn-photo-split").addEventListener("click", () => split([sheetPhoto]));
  $("btn-photo-remove").addEventListener("click", () => removePhoto(sheetPhoto));

  // ---------- Framing ----------
  const canvas = $("crop-canvas"), cctx = canvas.getContext("2d"), stage = $("cropper-stage");
  let bmp = null, framed = null, F = null, pinch = null, last = null;
  const pointers = new Map();
  function draw() {
    if (!bmp) return;
    const b = C.frameBox(bmp.width, bmp.height, F);
    F.cx = b.cx; F.cy = b.cy;
    cctx.imageSmoothingQuality = "high";
    cctx.drawImage(bmp, b.x, b.y, b.side, b.side, 0, 0, canvas.width, canvas.height);
  }
  function setZoom(z) { F.zoom = Math.max(1, Math.min(6, z)); $("zoom-slider").value = F.zoom.toFixed(2); draw(); }
  function closeFrame() { if (bmp) bmp.close(); bmp = null; framed = null; pointers.clear(); last = null; pinch = null; }
  async function openFrame(ph) {
    await ph.ready.catch(() => {});
    if (!ph.work || !current || !current.photos.includes(ph)) return;
    closeFrame();
    framed = ph; F = Object.assign({}, ph.frame);
    const n = current.photos.indexOf(ph) + 1, many = current.photos.length > 1;
    const other = many ? "Different plant?" : lastOne() ? "Same as the last plant?" : "";
    $("frame-head").innerHTML = `<div><p class="tag same">${icon("angles")}This plant</p><b>Framing photo ${n}${many ? ` of ${current.photos.length}` : ""}</b></div>${other ? `<button class="btn small" type="button">${esc(other)}</button>` : ""}`;
    const sw = $("frame-head").querySelector("button");
    if (sw) sw.onclick = () => { closeFrame(); if (many) split([ph]); else join(); };
    view("frame"); $("btn-crop-confirm").focus({ preventScroll: true });
    bmp = await createImageBitmap(ph.work);
    setZoom(F.zoom);
  }
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = Array.from(pointers.values());
    last = p.length === 1 ? p[0] : null;
    pinch = p.length === 2 ? { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), z: F.zoom } : null;
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !bmp) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);
    if (pointers.size === 1 && last) {
      const k = Math.min(bmp.width, bmp.height) / F.zoom / Math.max(1, stage.clientWidth);
      F.cx -= ((now.x - last.x) * k) / bmp.width; F.cy -= ((now.y - last.y) * k) / bmp.height; last = now; draw();
    } else if (pinch && pinch.d > 0) {
      const p = Array.from(pointers.values());
      setZoom((pinch.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / pinch.d);
    }
  });
  const up = (e) => { pointers.delete(e.pointerId); pinch = null; last = pointers.size === 1 ? Array.from(pointers.values())[0] : null; };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  $("zoom-slider").addEventListener("input", (e) => { if (bmp) setZoom(parseFloat(e.target.value)); });
  $("btn-crop-cancel").addEventListener("click", () => { closeFrame(); view("result"); });
  $("btn-crop-confirm").addEventListener("click", () => {
    if (!framed || !bmp) return;
    const ph = framed, plant = current, frame = { zoom: F.zoom, cx: F.cx, cy: F.cy };
    closeFrame(); view("result");
    plant.run += 1; plant.result = null; plant.was = null; ph.frame = frame; ph.probs = {};
    ph.ready = engineRoom.ask("reframe", { work: ph.work, frame }).then((got) => setViews(ph, got));
    identify(plant);
  });
  $("btn-shot").addEventListener("click", () => { if (current && !current.busy) openPhotoSheet(current.photos[current.shown || 0] || current.photos[0]); });
  $("btn-adjust").addEventListener("click", () => { if (current) openFrame(current.photos[current.shown || 0] || current.photos[0]); });

  // ---------- The result ----------
  const blazes = (n, wait) => `<div class="blazes ${wait ? "wait" : n < 2 ? "low" : ""}" role="img" aria-label="${wait ? "Working" : `Confidence ${n} of 3`}">${[3, 2, 1].map((i) => `<i class="${!wait && i <= n ? "on" : ""}"></i>`).join("")}</div>`;

  function renderPlant(fresh) {
    const p = current;
    if (!p) return;
    const n = p.photos.length, ph = p.photos[n - 1], busy = p.busy || !p.result;
    p.shown = n - 1;
    renderContext(p);
    $("result-photo").src = ph.viewUrl || ph.previewUrl;
    $("result-photo").alt = n > 1 ? `Photo ${n} of this ${thing(p)}` : "Your photo";
    document.querySelector(".shot").classList.toggle("busy", p.busy);
    $("btn-adjust").hidden = busy; $("btn-shot").setAttribute("aria-label", `${n > 1 ? `Photo ${n}` : "Your photo"}. Options`);
    const most = n >= MAX_ANGLES;
    $("btn-angle-text").textContent = most ? `${MAX_ANGLES} angles` : `Add angle ${n + 1}`;
    $("btn-angle").querySelector("small").textContent = most ? "that\u2019s the most" : `same ${thing(p)}${busy || p.error ? "" : `: ${nextPhoto(p)[0]}`}`;
    $("btn-angle").disabled = most; $("btn-angle").classList.toggle("long", $("btn-angle").querySelector("small").textContent.length > 20);
    $("result-note").hidden = $("result-using").hidden = busy;
    for (const id of ["result-tray", "result-compare", "result-others"]) $(id).hidden = busy;
    if (busy) {
      $("result-main").innerHTML = p.error ? `<div class="answer bare"><div><h2 id="answer-title" tabindex="-1">That didn\u2019t work</h2><p class="note">${esc(p.error)}</p></div></div><div class="answer-row"><button class="btn primary" type="button" id="btn-again">Try again</button></div>`
        : `<div class="answer">${blazes(0, true)}<div><p class="say">${n > 1 ? `Looking at all ${n} photos` : "Looking"}</p><h2 id="answer-title" tabindex="-1">One moment\u2026</h2><p class="note" id="get-ready">${esc(waitText())}</p></div></div>`;
      const again = $("btn-again");
      if (again) again.onclick = () => identify(p);
      live(p.error ? "That didn\u2019t work" : "Looking");
      if (focusLost()) focusTitle();
      return;
    }
    renderAnswer(p, fresh); renderTray(p); renderCompare(p); renderOthers(p);
    // With a name, the comparison comes first. Without one, the guesses do.
    $(named(p) ? "result-compare" : "result-main").after($("result-others"));
    $("result-using").innerHTML = usingHtml(p);
    // On a small screen the whole deadly warning comes before "Same plant as the last one?"
    if (n < 2 && document.documentElement.classList.contains("snug") && $("result-main").querySelector(".warn")) $("result-main").after($("plant-ctx")); else $("split-ask").after($("plant-ctx"));
    if (fresh || focusLost()) focusTitle();
  }

  // The photo gives way until the whole warning and the buttons stand above the bar
  function fitPhoto() {
    const img = $("result-photo"), row = document.querySelector("#result-main .answer-row");
    img.style.height = ""; $("view-result").classList.remove("brief");
    if (!row || $("view-result").hidden || $("plant-bar").hidden) return;
    const top = $("plant-bar").getBoundingClientRect().top, said = $("saved-say"), over = (said && said.textContent ? said : row).getBoundingClientRect().bottom + window.scrollY + 10 - top, h = img.offsetHeight, least = window.innerHeight < 620 ? 44 : window.innerHeight < 720 ? 60 : 96;
    if (over > 0 && h > least) img.style.height = `${Math.max(least, h - over)}px`;
    $("view-result").classList.toggle("brief", over > h - least);
  }
  window.addEventListener("resize", fitPhoto);
  const genusWords = (name) => ((alikeData && alikeData.groups) || []).find((g) => [].concat(g.genus || g.genera || []).includes(name)) || null;
  function renderAnswer(p, fresh) {
    const r = p.result, best = bestOf(p), v = p.chosen != null ? "chosen" : r.verdict, isNamed = named(p), fungus = isFungus(p), maybe = shaky(p), own = isNamed ? species[best].caution : "";
    const count = p.photos.length, hadFocus = (document.activeElement || {}).id, two = p.out.length > 0, stop = v === "genus" && r.held && best != null && r.genus.name === species[best].genus, more = (!isNamed || maybe) && !stop && count < MAX_ANGLES;
    let say = "", name = "", sub = "", n = 0, extra = "", next = "";
    if (v === "other") {
      name = "No plant or mushroom found"; extra = "Adjust the framing so one leaf, flower or cap fills it, or take another photo.";
    } else if (v === "genus") {
      const one = species.find((s) => s.genus === r.genus.name) || {};
      const fam = C.FAMILIES.has(one.family) ? C.familyName(one.family) : "";
      n = 2; say = `Probably this group, ${pct(r.genus.p)}`; name = r.genus.name; sub = fam ? `In the ${species.some((s) => fam.startsWith(`${s.genus} `)) ? fam : fam[0].toLowerCase() + fam.slice(1)}` : "";
      extra = stop ? "Photos can\u2019t tell the species in this group apart." : "Several species in this group look alike.";
    } else if (v === "family") {
      n = 1; say = `Probably this family, ${pct(r.family.p)}`; name = C.familyName(r.family.name); sub = C.FAMILIES.has(r.family.name) ? r.family.name : ""; extra = "The photo isn\u2019t enough to go further.";
    } else if (v === "unsure") {
      n = 1; name = "Not sure yet"; extra = more ? "" : "It may be something this app doesn\u2019t know.";
    } else {
      n = maybe ? 1 : v === "likely" ? 2 : 3; name = maybe ? `Might be ${inText(best)}` : nameOf(best); sub = species[best].common === species[best].sci ? "" : species[best].sci;
      say = v === "chosen" ? "Your choice" : maybe ? `Best guess, ${pct(r.top[0].p)}` : `${v === "strong" ? "Strong match" : "Likely match"}, ${pct(r.top[0].p)}`;
    }
    if (two) { n = Math.min(n, 1); say = "The photos don\u2019t agree"; }
    if (more && v !== "other" && !two) next = `Next, photograph ${nextPhoto(p)[1]}.`;
    const alert = alertOf(p), also = C.toxicRunnerUp(r, isNamed ? best : null, species), rash = C.touchRunnerUp(r, isNamed ? best : null, species), none = v === "other";
    const group = v === "genus" && (genusDeadly(r.genus.name) || Boolean(alikeData && (alikeData.groups || []).some((g) => g.level === "deadly" && [].concat(g.genus || g.genera || []).includes(r.genus.name) && heldGenus(p)))), heldNow = heldGenus(p);
    // With no confident match, still show the worst warning among the guesses
    const risky = isNamed || none || alert || group ? null : r.top.filter((t) => species[t.s].caution && !/^Mild/.test(species[t.s].caution) && t.p >= 0.03).sort((a, b) => rank(species[a.s].caution) - rank(species[b.s].caution))[0];
    let warn = "", twin = false;
    if (group) {
      const words = genusWords(r.genus.name), worst = species.filter((s) => s.genus === r.genus.name && isDeadly(s.i))[0], all = genusDeadly(r.genus.name);
      warn = warnBox("Deadly", all ? `${r.genus.name} can be deadly` : "This could be deadly", `${esc(words ? (words.text.match(/[^.]+\.\s*/g) || [words.text]).slice(0, 2).join("").trim() : worst ? why(worst.i) : "Deadly species look the same in a photo.")} Don\u2019t eat it.${alert && species[alert.s].genus !== r.genus.name ? ` It could also be ${esc(inText(alert.s))}, which can kill.` : ""}`, true);
    } else if (alert && isNamed) {
      // A named, harmless or less harmful answer with a deadly lookalike. Solid red is kept for answers that are deadly themselves.
      const w = /^(Toxic|Touch|Irritant)/.test(own) ? caution(own) : null;
      twin = true;
      warn = `<div class="warn twin"><i data-thumb="${alert.s}">${icon(species[alert.s].kind === "M" ? "cap" : "leaf")}</i><div><p><strong>${icon("alert")}Deadly lookalike</strong>${alert.many ? `Several deadly species are possible, such as ${esc(inText(alert.s))}.` : `Could be ${esc(inText(alert.s))}, which can kill.`} Don\u2019t eat it.</p></div>` +
        (w ? `<p class="own"><b>${esc(BOX[w.level] || w.level)}.</b> <span class="long">${esc(w.text)}</span> ${w.level === "Touch" ? toGuide("rash", "Touched it? Wash now", species[best].sci) : ""}</p>` : "") +
        `<button class="btn small" type="button" id="btn-alert">Compare them</button>${catalog.guide ? toGuide("poison", "<span>Eaten some?</span> <b>What to do now</b>") : '<a class="tel" href="tel:+18002221222">Eaten some? <b>Poison Help 1-800-222-1222</b></a>'}</div>`;
    } else if (alert) {
      warn = warnBox("Deadly", "This could be deadly", `${alert.many ? "Several deadly species are possible, such as" : "One possibility is"} ${esc(inText(alert.s))}. ${esc(why(alert.s))} Don\u2019t eat it, and have an expert check it.`, true);
    } else if (isNamed) warn = warnHtml(own, isDeadly(best), species[best].sci);
    else if (risky) { const l = levelOf(species[risky.s].caution); warn = warnBox(l, l === "Touch" ? "Don\u2019t touch it yet" : "Could be harmful", heldNow && species[risky.s].genus === heldNow ? `${esc((genusWords(heldNow) || {}).text || `Some species of ${heldNow} are harmful.`)}` : `One guess is ${esc(inText(risky.s))}. ${esc(why(risky.s))}`, false, species[risky.s].sci); }
    const unmarked = fungus && !none && !warn;
    const saved = inJournal(p), saveText = p.savedId == null ? "Save" : saved ? `${icon("check")}Saved` : "Save new photos";
    const justNow = saved && p.undoSave, second = isNamed ? '<button class="btn" type="button" id="btn-about">Learn more</button>' : v === "genus" ? '<button class="btn" type="button" id="btn-about">See species</button>' : "";
    $("result-main").innerHTML = `<div class="${fresh ? "arrive" : ""}"><div class="answer ${none ? "bare" : ""}">${none ? "" : blazes(n)}<div>${say ? `<p class="say">${esc(say)}</p>` : ""}<h2 id="answer-title" tabindex="-1">${esc(name)}</h2>${sub ? `<p class="sci${v === "genus" || v === "family" ? " plain" : ""}">${esc(sub)}</p>` : ""}${next ? `<p class="next">${esc(next)}</p>` : ""}</div></div>` +
      warn +
      (also ? `<p class="also">${icon("alert")}It could also be ${esc(inText(also.s))}, which is poisonous.</p>` : "") +
      (rash ? `<p class="also">${icon("alert")}It could also be ${esc(inText(rash.s))}. Don\u2019t touch it.</p>` : "") +
      (p.less && !two ? `<p class="note">${esc(p.less)}</p>` : "") +
      (unmarked ? '<p class="note">No warning on file. That doesn\u2019t mean it\u2019s harmless.</p>' : "") +
      (none ? (alert ? `<div class="answer-row"><button class="btn" type="button" id="btn-alert">About ${esc(inText(alert.s))}</button></div>` : "") : `<div class="answer-row"><button class="btn ${more || saved || two ? "" : "primary"}" type="button" id="btn-save-sighting"${saved ? ' aria-label="Saved. Open it in your journal"' : ""}>${saveText}</button>${justNow ? '<button class="btn" type="button" id="btn-add-note">Add a note</button><button class="btn" type="button" id="btn-unsave">Undo</button>' : second}</div>`) +
      (saved ? `<p class="saved" id="saved-line"><span id="saved-say" role="status">${esc(p.say)}</span>${justNow ? second.replace('class="btn"', 'class="link"') : ""}</p>` : "") + (extra ? `<p class="note">${esc(extra)}</p>` : "") + "</div>";
    fitPhoto();
    if ($("btn-alert")) $("btn-alert").onclick = () => { if (none) { openSpecies(alert.s, false); return; } const b = document.querySelector(`#result-compare .pick[data-s="${alert.s}"]`); if (b) b.click(); const top = $("result-compare").getBoundingClientRect().top + window.scrollY - 64; window.scrollTo({ top, behavior: "smooth" }); };
    if ($("btn-about")) $("btn-about").onclick = () => { if (isNamed) openSpecies(best, false); else { tab("guide", { y: 0 }); showAll(r.genus.name); } };
    if ($("btn-add-note")) $("btn-add-note").onclick = async () => { const s = await findOf(p.savedId); if (s) openEdit(s, "save-note"); };
    if ($("btn-unsave")) $("btn-unsave").onclick = () => p.undoSave();
    $("plant-bar").classList.toggle("unsure", more || two);
    const save = $("btn-save-sighting");
    if (save) save.onclick = async () => { if (inJournal(p)) { const s = await findOf(p.savedId); if (s) openFind(s); } else quickSave(p); };
    lazyThumbs($("result-main"));
    if (hadFocus && focusLost()) { const f = $(hadFocus) || $("btn-save-sighting"); if (f) f.focus({ preventScroll: true }); }
    if (fresh) live([two ? "These look like two different plants" : "", [say, name].filter(Boolean).join(", "), group ? (genusDeadly(r.genus.name) ? `${r.genus.name} can be deadly` : "This could be deadly") : alert ? `${isNamed ? "Deadly lookalike" : "This could be deadly"}: ${inText(alert.s)}` : wordOf(own), also ? `It could also be ${inText(also.s)}, which is poisonous` : "", next].filter(Boolean).join(". "));
  }

  // The photos of this plant, once there is more than one
  function renderTray(p) {
    const n = p.photos.length, box = $("result-tray");
    box.hidden = n < 2;
    if (n < 2) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="tray-head"><h3>This ${thing(p)}</h3><p class="count">${n} photos count toward the answer</p></div><div class="strip">${stripHtml(p, true)}</div>`;
    box.querySelectorAll("[data-photo]").forEach((b) => { b.onclick = () => openPhotoSheet(p.photos[Number(b.dataset.photo)]); });
    const add = box.querySelector("[data-next]");
    if (add) add.onclick = openAngle;
  }

  // Only without a name: beside one, the same species are already in the comparison
  function renderOthers(p) {
    const r = p.result, rest = named(p) || (r.verdict === "other" && !alertOf(p)) ? [] : r.top.filter((t) => t.p >= 0.01).slice(0, 4), box = $("result-others"), g = heldGenus(p);
    box.innerHTML = rest.length ? `<h3>${g ? "Some species in this group" : "Best guesses"}</h3><div class="rows"></div>` : "";
    rest.forEach((t) => box.lastChild.appendChild(speciesRow(species[t.s], g && species[t.s].genus === g ? "" : `<span class="pct">${pct(t.p)}</span>`, () => openSpecies(t.s, true))));
    lazyThumbs(box);
  }

  // ---------- Side by side ----------
  function pairsOf(s) { return (alike.get(species[s].sci.toLowerCase()) || []).map((p) => { const o = bySci.get((p.a.toLowerCase() === species[s].sci.toLowerCase() ? p.b : p.a).toLowerCase()); return o && { pair: p, s: o.i }; }).filter(Boolean); }
  function candidatesFor(p) {
    const r = p.result, best = bestOf(p), isNamed = named(p), out = [], seen = new Set(), g = heldGenus(p), pc = (s, x) => (g && species[s].genus === g ? "" : pct(x)), dead = (x) => (x ? `Deadly, ${x}` : "Deadly");
    const put = (s, tag) => { if (!seen.has(s)) { seen.add(s); out.push({ s, tag, deadly: isDeadly(s) && s !== (isNamed ? best : -1) }); } };
    const share = (s) => { const t = r.top.find((x) => x.s === s); return t && t.p >= 0.01 ? pc(s, t.p) : ""; };
    const alert = alertOf(p), kin = pairsOf(best);
    if (alert) put(alert.s, alert.s === best && !isNamed ? dead(share(best)) : "Deadly lookalike");
    for (const k of kin) if (isDeadly(k.s)) put(k.s, "Deadly lookalike");
    for (const t of r.top) if (isDeadly(t.s) && t.p >= 0.01 && t.s !== best) put(t.s, dead(pc(t.s, t.p)));
    if (isDeadly(best) && !isNamed) put(best, dead(share(best)));
    put(best, isNamed ? "Best match" : share(best));
    for (const t of r.top) if (t.p >= 0.01) put(t.s, pc(t.s, t.p));
    for (const k of kin) put(k.s, "Lookalike");
    return out.slice(0, 9);
  }
  // Deadly twins this app has no class for, so they can never show up as a guess. Returns a warning, or "".
  function unseenTwins(s) {
    const gone = (alikeData && alikeData.missing) || {}, me = species[s].sci.toLowerCase();
    const list = Array.from(new Set((alike.get(me) || []).map((p) => (p.a.toLowerCase() === me ? p.b : p.a)))).filter((sci) => !bySci.get(sci.toLowerCase()) && gone[sci] && levelOf(gone[sci][1]) === "Deadly");
    return list.length ? cardBox("A deadly lookalike this app can\u2019t recognize", list.map((sci) => `${esc(gone[sci][0])}${gone[sci][0] === sci ? "" : ` (<i>${esc(sci)}</i>)`}. ${esc(caution(gone[sci][1]).text)}`).join(" ")) : "";
  }
  const cardBox = (title, body) => `<div class="warn twin text"><div><p><strong>${icon("alert")}${esc(title)}</strong>${body}</p></div></div>`;
  const sosBar = () => `<div class="warn deadly sosbar"><div>${sos("Deadly", true)}</div></div>`;
  function renderCompare(p) {
    const box = $("result-compare"), best = bestOf(p);
    if (best == null || (p.result.verdict === "other" && p.chosen == null)) { box.innerHTML = ""; return; }
    const list = candidatesFor(p);
    if (!list.some((c) => c.s === p.pick)) { p.pick = list[0].s; p.mine = p.photos.length - 1; p.refNo = 0; p.ticks = {}; }
    const risk = list.some((c) => c.deadly), sub = risk ? "Deadly lookalikes come first." : list.length > 1 ? "Pick one to hold against your photo." : "";
    box.innerHTML = `${named(p) ? unseenTwins(best) : ""}<section class="cmp"><h3>Compare side by side</h3>${risk ? sosBar() : ""}${sub ? `<p class="cmp-sub">${sub}</p>` : ""}` +
      `<div class="duo"><figure><button type="button" id="duo-mine"><img alt=""></button><figcaption>Your photo</figcaption><div class="minis" id="duo-mine-more" role="group" aria-label="Your photos"></div></figure><figure><button type="button" id="duo-ref"></button><figcaption><span id="duo-name"></span><small id="duo-credit"></small></figcaption><div class="minis" id="duo-ref-more" role="group" aria-label="Reference photos"></div></figure></div>` +
      `<div class="picks" ${list.length > 1 ? "" : "hidden"} role="group" aria-label="Compare with">${list.map((c) => `<button class="pick ${c.deadly ? "deadly" : ""}" type="button" data-s="${c.s}"><i data-thumb="${c.s}">${icon(species[c.s].kind === "M" ? "cap" : "leaf")}</i>${esc(nameOf(c.s))}<small>${esc(c.tag)}</small></button>`).join("")}</div><div id="tells"></div><button class="link" type="button" id="pick-about"></button></section>`;
    box.querySelectorAll(".pick").forEach((b) => { b.onclick = () => choose(Number(b.dataset.s)); });
    const choose = (s) => { p.pick = s; p.refNo = 0; p.ticks = {}; fillCompare(p); };
    fillCompare(p); lazyThumbs(box);
  }
  // Swipe a photo for the next one of the same set; a tap still counts as a tap
  function swipe(el, go, tap) {
    let from = null;
    el.onpointerdown = (e) => { from = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; el.swiped = false; };
    el.onpointerup = (e) => {
      if (!from) return;
      const d = e.clientX - from.x, far = Math.hypot(d, e.clientY - from.y);
      from = null;
      if (Math.abs(d) > 45) { if (go(d < 0 ? 1 : -1) !== false) el.swiped = true; } else if (tap && far < 10) tap(e);      // browsers can drop the click of a tap that comes right after a swipe
    };
    el.onpointercancel = () => { from = null; };
  }
  function minis(box, list, at, name, go) {
    box.hidden = list.length < 2;
    box.innerHTML = list.length < 2 ? "" : list.map((u, i) => `<button type="button" aria-label="${esc(name)} ${i + 1}" aria-pressed="${i === at}"><img src="${u}" alt=""></button>`).join("");
    box.querySelectorAll("button").forEach((b, i) => { b.onclick = () => go(i); });
  }
  const shortCredit = (c) => `Photo: ${c.replace(/, iNaturalist \d+$/, "").replace(/, (?:some|no|all) rights reserved \(([^)]+)\)/, ", $1").replace(/^\u00a9 ?/, "")}`;
  const refCaption = (q) => `${q.part ? `${cap(q.part)}. ` : ""}${shortCredit(q.credit)}`;
  function fillMine(p) {
    const n = p.photos.length, at = Math.min(p.mine, n - 1), m = $("duo-mine"), go = (i) => { p.mine = (i + n) % n; fillMine(p); };
    m.querySelector("img").src = p.photos[at].viewUrl || p.photos[at].previewUrl;
    m.setAttribute("aria-label", "Your photo. Enlarge");
    swipe(m, (d) => n > 1 && go(at + d));
    m.onclick = (e) => { if (!(m.swiped && e.detail)) openZoom(p.photos.map((ph, i) => ({ url: ph.viewUrl, name: n > 1 ? `Your photo ${i + 1}` : "Your photo", credit: "" })), at); };
    minis($("duo-mine-more"), p.photos.map((ph) => ph.thumbUrl || ph.previewUrl), at, "Your photo", go);
  }
  async function fillCompare(p) {
    const s = p.pick, best = bestOf(p);
    document.querySelectorAll("#result-compare .pick").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.s) === s)));
    fillMine(p);
    $("duo-name").textContent = nameOf(s); $("duo-credit").textContent = "\u00a0";
    renderTells(p, best, s);
    $("pick-about").textContent = `More about ${inText(s)}`;
    $("pick-about").onclick = () => openSpecies(s, s !== best || !named(p));
    const pics = await refs.all(s);
    if (current !== p || p.pick !== s || !$("duo-ref")) return;
    const b = $("duo-ref"), ok = pics.filter((q) => q.url), n = ok.length;
    if (n) {
      const show = (i) => {
        const at = p.refNo = (i + n) % n;
        b.innerHTML = `<img src="${ok[at].url}" alt="${esc(nameOf(s))}${ok[at].part ? `, ${esc(ok[at].part)}` : ""}, reference photo">`; b.setAttribute("aria-label", `${nameOf(s)}, reference photo. Enlarge`);
        $("duo-credit").textContent = refCaption(ok[at]);
        minis($("duo-ref-more"), ok.map((q) => q.url), at, "Reference photo", show);
      };
      swipe(b, (d) => n > 1 && show(p.refNo + d));
      b.onclick = (e) => { if (!(b.swiped && e.detail)) zoomRun(p, s, p.refNo); };
      show(Math.min(p.refNo, n - 1));
    } else {
      const pack = pics.find((q) => q.pack != null);
      $("duo-ref-more").hidden = true; b.onpointerdown = b.onpointerup = null;
      b.innerHTML = `<span class="no-photo">${icon("photos")}${pack ? `This photo isn\u2019t on your phone.<br><u>Get it, ${mb(pack.bytes)}</u>` : "No reference photo yet"}</span>`;
      b.removeAttribute("aria-label");
      $("duo-credit").textContent = pack ? "" : "Check a field guide for this one.";
      b.onclick = pack ? async () => { b.disabled = true; try { await refs.download([pack.pack]); } catch (_e) { toast("Connect to the internet to get that photo."); } b.disabled = false; if (current === p) { fillCompare(p); lazyThumbs($("result-compare")); } } : null;
    }
  }
  // Full screen, one swipe run goes through every species of the comparison, starting at this one
  async function zoomRun(p, s, k) {
    const run = [];
    let at = 0;
    for (const c of candidatesFor(p)) { const ok = (await refs.all(c.s)).filter((q) => q.url); if (c.s === s) at = run.length + k; ok.forEach((q) => run.push(Object.assign({ name: nameOf(c.s), deadly: isDeadly(c.s) }, q))); }
    openZoom(run, at);
  }
  // However the features look, a dangerous species is never ruled out by them
  function cantRuleOut(a, b) {
    const d = [b, a].filter((s) => /^(Deadly|Toxic)/.test(species[s].caution)).sort((x, y) => rank(species[x].caution) - rank(species[y].caution)), t = [b, a].filter((s) => /^Touch/.test(species[s].caution));
    const eat = d.length > 1 && isDeadly(d[0]) === isDeadly(d[1]) ? `Both are ${isDeadly(d[0]) ? "deadly" : "poisonous"}. Don\u2019t eat either.` : d.length ? `This can\u2019t rule out ${inText(d[0])}. Don\u2019t eat it.` : "";
    return [t.length > 1 ? "Don\u2019t touch either." : t.length ? `This can\u2019t rule out ${inText(t[0])}. Don\u2019t touch it.` : "", eat].filter(Boolean).join(" ");
  }
  // How a and b differ: a table to read, or (tap) one whose cells can be marked
  function tellsHtml(a, b, hit, tap) {
    const end = cantRuleOut(a, b), last = `${end ? `<strong>${esc(end)}</strong>` : ""}`;
    if (!hit || !(hit.pair.tells || []).length) {
      const g = groupNote(b);
      return `<div class="tells"><p class="tells-foot">${g ? esc(g.text) : `There\u2019s no written comparison for ${esc(inText(a))} and ${esc(inText(b))} yet. Compare the photos, then check a field guide or ask an expert.`}${last}</p></div>`;
    }
    const flip = hit.pair.a.toLowerCase() !== species[a].sci.toLowerCase();
    const src = (hit.pair.src || []).map((i) => (alikeData.sources || [])[i]).filter(Boolean);
    const cell = (i, side, s, text) => (tap ? `<button type="button" data-i="${i}" data-side="${side}" aria-label="${esc(nameOf(s))}: ${esc(text)}">${esc(text)}</button>` : `<p><span class="sr">${esc(nameOf(s))}: </span>${esc(text)}</p>`);
    return `<div class="tells">${tap ? '<p class="tells-foot hint" id="tells-sum"></p>' : ""}<div class="tells-head"><span>${esc(nameOf(a))}</span><span>${esc(nameOf(b))}</span></div>` +
      hit.pair.tells.map((t, i) => `<div class="tell" role="group" aria-label="${esc(t[0])}"><h4>${esc(cap(t[0]))}</h4>${cell(i, 0, a, flip ? t[2] : t[1])}${cell(i, 1, b, flip ? t[1] : t[2])}</div>`).join("") +
      `${last ? `<p class="tells-foot">${last}</p>` : ""}${src.length ? `<p class="tells-foot src">Source: ${src.map((q) => link(q.url, q.name)).join(", ")}</p>` : ""}</div>`;
  }
  function renderTells(p, best, s) {
    const box = $("tells"), hit = s === best ? null : pairsOf(best).find((k) => k.s === s);
    box.innerHTML = s === best ? "" : tellsHtml(best, s, hit, true);
    if (!box.querySelector("[data-i]")) return;
    const show = () => {
      box.querySelectorAll("[data-i]").forEach((b) => b.setAttribute("aria-pressed", String(p.ticks[b.dataset.i] === Number(b.dataset.side))));
      // No score is shown: a count of matching features would read as a safety test
      const v = Object.values(p.ticks), bad = [[s, 1], [best, 0]].find(([x, side]) => isDeadly(x) && v.includes(side));
      $("tells-sum").className = `tells-foot hint${bad ? " bad" : ""}`;
      $("tells-sum").textContent = bad ? `Treat it as ${inText(bad[0])} until an expert has checked it.` : "Tap what you see. It helps you look, and doesn\u2019t change the app\u2019s answer.";
    };
    box.querySelectorAll("[data-i]").forEach((b) => { b.onclick = () => { const i = b.dataset.i, side = Number(b.dataset.side); if (p.ticks[i] === side) delete p.ticks[i]; else p.ticks[i] = side; show(); }; });
    show();
  }
  const groupNote = (s) => ((alikeData && alikeData.groups) || []).find((g) => [].concat(g.genus || g.genera || []).includes(species[s].genus)) || null;
  const link = (u, t) => (safeLink(u) ? `<a href="${esc(safeLink(u))}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t));

  // ---------- Reference photos ----------
  const refs = (() => {
    let index = null, loading = null;
    const blobs = new Map(), urls = new Map();
    const load = () => loading || (loading = json("./data/refs.json").then((j) => { index = j; return j; }).catch(() => (index = { packs: [], items: {} })));
    const keyOf = (pk) => new URL(`./${pk.file}?b=${pk.bytes}`, location.href).href;     // another size means another version
    const kept = async (url) => ("caches" in window ? (await caches.open(PHOTO_CACHE)).match(url) : null);
    const found = new Set(), seen1 = async (key, look) => { if (found.has(key)) return true; const ok = await look(); if (ok) found.add(key); return ok; };      // a look reads the whole file on an iPhone: once is enough
    const have = (pk) => seen1(keyOf(pk), async () => Boolean(await kept(keyOf(pk))));
    // Written when everything of this version is here, so the next start needn't look at the files at all
    const DONE = new URL("./__photos.json", location.href).href;
    const allHere = async () => { const r = await kept(DONE); return Boolean(r && (await r.text()) === catalog.build_id); };
    // The survival guide's larger files. Their address never changes, so the content hash is stored with them.
    const more = () => (catalog && catalog.guide_more) || [];
    const moreKey = (g) => new URL(`./${g.file}`, location.href).href;
    const haveMore = (g) => seen1(`${moreKey(g)}#${g.hash}`, async () => { const r = await kept(moreKey(g)); return Boolean(r && r.headers.get("X-Hash") === g.hash); });
    // One download per file, however many parts of the app ask for it. It's checked before it's stored.
    const flying = new Map();
    function bring(url, key, bytes, hash, seen) {
      if (flying.has(key)) return flying.get(key);
      const p = (async () => {
        const r = await fetch(url, { cache: "no-store" });
        if (!r.ok) throw new Error("missing");
        const chunks = [], rd = r.body.getReader();
        for (;;) { const { value, done } = await rd.read(); if (done) break; chunks.push(value); if (seen && seen(value.length) === false) { rd.cancel(); return null; } }
        const blob = new Blob(chunks);
        if (blob.size !== bytes) throw new Error("incomplete");
        if (hash && window.crypto && crypto.subtle) {
          const d = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())), (x) => x.toString(16).padStart(2, "0")).join("");
          if (!d.startsWith(hash)) throw new Error("incomplete");
        }
        const stored = async () => (await caches.open(PHOTO_CACHE)).put(key, new Response(blob, { headers: { "Content-Length": String(bytes), "Content-Type": r.headers.get("Content-Type") || "application/octet-stream", "X-Hash": hash || "" } }));
        if ("caches" in window) try { await stored(); } catch (e) { if (seen) throw e; }      // a full phone can still show it now
        return blob;
      })().finally(() => flying.delete(key));
      flying.set(key, p);
      return p;
    }
    const bringPack = (pk, seen) => bring(`./${pk.file}`, keyOf(pk), pk.bytes, (/-([0-9a-f]{8})\.bin$/.exec(pk.file) || [])[1], seen);
    async function pack(n) {
      if (blobs.has(n)) return blobs.get(n);
      const pk = index.packs[n], p = (async () => {
        const hit = await kept(keyOf(pk));
        if (hit) return hit.blob();
        return pk.core && !appComing() ? bringPack(pk) : null;      // the app and its model come first
      })().catch(() => null);
      blobs.set(n, p);
      if (!(await p)) blobs.delete(n);
      return p;
    }
    async function one(s, k) {
      await load();
      const it = (index.items[s] || [])[k];
      if (!it) return null;
      const id = `${s}/${k}`, credit = `${it[3] || "Unknown"}${it[4] && (it[3] || "").includes(it[4]) ? "" : `, ${it[4] || "licence not recorded"}`}${it[5] ? `, iNaturalist ${it[5]}` : ""}`;
      if (!urls.has(id)) {
        const b = await pack(it[0]);
        if (!b) return { pack: it[0], bytes: index.packs[it[0]].bytes, credit };
        if (urls.size > 400) { const [old, u] = urls.entries().next().value; URL.revokeObjectURL(u); urls.delete(old); }
        const head = new Uint8Array(await b.slice(it[1], it[1] + 4).arrayBuffer());
        urls.set(id, URL.createObjectURL(b.slice(it[1], it[1] + it[2], head[0] === 0x52 ? "image/webp" : "image/jpeg")));
      }
      return { url: urls.get(id), credit, part: it[6] || "", who: it[3] || "", lic: it[4] || "", pid: it[5] || 0 };
    }
    return {
      one, load,
      has: (s) => { const it = index && (index.items[s] || [])[0]; return Boolean(it && index.packs[it[0]].core); },      // its first photo comes with the app
      async all(s) { await load(); const out = []; for (let k = 0; k < (index.items[s] || []).length; k++) out.push(await one(s, k)); return out; },
      async state() { await load(); const extra = index.packs.map((p, i) => [p, i]).filter(([p]) => !p.core); let got = 0, bytes = 0, all = 0; for (const [p] of extra) { all += p.bytes; if (await have(p)) { got += 1; bytes += p.bytes; } } return { extra: extra.length, got, bytes, all, core: index.packs.filter((p) => p.core).reduce((a, p) => a + p.n, 0), n: index.packs.reduce((a, p) => a + p.n, 0) }; },
      async download(list, tell) {
        await load();
        const want = [];
        for (const n of list || index.packs.map((_p, i) => i)) if (!(await have(index.packs[n]))) want.push(n);
        const total = want.reduce((a, n) => a + index.packs[n].bytes, 0);
        let done = 0;
        for (const n of want) if (!(await bringPack(index.packs[n], (got) => { done += got; return tell ? tell(done, total) : true; }))) return false;
        return true;
      },
      // The app's own photos and the larger survival files arrive by themselves after the app and model. Files of an older version are cleared out.
      async keep() {
        await load();
        if (!("caches" in window) || await allHere()) return 0;
        const tidy = async () => { if (!index.packs.length) return; const c = await caches.open(PHOTO_CACHE), ok = new Set(index.packs.map(keyOf).concat(more().map(moreKey), DONE)); for (const q of await c.keys()) if (!ok.has(q.url)) await c.delete(q); };
        try {
          if (navigator.onLine) for (const g of more()) if (!(await haveMore(g))) await bring(`./${g.file}?fresh=${g.hash}`, moreKey(g), g.bytes, g.hash, () => true);
          if (navigator.onLine) await this.download(index.packs.map((p, i) => i).filter((i) => index.packs[i].core));
        } catch (e) { if (e && e.name === "QuotaExceededError") await tidy(); throw e; }
        const missing = await this.missing();
        if (!missing) { await tidy(); if (index.packs.length || more().length) await (await caches.open(PHOTO_CACHE)).put(DONE, new Response(catalog.build_id)); }
        return missing;
      },
      async remove() { await load(); const c = await caches.open(PHOTO_CACHE); for (const p of index.packs) if (!p.core) { await c.delete(keyOf(p)); found.delete(keyOf(p)); } blobs.clear(); },
      async missing() { await load(); let n = 0; if ("caches" in window && !(await allHere())) { for (const p of index.packs) if (p.core && !(await have(p))) n += 1; for (const g of more()) if (!(await haveMore(g))) n += 1; } return n; },
    };
  })();
  const seenThumbs = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seenThumbs.unobserve(e.target); thumb(e.target); } }), { rootMargin: "300px" }) : null;
  let lateThumbs = [];                      // wanted before their pack was here
  async function thumb(el) { const r = await refs.one(Number(el.dataset.thumb), 0); if (r && !r.url && appComing()) { lateThumbs = lateThumbs.filter((x) => x.isConnected).concat(el); return; } if (r && r.url) { const i = new Image(); i.alt = ""; i.src = r.url; try { await i.decode(); } catch (_e) { return; } if (el.classList.contains("ph")) { i.className = "ph"; el.replaceWith(i); } else el.appendChild(i); } }
  function lazyThumbs(box) { box.querySelectorAll("[data-thumb]").forEach((el) => (seenThumbs ? seenThumbs.observe(el) : thumb(el))); }

  // list: [{ url, name, credit, part }]
  function openZoom(list, at) {
    if (!list.length) return;
    let i = at || 0;
    const many = list.length > 1, box = $("zoom-scroll");
    const show = () => {
      const q = list[i];
      $("zoom-img").src = q.url; $("zoom-img").alt = `${q.name || "Photo"}${q.part ? `, ${q.part}` : ""}`;
      $("zoom-name").textContent = q.name || "Photo"; $("zoom-at").textContent = `${q.part ? `${cap(q.part)}. ` : ""}${q.deadly ? "Deadly. " : ""}${many ? `${i + 1} of ${list.length}` : "1 photo"}`;
      $("zoom-credit").textContent = q.credit ? shortCredit(q.credit) : ""; box.classList.remove("in");
    };
    const go = (d) => { if (!many) return false; i = (i + d + list.length) % list.length; show(); return true; };
    swipe(box, (d) => !box.classList.contains("in") && go(d), (e) => {
      const r = box.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      if (box.classList.toggle("in")) { box.scrollLeft = fx * box.scrollWidth - r.width / 2; box.scrollTop = fy * box.scrollHeight - r.height / 2; }
    });
    for (const [id, d] of [["zoom-prev", -1], ["zoom-next", 1]]) { $(id).hidden = !many; $(id).onclick = () => go(d); }
    $("zoom-box").onkeydown = (e) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); };
    show(); $("zoom-box").showModal();
  }

  // Deadly in red with a triangle, every other level in plain grey words
  const levelTag = (c) => { const w = wordOf(c); return !w ? "" : w === "Deadly" ? `<small class="lvl deadly">${icon("alert")}Deadly</small>` : `<small class="lvl mild">${esc(w)}</small>`; };
  function speciesRow(it, tail, fn) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "row";
    b.innerHTML = `<span class="ph" data-thumb="${it.i}">${icon(it.kind === "M" ? "cap" : "leaf")}</span><span><b>${esc(it.common)}</b><em>${esc(it.common === it.sci ? C.familyName(it.family) : it.sci)}</em>${levelTag(it.caution)}</span>${tail || ""}`;
    b.onclick = fn;
    return b;
  }

  // ---------- Species page ----------
  const LICENCES = { "CC0": ["CC0 1.0", "publicdomain/zero/1.0/"], "CC-BY": ["CC BY 4.0", "licenses/by/4.0/"], "CC-BY-SA": ["CC BY-SA 4.0", "licenses/by-sa/4.0/"], "CC-BY-NC": ["CC BY-NC 4.0", "licenses/by-nc/4.0/"] };
  // Creative Commons asks for the name, the licence and a way to the photo itself
  function creditHtml(q) {
    const k = LICENCES[q.lic.replace(/ 4\.0$| 1\.0$/, "").replace(/ /g, "-")], who = q.who.replace(/, (?:some|no|all) rights reserved.*$/, "").replace(/^\u00a9 ?/, "") || "Unknown";
    return `${q.part ? `${esc(cap(q.part))}: ` : "Photo: "}${esc(who)}, ${k ? link(`https://creativecommons.org/${k[1]}`, k[0]) : esc(q.lic || "licence not recorded")}${q.pid ? `, ${link(`https://www.inaturalist.org/photos/${q.pid}`, `iNaturalist photo ${q.pid}`)}` : ""}`;
  }
  const shards = new Map();
  let sourcesP = null;
  const sources = () => sourcesP || (sourcesP = json("./data/sources.json").catch(() => []));
  const profile = async (i) => { const k = Math.floor(i / 500); if (!shards.has(k)) shards.set(k, json(`./data/profiles-${k}.json`).catch(() => ({}))); return (await shards.get(k))[i] || null; };
  function rangeHtml(s) {
    if (!range || range.flags[s.i] & 1) return "";
    const a = range.offsets[s.i], b = range.offsets[s.i + 1];
    if (a === b) return "";
    let dots = "";
    for (let i = a; i < b; i++) { const c = range.cell[i], x = c % range.cols, y = range.rows - 1 - Math.floor(c / range.cols), v = Math.max(0.3, Math.min(1, (C.llr(range.q[i]) + 3) / 6)); dots += `<circle class="dot" cx="${x + 0.5}" cy="${(y + 0.5) * 1.35}" r=".46" opacity="${v.toFixed(2)}"/>`; }
    const h = P.on && (P.own || homePlace()), hx = h ? (h.lon - range.lon0) / range.step : 0, hy = h ? range.rows - (h.lat - range.lat0) / range.step : 0;
    return `<section><h3>Where it\u2019s recorded</h3><svg class="range-map" viewBox="0 0 ${range.cols} ${range.rows * 1.35}" role="img" aria-label="Map of North America with the squares where ${esc(s.common)} has been recorded">${outline ? `<path class="land" transform="scale(1 1.35)" d="${esc(outline)}"/>` : ""}${dots}${h ? `<circle class="home" cx="${hx.toFixed(2)}" cy="${(hy * 1.35).toFixed(2)}" r="1.5"/>` : ""}</svg><p class="count">Each dot covers about 100 by 140 miles, from ${plural(range.records[s.i], "record", "records")}. Stronger dots: more often than most species there.${h ? " The ring marks your place." : ""} Source: iNaturalist Open Data.</p></section>`;
  }
  function monthsHtml(s) {
    if (!range || range.flags[s.i] & 3) return "";
    // The table holds each month against all recording that month; times the share of all recording, it is the species' own year
    const all = ((catalog.month_share || MONTH_SHARE)[s.kind === "M" ? "M" : "P"]);
    const v = all.map((w, m) => w * Math.exp(C.llr(range.month[s.i * 12 + m]))), max = Math.max(...v), now = new Date().getMonth(), top = v.map((x, m) => [x, m]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => MONTHS[x[1]]);
    return `<section><h3>When people photograph it</h3><div class="months" role="img" aria-label="Photographed most in ${top.join(", ")}">${v.map((x, m) => `<i class="${m === now ? "now" : ""}" style="height:${Math.max(3, (x / max) * 100).toFixed(0)}%"></i>`).join("")}</div><div class="month-names" aria-hidden="true">${MONTHS.map((m, i) => (i === now ? `<b>${m[0]}</b>` : `<span>${m[0]}</span>`)).join("")}</div><p class="count">This month is highlighted. Source: iNaturalist Open Data.</p></section>`;
  }
  // Two species beside each other, to read before anything is photographed
  async function openPair(a, b) {
    const body = $("pair-body"), hit = pairsOf(a).find((k) => k.s === b), side = (s, k) => `<figure><button type="button" disabled></button><figcaption>${esc(nameOf(s))}<small data-credit="${k}"></small></figcaption></figure>`;
    body.innerHTML = `${isDeadly(a) || isDeadly(b) ? sosBar() : ""}<div class="duo">${side(a, 0)}${side(b, 1)}</div>${tellsHtml(a, b, hit, false)}<div class="pair-links"><button class="link" type="button">More about ${esc(inText(b))}</button></div>`;
    body.querySelector(".pair-links button").onclick = () => { $("sheet-pair").close(); openSpecies(b, false); };
    $("sheet-pair").again = () => openPair(a, b);
    if (!$("sheet-pair").open) $("sheet-pair").showModal();
    $("sheet-pair").scrollTop = 0;
    const figs = body.querySelectorAll("figure > button");
    await Promise.all([a, b].map(async (s, k) => {
      const ok = (await refs.all(s)).filter((q) => q.url), f = figs[k];
      f.innerHTML = ok.length ? `<img src="${ok[0].url}" alt="">` : `<span class="no-photo">${icon("photos")}No photo here</span>`;
      if (!ok.length) return;
      f.disabled = false; f.setAttribute("aria-label", `${nameOf(s)}, photo. Enlarge`); f.onclick = async () => { const run = []; let at = 0; for (const x of [a, b]) { if (x === s) at = run.length; (await refs.all(x)).filter((q) => q.url).forEach((q) => run.push(Object.assign({ name: nameOf(x), deadly: isDeadly(x) }, q))); } openZoom(run, at); };
      body.querySelector(`[data-credit="${k}"]`).textContent = refCaption(ok[0]);
    }));
  }
  async function openSpecies(i, canChoose) {
    const s = species[i], body = $("species-body"), note = `<p class="note"><strong>Never use this page to decide what to eat.</strong> No warning here doesn\u2019t mean it\u2019s harmless.</p>`;
    $("species-title").textContent = s.common; $("species-sci").textContent = s.common === s.sci ? "" : s.sci;
    const where = s.tier === 1 ? "" : s.tier === 3 ? "Recorded nearby in the Northeast" : s.tier === 2 ? "Grown indoors or in gardens" : "Not known from this region in the app\u2019s data";
    const other = s.aliases.filter((a) => a.toLowerCase() !== s.common.toLowerCase()), box = warnHtml(s.caution, true, s.sci), up = !box && s.kind === "M";
    body.innerHTML = `${box}${quietHtml(s.caution)}${up ? note : ""}<div id="sp-photos"></div><div id="sp-lead"></div><div id="sp-alike"></div>` +
      `<details class="credits full"><summary>Full description</summary><div id="sp-text"></div><dl id="sp-facts">${s.family ? `<dt>Family</dt><dd>${esc(C.familyName(s.family))}${C.FAMILIES.has(s.family) ? ` (${esc(s.family)})` : ""}</dd>` : ""}${other.length ? `<dt>Also called</dt><dd>${esc(other.join(", "))}</dd>` : ""}${where ? `<dt>Here</dt><dd>${esc(where)}</dd>` : ""}</dl></details>` +
      `${monthsHtml(s)}${rangeHtml(s)}<div id="sp-guide"></div><div id="sp-kin"></div><div id="sp-credits"></div>${up ? "" : note}`;
    $("btn-use-species").hidden = !canChoose;
    $("btn-use-species").onclick = () => { if (!current || !current.result) return; current.chosen = i; current.pick = null; remember(); $("sheet-species").close(); renderPlant(true); window.scrollTo(0, 0); };
    const sheet = $("sheet-species");
    sheet.dataset.s = i; sheet.again = () => openSpecies(i, canChoose);
    if (!sheet.open) sheet.showModal(); else $("species-title").focus({ preventScroll: true });
    sheet.scrollTop = 0;
    const kinList = species.filter((g) => g.genus === s.genus && g.i !== i), alikes = pairsOf(i).sort((a, b) => isDeadly(b.s) - isDeadly(a.s));
    const rows = (id, title, list, pair) => { if (!list.length) return; $(id).innerHTML = `<section><h3>${esc(title)}</h3><div class="rows small-rows"></div></section>`; const box = $(id).querySelector(".rows"); const few = list.length > 5 ? 4 : list.length, add = (x) => box.appendChild(speciesRow(species[x.s], pair ? icon("next").replace("<svg", '<svg class="go"') : "", () => (pair ? openPair(i, x.s) : openSpecies(x.s, false)))); list.slice(0, few).forEach(add);
      if (few < list.length) { const m = document.createElement("button"); m.className = "link"; m.type = "button"; m.textContent = `Show all ${list.length}`; m.onclick = () => { m.remove(); list.slice(few).forEach(add); lazyThumbs(box); }; box.after(m); }
      lazyThumbs(box); };
    rows("sp-alike", "Easily confused with", alikes, true);
    rows("sp-kin", `Other ${s.genus} species in this app`, kinList.slice(0, 5).map((g) => ({ s: g.i })));
    if (kinList.length > 5) { const b = document.createElement("button"); b.className = "link"; b.type = "button"; b.textContent = `See all ${kinList.length + 1} ${s.genus} species`; b.onclick = () => { const from = spot(); sheet.close(); tab("guide", { from, y: 0 }); showAll(s.genus); }; $("sp-kin").appendChild(b); }
    guideLinks(s);
    const still = () => sheet.dataset.s === String(i) && $("sp-photos");
    const [pics, prof, src] = await Promise.all([refs.all(i), profile(i), sources()]);
    if (!still()) return;
    const shown = pics.filter((q) => q.url);
    if (shown.length) {
      $("sp-photos").innerHTML = `<div class="gallery ${shown.length > 1 ? "many" : ""}">${shown.map((q, k) => `<button type="button" aria-label="Photo ${k + 1}. Enlarge"><img src="${q.url}" alt="${esc(s.common)}${q.part ? `, ${esc(q.part)}` : ""}">${q.part ? `<span class="part" aria-hidden="true">${esc(cap(q.part))}</span>` : ""}</button>`).join("")}</div>`;
      $("sp-photos").querySelectorAll("button").forEach((b, k) => { b.onclick = () => openZoom(shown.map((q) => Object.assign({ name: s.common }, q)), k); });
    }
    const credits = shown.map((q) => creditHtml(q));
    if (credits.length) credits.push("Photos cropped and made smaller.");
    const showCredits = () => { if (credits.length) $("sp-credits").innerHTML = `<details class="credits"><summary>Photo and text credits</summary>${credits.map((c) => `<p class="credit">${c}</p>`).join("")}</details>`; };
    showCredits();
    if (!prof) return;
    const used = [], ref = (n) => { if (!src[n]) return ""; let k = used.indexOf(n); if (k < 0) k = used.push(n) - 1; return `<sup aria-label="source ${k + 1}">${k + 1}</sup>`; };
    const top = (prof.t || []).find((t) => /tell it apart/i.test(t[0])) || (prof.t || [])[0], heads = new Set((prof.t || []).map((t) => t[0].toLowerCase()));
    $("sp-facts").insertAdjacentHTML("beforeend", (prof.f || []).filter((f) => !heads.has(String(f[0]).toLowerCase())).map((f) => `<dt>${esc(f[0])}</dt><dd>${esc(f[1])}${ref(f[2])}</dd>`).join(""));
    if (top) $("sp-lead").innerHTML = `<section><h3>${esc(top[0])}</h3><p>${esc(top[1])}</p></section>`;
    $("sp-text").innerHTML = (prof.t || []).filter((t) => t !== top).map((t) => `<section><h3>${esc(t[0])}</h3><p>${esc(t[1])}</p></section>`).join("");
    const article = (q, u) => (prof.w && /wikipedia/i.test(q.name) ? prof.w[1] : u);      // the exact version of the article, not Wikipedia's front page
    used.forEach((n, k) => credits.push(`${k + 1}. ${link(article(src[n], src[n].url), src[n].name)} (${link(src[n].licence_url, src[n].licence)})`));
    const pages = new Map();      // one line for each page the text came from, not one for each paragraph
    for (const t of prof.t || []) if (src[t[2]]) pages.set(t[3] || src[t[2]].url, src[t[2]]);
    for (const [u, q] of pages) credits.push(/wikipedia/i.test(q.name) ? `Text: \u201c${esc(prof.w ? prof.w[0] : s.sci)}\u201d, ${link(u, "Wikipedia contributors, this version")}, ${link(q.licence_url, q.licence)}. Shortened and rearranged; some sentences left out.` : `Text: ${link(u, q.name)}, ${link(q.licence_url, q.licence)}. Shortened by this app.`);
    showCredits();
  }
  // Sheets and the photo viewer also close when they're pulled down from their top
  function pull(d) {
    const zoom = d.id === "zoom-box";
    let s = null;
    const may = (el) => { if (el.closest("input[type=range], textarea, select") || (zoom && $("zoom-scroll").classList.contains("in"))) return false; for (let n = el; n && n !== d.parentElement; n = n.parentElement) if (n.scrollTop > 0) return false; return true; };
    const drop = () => { d.style.transform = ""; d.style.transition = ""; };
    d.addEventListener("touchstart", (e) => { const t = e.touches[0]; s = e.touches.length === 1 && may(e.target) ? { x: t.clientX, y: t.clientY, on: false, at: performance.now(), dy: 0 } : (s && s.on && drop(), null); }, { passive: true });
    d.addEventListener("touchmove", (e) => {
      if (!s) return;
      const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
      if (!s.on) { if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return; if (dy <= 0 || Math.abs(dx) > dy) { s = null; return; } s.on = true; d.style.transition = "none"; }
      if (e.cancelable) e.preventDefault();
      s.dy = Math.max(0, dy); d.style.transform = `translateY(${s.dy}px)`;
    }, { passive: false });
    const end = () => {
      if (!s || !s.on) { s = null; return; }
      const fast = s.dy / Math.max(1, performance.now() - s.at) > 0.6, go = s.dy > 110 || (fast && s.dy > 45);
      s = null; d.style.transition = "transform .18s ease-out";
      if (!go) { d.style.transform = ""; setTimeout(drop, 200); return; }
      d.style.transform = "translateY(100%)"; setTimeout(() => { d.close(); drop(); }, 170);
    };
    d.addEventListener("touchend", end); d.addEventListener("touchcancel", end);
  }
  document.querySelectorAll("dialog").forEach((d) => {
    d.addEventListener("click", (e) => {
      // The Emergency button stays bright above every sheet, and a tap on it works at once
      const b = $("btn-field").getBoundingClientRect(), box = d.getBoundingClientRect();
      if (e.target === d && b.width && e.clientY < box.top && e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom) { $("btn-field").click(); return; }
      if (e.target === d || e.target.closest("[data-close]")) d.close();
    });
    pull(d);
    // Which sheets are open, top one last, for the back gesture
    d.showModal = () => { HTMLDialogElement.prototype.showModal.call(d); sheets.push(d); marked(); };
    const gone = () => { if (sheets.includes(d)) sheets.splice(sheets.indexOf(d), 1); };
    d.close = () => { HTMLDialogElement.prototype.close.call(d); gone(); };
    d.addEventListener("close", () => { gone(); if (focusLost()) focusTitle(); });
  });

  // ---------- Field guide ----------
  const only = { ne: true, deadly: false, warned: false, home: false };
  let kind = "", shown = [], count = 0, timer = null, list = false;      // list: A to Z instead of this month
  function prepareGuide() {
    if (guideReady || !species.length) return;
    guideReady = true;
    const by = new Intl.Collator(undefined, { sensitivity: "base" });
    guide = species.filter((s) => !/ (x|\u00d7|spp\.)$/.test(s.sci)).sort((a, b) => by.compare(a.common, b.common));
    for (const g of guide) {
      g.key = C.searchKey([g.common, g.sci, ...g.aliases, g.family]);
    }
    // One name can mean two species: the more dangerous one counts. A common name goes before another species' second name.
    const put = (n, g) => { const k = C.plain(n), was = byName.get(k); if (k && (!was || rank(g.caution) < rank(was.caution))) byName.set(k, g); };
    for (const g of guide) { put(g.common, g); put(g.sci, g); }
    const first = new Set(byName.keys());
    for (const g of guide) for (const a of g.aliases) if (!first.has(C.plain(a))) put(a, g);
    document.querySelector('[data-filter="home"]').hidden = !guide.some((g) => g.tier === 2);
    only.ne = guide.some((g) => g.tier === 1);
    document.querySelector('[data-filter="ne"]').hidden = !only.ne;
    document.querySelector('[data-filter="ne"]').textContent = `${catalog.region_name || "Northeast"} only`;
  }
  async function openGuide() { prepareGuide(); await refs.load(); if (!$("guide-list").children.length) renderGuide(); }
  function showAll(q) { for (const k of Object.keys(only)) only[k] = false; kind = ""; list = true; if (q != null) $("guide-search").value = q; renderGuide(); }
  // What people record most around here in this month: every species' own records, by place and by month. Only those with a photo.
  function thisMonth() {
    if (!range) return [];
    const at = P.on && (P.own || homePlace()), cells = at ? C.around(range, at.lat, at.lon) : [], m = new Date().getMonth();
    return guide.filter((g) => g.tier === 1 && (!kind || g.kind === kind) && refs.has(g.i)).map((g) => [C.hereNow(range, g.i, cells, m), g]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).slice(0, GRID).map((x) => x[1]);
  }
  function speciesCard(it) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "card";
    b.innerHTML = `<span class="ph" data-thumb="${it.i}">${icon(it.kind === "M" ? "cap" : "leaf")}</span><b>${esc(it.common)}</b>${levelTag(it.caution)}`;
    b.onclick = () => openSpecies(it.i, false);
    return b;
  }
  const passes = (i) => (!kind || i.kind === kind) && (!only.ne || i.tier === 1) && (!only.home || i.tier === 2) && (!only.deadly || isDeadly(i.i)) && (!only.warned || Boolean(wordOf(i.caution)));
  function renderGuide() {
    prepareGuide();
    document.querySelectorAll("#guide-kinds button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === kind)));
    document.querySelectorAll("#guide-filters button").forEach((b) => b.setAttribute("aria-pressed", String(only[b.dataset.filter])));
    const query = $("guide-search").value.trim(), month = !query && !list && !only.deadly && !only.warned && !only.home ? thisMonth() : [], box = $("guide-list"), at = P.on && (P.own ? "near you" : homePlace() ? `in ${homePlace().name}` : "");
    box.innerHTML = ""; box.className = month.length ? "cards" : "rows"; count = 0;
    $("btn-guide-view").textContent = month.length ? "A to Z" : "This month"; $("btn-guide-view").hidden = !month.length && !range;
    if (month.length) {
      shown = [];
      $("guide-title").textContent = "Often recorded here this month";
      $("guide-count").textContent = `${MONTHS[new Date().getMonth()]}, ${at || `in ${catalog.region_name || "the Northeast"}`}`;
      $("btn-guide-all").hidden = $("btn-guide-more").hidden = true;
      month.forEach((g) => box.appendChild(speciesCard(g))); lazyThumbs(box);
      return;
    }
    const all = C.findByName(guide, query);
    shown = all.filter(passes);
    $("guide-title").textContent = query ? "Search" : only.deadly ? "Deadly species" : only.warned ? "Species with a warning" : only.home ? "House and garden" : "A to Z";
    $("guide-count").textContent = shown.length ? `${shown.length.toLocaleString()} species` : all.length ? "Nothing matches here." : "Nothing matches that name.";
    $("btn-guide-all").hidden = Boolean(shown.length) || !all.length;
    $("btn-guide-all").textContent = `Look in all species (${all.length.toLocaleString()})`;
    moreGuide();
  }
  const guideTop = () => { if (here() === "guide") window.scrollTo(0, 0); };
  $("btn-guide-view").addEventListener("click", () => { list = $("btn-guide-view").textContent === "A to Z"; if (!list) { $("guide-search").value = ""; only.deadly = only.warned = only.home = false; only.ne = guide.some((g) => g.tier === 1); } renderGuide(); guideTop(); });
  $("btn-guide-all").addEventListener("click", () => { showAll(); $("guide-search").focus(); });
  function moreGuide() {
    const f = document.createDocumentFragment();
    shown.slice(count, count + PAGE).forEach((i) => f.appendChild(speciesRow(i, "", () => openSpecies(i.i, false))));
    lazyThumbs(f);
    count += PAGE; $("guide-list").appendChild(f);
    $("btn-guide-more").hidden = count >= shown.length;
  }
  $("btn-guide-more").addEventListener("click", moreGuide);
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { if (es[0].isIntersecting && guideReady && count < shown.length) moreGuide(); }, { rootMargin: "600px" }).observe($("btn-guide-more"));
  $("guide-search").addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { renderGuide(); guideTop(); }, 90); });
  $("guide-kinds").addEventListener("click", (e) => { if (e.target.dataset.kind != null) { kind = e.target.dataset.kind; renderGuide(); } });
  // Filters add up. Only the two that can't both hold switch each other off.
  $("guide-filters").addEventListener("click", (e) => {
    const f = e.target.dataset.filter, not = { ne: "home", home: "ne", deadly: "warned", warned: "deadly" };
    if (!f) return;
    only[f] = !only[f];
    if (only[f]) only[not[f]] = false;
    if (f === "ne") list = true;
    renderGuide();
  });

  // ---------- Journal storage (unchanged since v3, so old finds keep working) ----------
  function database(name, storeName, options) {
    let dbp = null;
    const open = () => {
      if (!dbp) {
        dbp = new Promise((ok, no) => {
          const r = indexedDB.open(name, 1);
          r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(storeName)) r.result.createObjectStore(storeName, options); };
          r.onsuccess = () => { const d = r.result; d.onclose = () => { dbp = null; }; d.onversionchange = () => { dbp = null; d.close(); }; ok(d); };
          r.onerror = () => no(r.error);
          r.onblocked = () => no(new Error("the journal is open in another tab"));
        });
        dbp.catch(() => { dbp = null; });
      }
      return dbp;
    };
    return async function run(mode, fn, again) {
      const d = await open();
      let t;
      // A phone can drop the connection while the app is in the background: open it again, once
      try { t = d.transaction(storeName, mode); } catch (e) { if (again || e.name !== "InvalidStateError") throw e; dbp = null; return run(mode, fn, true); }
      return new Promise((ok, no) => { const r = fn(t.objectStore(storeName)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error("storage is full")); });
    };
  }
  const journal = database(DB_NAME, DB_STORE, { keyPath: "id", autoIncrement: true });
  const tx = (mode, fn) => { if (mode === "readwrite") ready = null; return journal(mode, fn); };      // a copy waiting to be shared would be out of date
  const lost = (e) => Boolean(e) && (/^(UnknownError|InvalidStateError)$/.test(e.name) || /connection|server lost/i.test(e.message || ""));
  const notSaved = (e) => (lost(e) ? "Not saved. The phone lost the connection to your journal. Copy your note, close the app fully and open it again. If this plant isn\u2019t waiting there, take its photo again." : `Not saved: ${String((e && e.message) || "storage is unavailable").replace(/\.$/, "")}.`);
  // iOS can lose the database while the app sleeps, and then only a reload brings it back. Find out before the next photo is taken.
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || midway()) return;
    try { await journal("readonly", (s) => s.count()); } catch (e) { if (lost(e) && !midway() && Date.now() - Number(store.get("tiny_nature_reload") || 0) > 6e4) { store.set("tiny_nature_reload", String(Date.now())); location.reload(); } }
  });
  const draftsTx = database("tiny-nature-drafts", "plants", { keyPath: "key" });
  // The newest few with a photo, read one at a time: the whole journal with its photos can be large
  const newest = (n) => { const out = []; return tx("readonly", (s) => { s.openCursor(null, "prev").onsuccess = (e) => { const c = e.target.result; if (!c) return; if (safePhoto(c.value.thumbUrl)) out.push(c.value); if (out.length < n) c.continue(); }; return null; }).then(() => out.sort((a, b) => b.timestamp - a.timestamp)); };
  const allFinds = async () => (await tx("readonly", (s) => s.getAll())).sort((a, b) => b.timestamp - a.timestamp);
  const findName = (s) => (s.uncertain && !s.confirmed && !/\((genus|family)\)$| family$/.test(s.common_name) ? `Maybe ${s.common_name}` : cap(s.common_name));

  // What to warn about for a saved find: the text saved with it or today's text for that species, whichever is worse
  const findCaution = (s) => { const now = bySci.get(String(s.scientific_name || "").toLowerCase()); return worse(s.caution || "", now ? now.caution : ""); };
  const findLevel = (s) => { const c = findCaution(s), l = levelOf(c); return l === "Deadly" ? l : s.alert ? `Deadly lookalike: ${caution(s.alert).text}` : l === "Lookalike" ? "" : wordOf(c); };
  const findOf = async (id) => (await allFinds()).find((s) => s.id === id) || null;
  const dayOf = (s, long) => new Date(s.timestamp).toLocaleDateString(undefined, { month: long ? "long" : "short", day: "numeric", year: "numeric" });

  function findCard(s) {
    const b = document.createElement("button"), ph = safePhoto(s.thumbUrl), lvl = findLevel(s), word = /^Deadly/.test(lvl) ? lvl.split(":")[0] : lvl, n = Array.isArray(s.angles) ? s.angles.length : 0;
    b.type = "button"; b.className = "card"; b.dataset.find = s.id;
    b.innerHTML = `<span class="ph">${ph ? `<img src="${ph}" alt="">` : icon("leaf")}${n > 1 ? `<span class="num">${n}<span class="sr"> photos</span></span>` : ""}</span><b>${esc(findName(s))}</b>${word ? `<small class="lvl ${/^Deadly/.test(word) ? "deadly" : "mild"}">${/^Deadly/.test(word) ? icon("alert") : ""}${esc(word)}</small>` : ""}<small>${esc(dayOf(s))}${s.confirmed ? ", checked" : ""}</small>`;
    b.onclick = () => openFind(s);
    return b;
  }
  async function renderJournal() {
    const box = $("sightings-list");
    try {
      const items = await allFinds();
      nudge(items); renderUnsaved();
      $("journal-count").textContent = items.length ? plural(items.length, "find", "finds") : "";
      box.innerHTML = ""; box.className = items.length ? "cards" : "";
      if (!items.length) {
        box.innerHTML = `<div class="empty"><h2>Your journal is empty</h2><p>Photograph something, then tap Save. Its photo, name, date and place stay here.</p><button class="btn primary" type="button">Identify something</button></div>`;
        box.querySelector("button").onclick = () => tab("identify");
      }
      items.forEach((s) => box.appendChild(findCard(s)));
    } catch (e) { box.innerHTML = `<p class="error">The journal couldn\u2019t be opened. ${esc(e && e.message)}</p>`; }
  }
  async function renderRecent() {
    try {
      const items = await newest(8), strip = $("recent-strip");
      $("recent").hidden = !items.length; strip.innerHTML = "";
      items.forEach((s) => { const b = document.createElement("button"); b.type = "button"; b.innerHTML = `<img src="${safePhoto(s.thumbUrl)}" alt="">${esc(findName(s))}${/^Deadly/.test(findLevel(s)) ? `<span class="lvl">${s.alert && findLevel(s) !== "Deadly" ? "Deadly lookalike" : "Deadly"}</span>` : ""}`; b.onclick = () => openFind(s); strip.appendChild(b); });
    } catch (_e) { $("recent").hidden = true; }
  }

  // ---------- Save / edit ----------
  const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  let editing = null, gps = null;
  const numbers = (g) => `${g.lat.toFixed(4)}, ${g.lng.toFixed(4)}`;
  // "near Mt Washington, NH" from the map's own place names, or "" off the map
  async function placeWords(g) { try { const m = await mapFiles(); return m.L && window.TinyMap.near ? window.TinyMap.near(m, g.lat, g.lng) : ""; } catch (_e) { return ""; } }

  // One tap saves the name, the date and, once that's allowed, the place. Notes come after.
  async function recordOf(plant, old) {
    const r = plant.result, g = heldGenus(plant), s = species[bestOf(plant)], t = r.top.find((x) => x.s === s.i), angles = await Promise.all(plant.photos.map((p) => dataUrl(p.thumb)));
    const now = { common_name: ["genus", "family"].includes(r.verdict) && plant.chosen == null ? titleOf(plant) : s.common, scientific_name: g || s.sci, genus: s.genus, category: s.kind === "M" ? "Mushroom" : "Plant", probability: g ? r.genus.p : t ? t.p : 0, uncertain: !named(plant) || shaky(plant),
      guesses: r.top.slice(0, 3).filter((x) => !g || species[x.s].genus !== g).map((x) => ({ common: nameOf(x.s), sci: species[x.s].sci, prob: Number(x.p.toFixed(3)) })), caution: s.caution, thumbUrl: angles[0] || "", angles, timestamp: Date.now(), note: "", confirmed: false, gps: null };
    const a = alertOf(plant), ph = photoPlace(plant);
    if (a) now.alert = `Deadly: ${inText(a.s)}`; else if (r.verdict === "genus" && plant.chosen == null && (g || !isDeadly(s.i)) && genusDeadly(r.genus.name)) now.alert = `Deadly: others in ${r.genus.name}`;
    if (ph) now.gps = { lat: ph.lat, lng: ph.lon }; else if (plant.spot) now.gps = plant.spot;
    if (!old) return now;
    // more photos for a find that is already there: its name, note and place stay the person's own
    const rec = Object.assign({}, old, { probability: now.probability, guesses: now.guesses, thumbUrl: now.thumbUrl, angles, gps: old.gps || now.gps });
    if (now.alert) rec.alert = now.alert; else if (isDeadly(s.i) && !/^Deadly/.test(findCaution(old))) rec.alert = `Deadly: ${inText(s.i)}`;
    return rec;
  }
  const again = () => { if (current && current.result && !current.busy && !$("view-result").hidden) renderAnswer(current); };
  async function quickSave(p) {
    if (p.saving) return;
    p.saving = true;
    const before = { id: p.savedId, sig: p.savedSig };
    try {
      const old = p.savedId == null ? null : await findOf(p.savedId), rec = await recordOf(p, old);
      rec.level = levelOf(findCaution(rec));
      const id = await tx("readwrite", (s) => s.put(rec));
      p.savedId = id; p.savedSig = sigOf(p); ys.journal = 0;
      p.say = rec.gps ? "With its place." : "";
      p.undoSave = async () => {
        try { await tx("readwrite", (s) => (old ? s.put(old) : s.delete(id))); } catch (err) { toast(notSaved(err)); return; }
        p.savedId = old ? before.id : null; p.savedSig = old ? before.sig : ""; p.undoSave = null; p.say = "";
        remember(); again(); refreshFinds(); live("Not saved");
      };
      remember(); again(); refreshFinds(); live("Saved to your journal");
      const here_ = p.photos.some((ph) => ph.camera && Date.now() - (ph.at || 0) < 18e5);      // only then is the phone still where the plant is
      if (!rec.gps && !old && here_) { if (spots.on) addSpot(p, id); else if (!spots.asked) askSpot(p, id); }
    } catch (err) { toast(notSaved(err).replace("Copy your note, close", "Close"), "", null, 0); } finally { p.saving = false; }
  }
  const sayOn = (p, text) => { p.say = text; if (p === current && $("saved-say")) { $("saved-say").textContent = text; fitPhoto(); } };
  function addSpot(p, id) {
    sayOn(p, "Finding the place\u2026");
    locate(async (c) => {
      const g = { lat: c.latitude, lng: c.longitude }, s = await findOf(id);
      useHere(g.lat, g.lng); p.spot = g;
      if (!s || s.gps) return;
      await tx("readwrite", (t) => t.put(Object.assign({}, s, { gps: g })));
      const w = await placeWords(g);
      sayOn(p, w ? `Place added, ${w}.` : "Place added."); refreshFinds();
    }, (m) => { if (!/^Finding/.test(m)) sayOn(p, `Saved without a place. ${m}`); });
  }
  let askFor = null;
  function askSpot(p, id) { askFor = [p, id]; $("sheet-where").showModal(); }
  $("btn-where-yes").addEventListener("click", () => { spots.set(true); $("sheet-where").close(); if (askFor) addSpot(...askFor); });
  $("btn-where-no").addEventListener("click", () => { spots.set(false); $("sheet-where").close(); });

  // ---------- One find ----------
  async function openFind(s) {
    const body = $("find-body"), thumbs = (Array.isArray(s.angles) && s.angles.length ? s.angles : [s.thumbUrl]).map(safePhoto).filter(Boolean), known = bySci.get(String(s.scientific_name || "").toLowerCase()), lvl = findLevel(s), like = s.alert && lvl !== "Deadly";
    const own = known && known.common.toLowerCase() === String(s.common_name).toLowerCase();
    $("find-title").textContent = findName(s); $("find-sci").textContent = own || !known ? s.scientific_name || "" : `Saved as ${known.common}`;
    const warn = like ? `<div class="warn twin text"><div><p><strong>${icon("alert")}Deadly lookalike</strong>${/^others in /.test(caution(s.alert).text) ? `Some ${esc(caution(s.alert).text.replace(/^others in /, ""))} species can kill.` : `The photo${thumbs.length > 1 ? "s" : ""} could also be ${esc(caution(s.alert).text)}, which can kill.`} Don\u2019t eat it.</p></div>${toGuide("poison", "<span>Eaten some?</span> <b>What to do now</b>")}</div>` : warnHtml(findCaution(s), true, s.scientific_name);
    body.innerHTML = `${thumbs.length ? `<div class="gallery ${thumbs.length > 1 ? "many" : ""}">${thumbs.map((t, i) => `<button type="button" aria-label="Photo ${i + 1}. Enlarge"><img src="${t}" alt="${esc(findName(s))}"></button>`).join("")}</div>` : ""}${warn}` +
      `<dl class="find-facts"><dt>Found</dt><dd>${esc(dayOf(s, true))}</dd><dt>Place</dt><dd id="find-place">${s.gps ? esc(numbers(s.gps)) : "Not noted"}</dd>${s.confirmed ? "<dt>Checked</dt><dd>With a field guide or an expert</dd>" : ""}${s.note ? `<dt>Note</dt><dd class="find-note">${esc(s.note)}</dd>` : ""}</dl>` +
      `<div class="actions">${s.gps ? `<button id="btn-find-map" type="button">${icon("map")}Show on map</button>` : ""}${known ? `<button id="btn-find-about" type="button">${icon(known.kind === "M" ? "cap" : "leaf")}About ${esc(inText(known.i))}</button>` : ""}<button id="btn-find-edit" type="button">${icon("edit")}Edit${s.note ? "" : " or add a note"}</button><button id="btn-find-delete" class="danger" type="button">${icon("trash")}Delete</button></div>`;
    body.querySelectorAll(".gallery button").forEach((b, k) => { b.onclick = () => openZoom(thumbs.map((url) => ({ url, name: findName(s), credit: "" })), k); });
    const on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
    on("btn-find-map", () => showOnMap(s)); on("btn-find-about", () => openSpecies(known.i, false)); on("btn-find-edit", () => openEdit(s)); on("btn-find-delete", () => removeFind(s));
    const sheet = $("sheet-find");
    sheet.again = async () => { const now = await findOf(s.id); if (now) openFind(now); };
    sheet.dataset.id = s.id;
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    if (!s.gps) return;
    const w = await placeWords(s.gps);
    if (w && $("find-place") && sheet.dataset.id === String(s.id)) $("find-place").innerHTML = `${esc(cap(w))}<small>${esc(numbers(s.gps))}</small>`;
  }
  async function removeFind(old) {
    try { await tx("readwrite", (s) => s.delete(old.id)); } catch (err) { toast(notSaved(err)); return; }
    const had = inHand().filter((p) => p.savedId === old.id), after = () => { remember(); refreshFinds(); again(); };
    had.forEach((p) => { p.savedId = null; p.undoSave = null; p.say = ""; });
    $("sheet-find").close(); after();
    toast(`${findName(old)} deleted.`, "Undo", async () => { await tx("readwrite", (s) => s.put(old)); had.forEach((p) => { p.savedId = old.id; }); after(); }, 10000);
  }

  async function showGps() {
    const g = gps;
    $("gps-status").textContent = g ? numbers(g) : "";
    $("btn-gps-text").textContent = g ? "Remove the place" : "Add where I am now";
    const w = g && await placeWords(g);
    if (w && g === gps) $("gps-status").textContent = `${cap(w)} (${numbers(g)})`;
  }
  function openEdit(s, at) {
    prepareGuide();
    editing = s; gps = s.gps || null;
    $("save-name").value = cap(s.common_name);
    $("save-confirmed").checked = Boolean(s.confirmed);
    $("save-note").value = s.note || "";
    showGps(); $("save-error").textContent = "";
    $("sheet-save").showModal(); $("sheet-save").scrollTop = 0;
    if (at) $(at).focus();
  }
  $("save-name").addEventListener("input", (e) => {
    const q = e.target.value.trim();
    $("species-names").innerHTML = q.length < 2 ? "" : C.findByName(guide, q).slice(0, 12).map((g) => `<option value="${esc(g.common)}">${esc(g.sci)}</option>`).join("");
  });
  $("btn-gps-tag").addEventListener("click", () => { if (gps) { gps = null; showGps(); return; } locate((c) => { gps = { lat: c.latitude, lng: c.longitude }; showGps(); }, (m) => { $("gps-status").textContent = m; }); });
  $("save-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("save-name").value.trim();
    if (!name) { $("save-error").textContent = "Enter a name first."; return; }
    const button = $("btn-confirm-save"), base = editing;
    if (button.disabled) return;      // a second tap while the first is being saved
    button.disabled = true;
    let rec;
    try {
      rec = Object.assign({}, base, { note: $("save-note").value.trim(), gps, confirmed: $("save-confirmed").checked });
      if (name.toLowerCase() !== String(base.common_name).toLowerCase()) {
        // A name of the person's own keeps the species the app gave, and with it the warning
        const hit = byName.get(C.plain(name)), was = findCaution(base);
        if (hit) Object.assign(rec, { common_name: hit.common, scientific_name: hit.sci, genus: hit.genus, category: hit.kind === "M" ? "Mushroom" : "Plant", caution: hit.caution, uncertain: false, probability: null });
        else Object.assign(rec, { common_name: name, uncertain: false });
        if (hit && /^Deadly/.test(was) && !/^Deadly/.test(hit.caution) && !rec.alert) { const o = bySci.get(String(base.scientific_name).toLowerCase()); rec.alert = `Deadly: ${o ? inText(o.i) : base.common_name}`; }
      }
      rec.level = levelOf(findCaution(rec));
      await tx("readwrite", (s) => s.put(rec));
    } catch (err) { $("save-error").textContent = notSaved(err); return; } finally { button.disabled = false; }
    $("sheet-save").close();
    const p = inHand().find((x) => x.savedId === rec.id);
    if (p) { p.undoSave = null; p.say = rec.note ? "Your note is saved." : "Changes saved."; }
    again(); refreshFinds();
    if ($("sheet-find").open) openFind(rec);
  });
  function refreshFinds() { if (!$("tab-journal").hidden) renderJournal(); if (!$("view-start").hidden) { renderRecent(); renderUnsaved(); } if (map && !$("tab-map").hidden) showFinds(); }

  // ---------- Map ----------
  let map = null, mapP = null, me = null;
  const pinned = async () => (await allFinds()).filter((s) => s.gps).map((s) => ({ id: s.id, lat: s.gps.lat, lng: s.gps.lng, name: `${findName(s)}${/^Deadly/.test(findLevel(s)) ? (findLevel(s) === "Deadly" ? ", deadly" : ", deadly lookalike") : ""}` }));
  const showFinds = async () => { if (!map) return; const f = await pinned(); map.setFinds(f); $("map-empty").hidden = f.length > 0; };
  // The map's file also knows the names of towns and summits, which the journal uses
  let filesP = null;
  const mapFiles = () => filesP || (filesP = (async () => {
    if (!window.TinyMap) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "./map.js"; s.onload = ok; s.onerror = () => no(new Error("The map is missing.")); document.head.appendChild(s); });
    const resp = await fetch("./data/map.bin");
    if (!resp.ok) throw new Error("The map is missing.");
    const buf = await resp.arrayBuffer();
    return window.TinyMap.parse ? window.TinyMap.parse(buf) : buf;
  })().catch((e) => { filesP = null; throw e; }));
  function openMap() {
    if (!mapP) {
      mapP = (async () => {
        const data = await mapFiles(), finds = await pinned().catch(() => []);
        $("map-msg").hidden = true;
        map = window.TinyMap.mount($("map-box"), { data, theme: isDark() ? "dark" : "light", finds, position: me, onFind: async (id) => { const s = await findOf(id); if (s) openFind(s); } });
      })();
      mapP.catch((e) => { console.warn(e); mapP = null; $("map-msg").hidden = false; $("map-msg").textContent = "The map isn\u2019t on this phone yet. Open the app once while online."; });
    }
    mapP.then(showFinds, () => {});
  }
  function showOnMap(s) { const from = spot(); closeAll(); tab("map", { from }); mapP.then(async () => { await showFinds(); if (map.select) map.select(s.id); }, () => {}); }
  function putMe(c) { me = { lat: c.latitude, lng: c.longitude, accuracy: c.accuracy }; map.setPosition(me); map.centerOn(me.lat, me.lng); }
  $("btn-map-me").addEventListener("click", () => locate((c) => { $("map-note").textContent = ""; useHere(c.latitude, c.longitude); if (map) putMe(c); }, (m) => { $("map-note").textContent = m; }));

  // ---------- Export, backup, restore ----------
  function download(name, type, text) {
    const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  // Gives the person a file: through the share sheet on an iPhone or iPad (Files, Mail, AirDrop), as a download elsewhere.
  // Returns "done", "stopped" (they closed the sheet), "again" (the phone wants a fresh tap; the file is ready) or "no".
  // In an installed iPhone app a download link opens a preview with no way back, so it is never used there.
  let ready = null;
  async function handOver(kind, name, type, make) {
    const made = ready && ready.kind === kind && Date.now() - ready.at < 3e5 ? ready : null;
    ready = null;
    const text = made ? made.text : await make();
    if (!isIOS) { download(name, type, text); return "done"; }
    const file = made ? made.file : new File([text], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return "done"; } catch (e) {
        if (e && e.name === "AbortError") return "stopped";
        if (!made) { ready = { kind, text, file, at: Date.now() }; return "again"; }      // refused, mostly because preparing took longer than iOS allows after a tap
      }
    }
    if (standalone) return "no";
    download(name, type, text); return "link";
  }
  const sharing = { again: (b) => `The file is ready. Tap ${b} again.`, no: () => "This phone can\u2019t share the file from here. Update iOS, then try again.", link: () => "Look for the file in your downloads, then move it somewhere safe." };
  const tellShare = (how, b) => { const t = sharing[how] ? sharing[how](b) : ""; $("backup-msg").textContent = t; if (t && !sheetOpen()) toast(t, "", null, 6000); };
  const today = () => new Date().toISOString().slice(0, 10);
  $("btn-export-log").addEventListener("click", async () => {
    // A leading = + - @ would run as a formula in a spreadsheet
    const cell = (v) => { let s = String(v == null ? "" : v); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
    const make = async () => {
    const lines = [["Date", "Name", "Scientific name", "Checked", "App confidence", "Note", "Latitude", "Longitude", "Warning", "Lookalike warned about"]];
    for (const s of await allFinds()) lines.push([new Date(s.timestamp).toISOString(), s.common_name, s.scientific_name, s.confirmed ? "yes" : "no", s.probability ? Number(s.probability.toFixed(3)) : "", s.note, s.gps ? s.gps.lat : "", s.gps ? s.gps.lng : "", findCaution(s), s.alert || ""]);
    return `\ufeff${lines.map((l) => l.map(cell).join(",")).join("\r\n")}`;
    };
    tellShare(await handOver("csv", `nature-journal-${today()}.csv`, "text/csv", make), "Export spreadsheet");
  });
  let copied = 0;
  async function saveCopy() {
    const how = await handOver("copy", `nature-journal-backup-${today()}.json`, "application/json", async () => { const finds = await allFinds(); copied = Math.max(0, ...finds.map((f) => f.timestamp)); return JSON.stringify({ app: "tiny-nature", finds }); });
    tellShare(how, "Save a copy");
    if (how === "done") { store.set("tiny_nature_backup", String(copied)); $("backup-nudge").hidden = true; }      // only now is there a copy outside the app
  }
  $("btn-backup").addEventListener("click", saveCopy); $("btn-nudge").addEventListener("click", saveCopy);
  // iOS can clear a web app's storage. A copy outside the app is the only real protection, so ask now and then.
  function nudge(finds) {
    const last = Number(store.get("tiny_nature_backup") || 0), n = finds.filter((f) => f.timestamp > last).length;
    $("backup-nudge").hidden = n < 10; $("nudge-text").textContent = `${plural(n, "find isn\u2019t", "finds aren\u2019t")} in a backup yet. Your journal exists only on this phone.`;
  }
  $("btn-restore").addEventListener("click", () => { $("restore-input").value = ""; $("restore-input").click(); });
  $("restore-input").addEventListener("change", async (e) => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      if (!j || j.app !== "tiny-nature" || !Array.isArray(j.finds)) throw new Error("bad");
      const have = new Set((await allFinds()).map((s) => s.timestamp));
      const okNum = (n) => typeof n === "number" && isFinite(n), str = (v, most) => (typeof v === "string" ? v.slice(0, most || 2000) : "");
      const add = j.finds.filter((s) => s && okNum(s.timestamp) && !have.has(s.timestamp)).sort((a, b) => a.timestamp - b.timestamp).map((s) => {
        const angles = Array.isArray(s.angles) ? s.angles.map(safePhoto).filter(Boolean).slice(0, MAX_ANGLES) : [];
        return Object.assign({
          common_name: str(s.common_name) || "Unnamed", scientific_name: str(s.scientific_name), genus: str(s.genus), category: str(s.category), caution: str(s.caution), note: str(s.note, 100000), timestamp: s.timestamp,
          probability: okNum(s.probability) ? s.probability : null, uncertain: Boolean(s.uncertain), confirmed: Boolean(s.confirmed), thumbUrl: safePhoto(s.thumbUrl), gps: s.gps && okNum(s.gps.lat) && okNum(s.gps.lng) ? { lat: s.gps.lat, lng: s.gps.lng } : null,
          guesses: Array.isArray(s.guesses) ? s.guesses.slice(0, 3).filter(Boolean).map((g) => ({ common: str(g.common), sci: str(g.sci), prob: okNum(g.prob) ? g.prob : 0 })) : [] }, angles.length ? { angles } : {}, /^Deadly: ./.test(s.alert) ? { alert: str(s.alert) } : {}, LEVELS.includes(s.level) ? { level: s.level } : {});
      });
      await tx("readwrite", (s) => { add.forEach((r) => s.add(r)); });
      $("backup-msg").textContent = add.length ? `Restored ${plural(add.length, "find", "finds")}.` : "Everything in that copy is already here.";
      refreshFinds();
    } catch (_e) { $("backup-msg").textContent = "That file isn\u2019t a journal backup from this app."; }
  });

  // ---------- Settings ----------
  async function renderPacks() {
    const s = await refs.state();
    $("btn-packs").hidden = !s.extra || s.got === s.extra; $("btn-packs-remove").hidden = !s.got;
    $("packs-text").textContent = !s.n ? "This version has no reference photos." : !s.extra || s.got === s.extra ? `All ${s.n.toLocaleString()} photos are on this phone.` : `${s.core.toLocaleString()} photos are included. Download the rest to compare every species without signal: ${mb(s.all - s.bytes)} more.`;
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); const safe = navigator.storage.persisted && await navigator.storage.persisted().catch(() => false);
      $("storage-msg").textContent = `${e.usage ? `The app uses ${mb(e.usage)} on this phone. ` : ""}${safe ? "" : "Your phone may clear this app\u2019s data if it runs low on space. Save a copy of your journal. "}If that ever happens, nothing opens without signal, so keep a screenshot of the emergency page too.`; }
  }
  let packsOn = false;
  $("btn-packs").addEventListener("click", async () => {
    const bar = $("packs-bar"), b = $("btn-packs"), tell = (m) => { $("packs-msg").textContent = m; };      // a toast would sit behind this sheet
    if (packsOn) { packsOn = false; return; }
    tell(""); packsOn = true; b.textContent = "Stop"; bar.hidden = false; bar.value = 0;
    try { const ok = await refs.download(null, (done, total) => { bar.value = done / total; $("packs-text").textContent = `${mb(done)} of ${mb(total)}`; return packsOn; }); tell(ok ? "Done." : "Stopped. Finished parts are kept."); } catch (_e) { tell("The download stopped. Finished parts are kept. Try again with a better connection."); }
    packsOn = false; b.textContent = "Download all"; bar.hidden = true; renderPacks();
  });
  $("btn-packs-remove").addEventListener("click", async () => { await refs.remove(); renderPacks(); });
  async function renderSources() {
    const seen = new Set(), list = (await sources()).concat(((alikeData && alikeData.sources) || []).map((s) => ({ name: s.name, url: s.url }))).filter((s) => !seen.has(s.url) && seen.add(s.url));
    const photos = `<p>Species photos: the iNaturalist contributors named on each species page. ${link("https://creativecommons.org/publicdomain/zero/1.0/", "CC0 1.0")}, ${link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}. Cropped and made smaller.</p>${catalog.model_licence ? `<p>Recognition model: ${esc(catalog.model_licence)}.</p>` : ""}`;
    $("sources-text").innerHTML = photos + list.map((s) => `<p>${link(s.url, s.name)}${s.licence ? `, ${link(s.licence_url, s.licence)}` : ""}</p>`).join("");
    // The app's own page on GitHub, worked out from where it runs, is where someone can object to a credit
    const at = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname), repo = at && location.pathname.split("/")[1];
    if (repo) $("object-text").innerHTML = `Is your photo or text in here, and you want the credit changed or the item removed? ${link(`https://github.com/${at[1]}/${repo}/issues`, "Open an issue on the app\u2019s page")}.`;
  }
  function openSettings() { $("sheet-settings").again = openSettings; $("find-place-on").checked = spots.on; renderUsing(); renderPacks(); renderSources(); checkOffline(); $("sheet-settings").showModal(); $("sheet-settings").scrollTop = 0; }
  $("btn-settings").addEventListener("click", openSettings);

  // ---------- Survival guide (a part of its own; hidden when this version has none) ----------
  let field = null;
  let fieldP = null, scriptP = null;
  const guideScript = () => scriptP || (scriptP = new Promise((ok, no) => {
    const t = document.createElement("script"), bad = () => { scriptP = null; no(new Error("guide.js is missing or broken")); };
    t.src = "./guide/guide.js"; t.onload = () => (window.TinyGuide ? ok() : bad()); t.onerror = bad; document.head.appendChild(t);
  }));
  // On a species page: the survival pages about it, and what to do if someone ate it
  async function guideLinks(s) {
    if (!catalog.guide) return;
    try { await guideScript(); } catch (_e) { return; }
    const box = $("sp-guide"), list = (/^(Deadly|Toxic)/.test(s.caution) ? [{ topicId: "poison", title: "If someone ate it" }] : []).concat(window.TinyGuide.forSpecies(s.sci));
    if (!box || $("sheet-species").dataset.s !== String(s.i) || !list.length) return;
    box.innerHTML = `<section><h3>In the survival guide</h3><div class="rows small-rows">${list.map((t) => `<button class="row" type="button"><span><b>${esc(t.title)}</b></span>${icon("next").replace("<svg", '<svg class="go"')}</button>`).join("")}</div></section>`;
    box.querySelectorAll("button").forEach((b, k) => { b.onclick = () => survivalAt(list[k].topicId); });
  }
  const closeAll = () => { while (sheets.length) sheets[sheets.length - 1].close(); };
  // Opened from elsewhere: Back returns there, once the guide is back at the page that was asked for
  const survivalAt = (topic) => { const from = spot(); closeAll(); tab("survival", { from, y: 0 }); openSurvival(topic); };
  async function toTopic(name, sci) {
    if (name !== "rash") { survivalAt(name); return; }
    let t = "ivy-rash";
    try { await guideScript(); const l = window.TinyGuide.forSpecies(sci || "").find((x) => /rash|sap|sting|nettle/.test(x.topicId)); if (l) t = l.topicId; } catch (_e) { /* the general page will do */ }
    survivalAt(t);
  }
  async function openSurvival(topic) {
    let box = $("survival-box");
    const sayIt = (title, text, button) => { box.innerHTML = `<div class="guide-wait"><h2>${title}</h2><p>${text}</p><a class="btn primary big" href="tel:911">Call 911</a>${button ? '<button class="btn" type="button">Try again</button>' : ""}</div>`; };
    if (!fieldP) {
      sayIt("Opening the guide\u2026", "In an emergency, call now.");
      fieldP = (async () => {
        await guideScript();
        // The 911 link stays until the guide has shown its first page
        const room = document.createElement("div"); room.hidden = true; box.appendChild(room);
        field = await window.TinyGuide.mount(room, { theme: isDark() ? "dark" : "light", openMap: (at) => { const from = spot(); closeAll(); tab("map", { from, numbers: true }); mapP.then(() => putMe({ latitude: at.lat, longitude: at.lon, accuracy: 0 }), () => {}); }, openSpecies: (sci) => { const o = bySci.get(String(sci).toLowerCase()); if (o) openSpecies(o.i, false); else toast(`${sci} isn\u2019t in this app\u2019s species list.`); } });
        if (field.ready) await field.ready;
        while (box.firstChild !== room) box.firstChild.remove();
        room.hidden = false;
      })();
      fieldP.catch((e) => {
        console.warn("Survival guide:", e);
        if (field) { try { field.destroy(); } catch (_e) { /* it never started */ } }
        fieldP = field = null;
        sayIt("The guide isn\u2019t on this phone yet", "Connect to the internet and open the app again. In an emergency, call now.", true);
        box.querySelector("button").onclick = () => openSurvival(topic);
      });
    }
    if (topic) fieldP.then(async () => { await field.show(topic); const last = trail[trail.length - 1]; if (last && here() === "survival") last.jump = guideHead(); window.scrollTo(0, 0); }, () => {});
  }
  const emergency = () => survivalAt("emergency");
  // A plain link that calls 911 until the guide is known to be here
  let guideHere = false;
  async function findGuide() { try { await guideScript(); await json("./guide/guide.json"); guideHere = true; document.querySelector('.nav-btn[data-tab="survival"]').hidden = false; } catch (_e) { /* the link stays as it is */ } }
  $("btn-field").addEventListener("click", (e) => { if (!guideHere) return; e.preventDefault(); emergency(); });
  $("btn-map-back").addEventListener("click", goBack);
  $("btn-missing").addEventListener("click", () => { openSettings(); $("missing").open = true; $("sheet-settings").scrollTop = $("missing").offsetTop - 72; });
  $("engine-set").addEventListener("change", (e) => { engine = e.target.value; store.set("tiny_nature_engine", engine); if (current && current.photos.length) { current.result = null; identify(current); } });

  $("btn-qa").addEventListener("click", async () => {
    const box = $("qa-box"), b = $("btn-qa");
    b.disabled = true; box.hidden = false; box.className = "qa"; box.textContent = "Testing\u2026";
    try {
      const lines = []; let good = true;
      for (const k of Object.keys(catalog.models)) {
        const ref = catalog.models[k].qa, resp = await fetch(`./${ref.image_path.replace(/^\.\//, "")}`);
        if (!resp.ok) throw new Error("a test photo is missing");
        await modelStored(k);
        const { probs, ms } = await engineRoom.ask("run", { key: k, blob: await resp.blob(), centre: true }), p = probs[ref.expected_class], s = catalog.models[k].class_to_species[ref.expected_class];
        const ok = probs.filter((x) => x > p).length < 3 && Math.abs(p - ref.expected_prob) <= 0.12;
        good = good && ok;
        lines.push(`${k === "main" ? "Recognition" : "Worldwide plants"}: ${ok ? "working" : "not matching"}. ${s >= 0 ? nameOf(s) : "The test photo"} scored ${pct(p)}, expected ${pct(ref.expected_prob)}, in ${ms.toFixed(0)} ms.`);
      }
      box.className = good ? "qa" : "qa fail"; box.innerHTML = lines.map((l) => `<p>${esc(l)}</p>`).join("");
    } catch (e) { box.className = "qa fail"; box.textContent = `The test couldn\u2019t run: ${e.message || e}.`; } finally { b.disabled = false; }
  });

  // ---------- Offline copy and updates ----------
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const nap = (ms) => new Promise((ok) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); naps.delete(done); ok(); } naps.add(done); });
  const wake = () => { for (const f of Array.from(naps)) f(); };
  // Every file of this version is on the phone and checked. The list of files is written last, when all of them are.
  // Only that list is looked at: asking an iPhone for everything in a cache makes it read every file into memory. sw.js notices a file that's gone when it's needed, and lookOver() once a week.
  const listKept = async (name) => ("caches" in window && catalog ? caches.match(new URL(name, location.href).href, { cacheName: cacheName() }) : null);
  const appStored = async () => Boolean(await listKept("./__hashes.json"));
  async function lookOver() {
    const last = Number(store.get("tiny_nature_checked") || 0), list = Date.now() - last > 6048e5 && await listKept("./__hashes.json");
    if (!list) return true;
    const c = await caches.open(cacheName());
    for (const u of Object.keys(await list.json())) if (!(await c.match(new URL(u, location.href).href))) { await c.delete(new URL("./__hashes.json", location.href).href); return false; }
    store.set("tiny_nature_checked", String(Date.now()));
    return true;
  }
  // Which version a service worker belongs to. Version 4's doesn't answer.
  const who = (w) => new Promise((ok) => {
    if (!w || typeof MessageChannel === "undefined") { ok(""); return; }
    const c = new MessageChannel(), t = setTimeout(() => ok(""), 1500);
    c.port1.onmessage = (e) => { clearTimeout(t); ok(String(e.data)); };
    try { w.postMessage({ type: "build" }, [c.port2]); } catch (_e) { ok(""); }
  });
  async function checkOffline() {
    const reg = phone.coming ? await navigator.serviceWorker.getRegistration("./").catch(() => null) : null;
    let stored = Boolean(reg && reg.active) && await appStored().catch(() => false);
    if (stored && reg.waiting && await who(reg.active) !== catalog.build_id) stored = false;      // this version is here, but the old one still answers
    const rest = stored ? await refs.missing().catch(() => 0) : 0, help = stored || Boolean(reg && reg.active && await listKept("./__help.json").catch(() => null));
    if (stored && phone.checked && !phone.stored) live("Works offline");
    Object.assign(phone, { stored, rest, help, checked: true });          // together, so the page never says everything is here while photos are missing
    if (stored) letSleep();
    if (reg) offerUpdate(reg);
    showSaving();
    $("install-hint").hidden = standalone || !isIOS;
    if (!$("install-hint").hidden) stayBehind();
    return phone.stored;
  }
  // Finds saved in Safari don't move into the installed app by themselves
  async function stayBehind() {
    let n = 0;
    try { n = await journal("readonly", (s) => s.count()); } catch (_e) { return; }
    const p = $("install-hint").querySelector("p");
    if (!n || !p || p.querySelector("[data-copy]")) return;
    p.innerHTML = `<strong>You have ${plural(n, "find", "finds")} here in Safari.</strong> Tap Save a copy. Then tap Share and Add to Home Screen, open the app there while online, and use Settings, Restore a copy. <button class="btn small" type="button" data-copy>Save a copy</button>`;
    p.querySelector("[data-copy]").onclick = saveCopy;
  }
  let told = false;
  function showSaving() {
    signal();
    const o = phone, pill = $("offline-pill"), part = o.total && o.done < o.total ? Math.min(99, Math.floor((o.done / o.total) * 100)) : 0;
    put(pill, !o.checked ? "Checking" : o.stored ? "Works offline" : o.stopped === "full" ? (o.help ? "Only the survival guide works offline" : "Not enough space to work offline") : !navigator.onLine ? (o.help ? "Only the survival guide works offline" : "Not saved for offline") : part ? `Getting ready: ${part}%` : "Getting ready\u2026");
    pill.className = o.stored ? "offline" : "offline warn";
    const busy = o.checked && !o.stored && o.coming && navigator.onLine && !/^(full|wrong)$/.test(o.stopped);
    let n = $("ready-note");
    if (!n) { n = document.createElement("p"); n.id = "ready-note"; n.className = "count ready-note"; pill.parentElement.appendChild(n); }
    put(n, busy ? `${o.help && catalog && catalog.guide ? "The survival guide already works without signal. " : ""}Keep this screen on until it says Works offline.` : "");
    n.hidden = !busy;
    if (busy && !told) { told = true; live("Getting ready to work offline"); }
    put($("cache-health-msg"), (o.stored ? (o.rest ? "Identifying works without signal. Photos and other extras are still being saved." : "Ready for the field: everything is on this phone.")
      : o.stopped === "full" ? `There isn\u2019t enough space on this phone to identify without signal. ${o.help ? "The survival guide is stored and works. " : ""}Free about 150 MB, then open the app again.`
      : o.stopped === "wrong" ? "The newest version is still being put online. The app tries again by itself in a few minutes."
      : `${part ? `${mb(o.done)} of ${mb(o.total)} saved. ` : ""}${navigator.onLine ? "Keep the app open while online." : "Connect to the internet to finish."} What\u2019s here already is kept.`));
    if ($("get-ready")) put($("get-ready"), waitText());
  }

  // ----- A new version: stored beside the old one, used only after a restart the person chooses -----
  let restart = false, later = false, moved = false;
  const talk = (() => { try { return new BroadcastChannel("tiny-nature-ne-pro"); } catch (_e) { return null; } })();
  // Would a restart lose something here? Plants set aside are kept on the phone, so those don't count.
  const midway = () => Boolean(current && current.photos.length && !inJournal(current)) || Boolean(document.querySelector("dialog[open] textarea, dialog[open] input[type=text]")) || (!keeps && kept.some((p) => !inJournal(p)));
  if (talk) talk.addEventListener("message", (e) => { if (e.data.ask && midway()) talk.postMessage({ busy: e.data.ask }); });
  async function othersMidway() {
    if (!talk) return false;
    const id = `${Date.now()}-${Math.random()}`;
    return new Promise((ok) => {
      const hear = (e) => { if (e.data.busy === id) end(true); }, end = (v) => { clearTimeout(t); talk.removeEventListener("message", hear); ok(v); }, t = setTimeout(() => end(false), 400);
      talk.addEventListener("message", hear); talk.postMessage({ ask: id });
    });
  }
  // The offer stands on the first screen, where no plant is open
  let asked = null, waiter = null, since = 0;      // since: when this page first saw the version that waits
  // A worker that is told to take over in the moment it finishes installing can be forgotten by the browser, for minutes
  const settled = () => new Promise((ok) => setTimeout(ok, Math.max(0, since + 2500 - Date.now())));
  async function offerUpdate(reg) {
    const w = reg.waiting, ready = moved || Boolean(w && navigator.serviceWorker.controller);
    if (w && w !== waiter) { waiter = w; since = Date.now(); }
    $("update-card").hidden = !ready || later;
    if (!ready || moved || !w || asked === w) return;
    asked = w;
    // Nothing to ask when the person gains nothing by waiting: this page is already the new version (version 4's worker may fetch the page first), or the copy in use never got complete.
    const same = Boolean(catalog) && await who(w) === catalog.build_id;
    if (!same && (phone.stored || !phone.checked)) { if (!phone.checked) asked = null; return; }
    if (!midway()) {
      await settled();
      if (reg.waiting !== w || midway()) { asked = null; return; }
      if (!same) restart = true;
      w.postMessage({ type: "activate", alone: true });
      setTimeout(() => { restart = false; if (reg.waiting === w) asked = null; }, 4000);      // tried again if a page that was just closing was still counted
    }
    else if (!same) toast("A newer version is ready. Your photo is kept.", "Restart app", restartNow, 0);
  }
  $("btn-later").addEventListener("click", () => { later = true; $("update-card").hidden = true; });
  let restartTimer = null;
  async function restartNow() {
    if (moved) { location.reload(); return; }
    const reg = await navigator.serviceWorker.getRegistration("./");
    if (await othersMidway()) { $("update-text").textContent = "The app is open in another tab, with a plant that isn\u2019t saved. Save it there first, then restart."; return; }
    restart = true;
    if (!reg || !reg.waiting) { location.reload(); return; }
    await settled();
    if (reg.waiting) reg.waiting.postMessage("activate");
    restartTimer = setTimeout(() => location.reload(), 5000);      // the phone may never say that the new version took over
  }
  $("btn-restart").addEventListener("click", restartNow);

  let known = null, badTries = 0, updateWait = 0;
  // The browser asks for the new version; an install that was cut off goes on where it stopped
  const look = () => { if (known && navigator.onLine) known.update().catch(() => {}); };
  function follow(reg) {
    if (reg === known) return;
    known = reg;
    const watch = (w) => w && w.addEventListener("statechange", () => {
      offerUpdate(reg); checkOffline(); wake();
      if (w.state !== "redundant" || !reg.active || reg.waiting) return;
      updateWait = phone.updateStopped === "paused" ? 1000 : Math.min(18e5, Math.max(6e4, updateWait * 2));
      if (phone.updateStopped !== "full") setTimeout(look, updateWait);
    });
    watch(reg.installing);
    reg.addEventListener("updatefound", () => watch(reg.installing));
  }
  async function register() {
    try { follow(await navigator.serviceWorker.register("./sw.js", { scope: "./" })); badTries = 0; } catch (e) {
      if (navigator.onLine) badTries += 1;
      if (badTries > 2 || (e && /Security|NotSupported|InvalidState/.test(e.name))) { phone.coming = false; console.warn("Offline copy unavailable:", e); }
      wake();
    }
  }
  async function initOffline() {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (phone.coming) {
      const had = Boolean(navigator.serviceWorker.controller);
      let reloading = false;
      navigator.serviceWorker.addEventListener("message", (e) => {
        const m = e.data && e.data.offline;
        if (!m) return;
        if (!catalog || m.build !== catalog.build_id) { if (m.stopped || m.done != null) phone.updateStopped = m.stopped || ""; return; }
        if (m.done != null) phone.stopped = "";
        Object.assign(phone, m); showSaving();
        if (phone.stored && m.total && m.done < m.total) { phone.stored = false; keepPhotos(); }      // it found a file missing and is bringing it back
        if (m.stopped || m.complete || m.ready === m.need) wake();
      });
      // The page, species list and model must come from the same version, so a tab reloads when the version changes. Not while it holds a plant that isn't saved.
      navigator.serviceWorker.addEventListener("controllerchange", async () => {
        if (!had && !restart) { if (!catalog) { location.reload(); return; } await checkOffline(); wake(); return; }      // without a species list this start had failed: now the files are here
        if (catalog && await who(navigator.serviceWorker.controller) === catalog.build_id) { clearTimeout(restartTimer); restart = false; await checkOffline(); wake(); return; }      // this page is that version already
        if (reloading) return;
        if (restart || !midway()) { reloading = true; location.reload(); return; }
        moved = true; later = false; $("update-text").textContent = "The app was updated in another tab. Restart to use the new version here too."; offerUpdate({});
        toast("The app was updated in another tab. Save this plant, then restart.", "Restart app", () => location.reload(), 0);
      });
      await register();
      look();
      document.addEventListener("visibilitychange", () => { if (!document.hidden) { look(); wake(); stayOn(); } });
    }
    checkOffline(); setTimeout(checkOffline, 4000);
    keepPhotos(); window.addEventListener("online", () => { wake(); keepPhotos(); }); window.addEventListener("offline", showSaving);
  }
  // The screen stays on while the app downloads, because an iPhone stops the download when it locks. Installed apps can do this from iOS 18.4.
  let lock = null;
  async function stayOn() {
    if (lock || document.hidden || !navigator.wakeLock || !navigator.onLine || phone.stored || !phone.coming || /^(full|wrong)$/.test(phone.stopped)) return;
    try { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); if (phone.stored) letSleep(); } catch (_e) { lock = null; }
  }
  function letSleep() { if (lock) lock.release().catch(() => {}); lock = null; }
  // Older versions' files normally go when this version takes over. iOS can skip that step, so look again here. A half-downloaded newer version is left alone.
  async function clearOld() {
    const reg = known, mark = new URL("./__hashes.json", location.href).href;
    if (!reg || reg.waiting || reg.installing || await who(reg.active) !== catalog.build_id) return;
    for (const k of await caches.keys()) {
      if (!k.startsWith("tiny-nature-ne-") || k.startsWith(cacheName())) continue;
      const c = await caches.open(k), here = (await Promise.all(["./index.html", "./"].map((u) => c.match(new URL(u, location.href).href)))).some(Boolean) || (!/-v5-/.test(k) && (await c.keys()).some((q) => q.url.startsWith(new URL("./", location.href).href)));      // not another app's on the same address
      if (here && (!k.startsWith("tiny-nature-ne-pro-v5-") || await c.match(mark))) await caches.delete(k);
    }
  }
  // Keeps at it until the app is stored, then brings the photos and survival files, so identifying works first
  let keeping = false;
  async function keepPhotos() {
    if (keeping || !catalog) return;
    keeping = true;
    try {
      let wait = 0;
      for (let i = 1; !(await checkOffline()) && phone.coming && phone.stopped !== "full"; i++) {
        if (navigator.onLine) {
          const reg = await navigator.serviceWorker.getRegistration("./");
          if (!reg) await register();                                     // a first install that was cut off leaves nothing behind but its files
          else if (reg.active && !reg.installing && !reg.waiting) { reg.active.postMessage({ type: "fill", build: catalog.build_id }); if (i % 20 === 0) look(); }
        }
        stayOn();
        wait = phone.stopped === "wrong" ? Math.min(18e5, Math.max(6e4, wait * 2)) : phone.stopped === "network" ? Math.min(6e4, Math.max(3000, wait * 2)) : 3000;
        await nap(wait);
      }
      letSleep();
      if (phone.stored) await clearOld();
      for (let i = 0; i < 6 && phone.stored; i++) {
        if (await refs.keep().catch(() => 1) === 0) break;
        await nap(1e4 * 2 ** i);
      }
      for (const el of lateThumbs.splice(0)) thumb(el);
      if (phone.stored && !(await lookOver())) setTimeout(keepPhotos, 1000);
    } catch (e) { console.warn(e); /* tried again when the connection returns or the app opens */ }
    keeping = false; checkOffline();
  }
  $("btn-sw-update").addEventListener("click", async () => {
    const m = $("cache-health-msg");
    m.textContent = "Checking\u2026";
    try {
      const reg = await navigator.serviceWorker.getRegistration("./");
      await reg.update();
      later = false; offerUpdate(reg);
      m.textContent = reg.waiting ? "An update is ready. Close Settings and tap Restart app on the Identify screen." : reg.installing ? "Downloading an update. Identify shows when it\u2019s ready." : "You have the latest version.";
    } catch (_e) { m.textContent = "Couldn\u2019t check. Connect to the internet and try again."; }
  });

  // ---------- Start ----------
  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => {
    // Tapping the open tab again goes back a page in the guide, and to the top elsewhere
    if (b.dataset.tab !== here()) tab(b.dataset.tab); else if (!(here() === "survival" && field && field.back())) window.scrollTo({ top: 0, behavior: "smooth" });
  }));
  (async () => {
    applyTheme();
    const saved = store.get("tiny_nature_engine");
    if (["hybrid", "ne", "global"].includes(saved)) { engine = saved; document.querySelector(`#engine-set input[value="${saved}"]`).checked = true; }
    for (const b of [$("btn-camera"), $("btn-gallery")]) b.disabled = true;
    try {
      if (!C) throw new Error("A part of the app is missing. Connect to the internet and open it again.");
      await loadCatalog(); startView(); cameraCut(); recall();
      for (const b of [$("btn-camera"), $("btn-gallery")]) b.disabled = false;
      document.documentElement.dataset.ready = "1";
      if (window.TinyBoot) window.TinyBoot.done();
      if (catalog.guide) findGuide();
      performance.mark("usable");
      // Get recognition ready before the first photo, without holding up the page
      idle(() => { loadExtras(); modelStored("main").then(() => engineRoom.ask("warm", { key: "main" })).then(() => { document.documentElement.dataset.warm = "1"; }, (e) => console.warn(e)); });
      idle(() => setTimeout(prepareGuide, 400));
    } catch (e) {
      console.error(e);
      const text = `${e.message || "The app couldn\u2019t start."} In an emergency, call now.`;
      if (window.TinyBoot) window.TinyBoot.fail(text); else status(text);
      document.documentElement.dataset.ready = "1";
      findGuide();      // the survival guide needs none of what's missing
    }
    initOffline();
  })();
})();
