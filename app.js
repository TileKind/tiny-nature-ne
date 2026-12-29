/* Tiny Nature NE Pro v3 — Confidence-Weighted Dual-Engine Trail Field Guide */
(() => {
  "use strict";

  const REQUIRED_CACHE_URLS = [
    "./index.html",
    "./app.js",
    "./styles.css",
    "./vendor/ort.wasm.min.js",
    "./vendor/ort-wasm-simd-threaded.mjs",
    "./vendor/ort-wasm-simd-threaded.wasm",
    "./model/inat_ne_int8.onnx",
    "./model/plantnet_1081_int8.onnx",
    "./model/species_catalog.json",
  ];

  const DB_NAME = "tiny-nature-ne-pro-db";
  const DB_STORE = "sightings";

  // DOM refs
  const offlinePill = document.getElementById("offline-pill");
  const iosHint = document.getElementById("ios-hint");
  const headerSub = document.getElementById("header-sub");
  const btnTheme = document.getElementById("btn-theme");

  const segBtns = Array.from(document.querySelectorAll(".seg-btn"));
  const angleBanner = document.getElementById("angle-banner");
  const angleBannerText = document.getElementById("angle-banner-text");
  const btnCancelExtra = document.getElementById("btn-cancel-extra");
  const btnCamera = document.getElementById("btn-camera");
  const btnGallery = document.getElementById("btn-gallery");
  const cameraInput = document.getElementById("camera-input");
  const galleryInput = document.getElementById("gallery-input");

  const cropperPanel = document.getElementById("cropper-panel");
  const cropperStage = document.getElementById("cropper-stage");
  const cropCanvas = document.getElementById("crop-canvas");
  const cropCtx = cropCanvas.getContext("2d");
  const zoomSlider = document.getElementById("zoom-slider");
  const zoomLabel = document.getElementById("zoom-label");
  const zoomPresets = Array.from(document.querySelectorAll(".zoom-preset"));
  const btnCropReset = document.getElementById("btn-crop-reset");
  const btnCropCancel = document.getElementById("btn-crop-cancel");
  const btnCropConfirm = document.getElementById("btn-crop-confirm");

  const anglesWrap = document.getElementById("angles-wrap");
  const anglesLabel = document.getElementById("angles-label");
  const anglesStrip = document.getElementById("angles-strip");
  const btnNewId = document.getElementById("btn-new-id");
  const runtimeMsg = document.getElementById("runtime-msg");

  const resultsCard = document.getElementById("results-card");
  const resultsTitle = document.getElementById("results-title");
  const latencyTag = document.getElementById("latency-tag");
  const genusCard = document.getElementById("genus-card");
  const unknownBox = document.getElementById("unknown-box");
  const candidatesList = document.getElementById("candidates-list");
  const btnAddAngle = document.getElementById("btn-add-angle");
  const btnSaveSighting = document.getElementById("btn-save-sighting");
  const saveDrawer = document.getElementById("save-drawer");
  const sightingNoteInput = document.getElementById("sighting-note-input");
  const btnGpsTag = document.getElementById("btn-gps-tag");
  const btnConfirmSave = document.getElementById("btn-confirm-save");
  const gpsStatus = document.getElementById("gps-status");

  const guideSearch = document.getElementById("guide-search");
  const guideFilters = Array.from(document.querySelectorAll("#guide-filters .chip"));
  const guideCount = document.getElementById("guide-count");
  const guideList = document.getElementById("guide-list");
  const btnGuideMore = document.getElementById("btn-guide-more");
  const diagMeta = document.getElementById("diag-meta");
  const cacheHealthMsg = document.getElementById("cache-health-msg");
  const btnQa = document.getElementById("btn-qa");
  const btnSwUpdate = document.getElementById("btn-sw-update");
  const qaBox = document.getElementById("qa-box");

  const sightingsList = document.getElementById("sightings-list");
  const btnExportLog = document.getElementById("btn-export-log");
  const navBtns = Array.from(document.querySelectorAll(".nav-btn"));
  const navSightingsLabel = document.getElementById("nav-sightings-label");

  const speciesModal = document.getElementById("species-modal");
  const modalTitle = document.getElementById("modal-title");
  const modalSci = document.getElementById("modal-sci");
  const modalCaution = document.getElementById("modal-caution");
  const modalRows = document.getElementById("modal-rows");
  const btnModalClose = document.getElementById("btn-modal-close");
  const btnModalGenus = document.getElementById("btn-modal-genus");

  const preprocessCanvas = document.getElementById("preprocess-canvas");
  const preprocessCtx = preprocessCanvas.getContext("2d", { willReadFrequently: true });

  // App state
  let catalog = null;
  let unifiedGuide = [];
  let unifiedBySci = new Map();
  let activeEngineMode = "hybrid";
  let activeModelKey = null; // STRICTLY ONE WASM InferenceSession in RAM at a time!
  let activeSession = null;
  let isBusy = false;
  let addingExtraAngle = false;

  let angleItems = [];
  let lastResultSummary = null;
  let pendingGps = null;
  let modalGenusTarget = "";

  // Cropper state
  let cropDecoded = null;
  let cropZoom = 1.0;
  let cropPanX = 0;
  let cropPanY = 0;
  let activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let dragLast = null;

  // Field Guide pagination state
  let guideFilter = "all";
  let guideQuery = "";
  let guideFiltered = [];
  let guideRenderedCount = 0;
  const GUIDE_PAGE_SIZE = 40;

  // ---------------- Theme Toggle ----------------
  function applyTheme(theme) {
    const isDay = theme === "daylight";
    document.body.classList.toggle("theme-daylight", isDay);
    btnTheme.textContent = isDay ? "🌙" : "☀️";
    try { localStorage.setItem("tiny_nature_theme", theme); } catch (_e) {}
  }

  btnTheme.addEventListener("click", () => {
    const next = document.body.classList.contains("theme-daylight") ? "dark" : "daylight";
    applyTheme(next);
  });

  // ---------------- Utilities ----------------
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setStatus(msg) { runtimeMsg.textContent = msg; }

  function setBusy(busy) {
    isBusy = busy;
    btnCamera.disabled = busy;
    btnGallery.disabled = busy;
    btnCropConfirm.disabled = busy;
    btnQa.disabled = busy;
    btnAddAngle.disabled = busy;
  }

  function setExtraAngleMode(on) {
    addingExtraAngle = on;
    angleBanner.hidden = !on;
    if (on) {
      angleBannerText.textContent = `Adding Angle #${angleItems.length + 1} — tap Take Photo or Photo Library`;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function switchTab(tabName) {
    navBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tabName}`);
    });
    if (tabName === "sightings") renderSightings();
  }

  function unpackRow(row, idx, sourceKey) {
    return {
      index: idx,
      source: sourceKey,
      scientific_name: row[0],
      common_name: row[1] || row[0],
      genus: row[2] || (row[0] ? row[0].split(" ")[0] : ""),
      family: row[3] || "",
      category: row[4] === "M" ? "Mushroom" : "Plant",
      ne_regional: row[5] === 1,
      caution: row[6] || "",
    };
  }

  // ---------------- Species Detail Modal ----------------
  function openSpeciesModal(item) {
    const full = unifiedBySci.get(item.scientific_name.toLowerCase()) || item;
    modalTitle.textContent = full.common_name;
    modalSci.textContent = full.scientific_name;
    if (full.caution) {
      modalCaution.hidden = false;
      modalCaution.textContent = `⚠️ ${full.caution}`;
    } else {
      modalCaution.hidden = true;
    }

    const engines = [];
    if (full.inNE) engines.push("NE Trail");
    if (full.inGlobal) engines.push("Global Pl@ntNet");

    modalRows.innerHTML = `
      <div class="modal-row"><span>Category</span><strong>${escapeHtml(full.category)}</strong></div>
      <div class="modal-row"><span>Genus</span><em>${escapeHtml(full.genus || "—")}</em></div>
      <div class="modal-row"><span>Family</span><span>${escapeHtml(full.family || "—")}</span></div>
      <div class="modal-row"><span>Northeast USA</span><strong>${full.ne_regional ? "Confirmed Regional ✓" : "Global / Garden"}</strong></div>
      <div class="modal-row"><span>Offline AI Coverage</span><span>${escapeHtml(engines.join(" + ") || "Offline")}</span></div>
    `;
    modalGenusTarget = full.genus || "";
    btnModalGenus.hidden = !modalGenusTarget;
    btnModalGenus.textContent = `Compare Other ${modalGenusTarget} Species Offline`;
    speciesModal.hidden = false;
  }

  btnModalClose.addEventListener("click", () => { speciesModal.hidden = true; });
  speciesModal.addEventListener("click", (e) => { if (e.target === speciesModal) speciesModal.hidden = true; });
  btnModalGenus.addEventListener("click", () => {
    speciesModal.hidden = true;
    if (!modalGenusTarget) return;
    guideFilter = "all";
    guideFilters.forEach((c) => c.classList.toggle("active", c.dataset.filter === "all"));
    guideSearch.value = modalGenusTarget;
    guideQuery = modalGenusTarget;
    refreshGuideFilter();
    switchTab("guide");
  });

  // ---------------- Low-RAM Exclusive ONNX Session Manager ----------------
  function configureOrtEnv() {
    if (typeof ort === "undefined" || !ort.env || !ort.env.wasm) {
      throw new Error("Local onnxruntime-web WASM runtime failed to load.");
    }
    ort.env.wasm.wasmPaths = new URL("./vendor/", location.href).href;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
  }

  async function loadExclusiveSession(modelKey) {
    if (activeSession && activeModelKey === modelKey) return activeSession;
    if (activeSession) {
      try {
        if (typeof activeSession.release === "function") await activeSession.release();
      } catch (_e) {}
      activeSession = null;
      activeModelKey = null;
    }
    configureOrtEnv();
    const spec = catalog.models[modelKey];
    setStatus(`Loading ${spec.label} (${spec.size_mb} MB local WASM)…`);
    activeSession = await ort.InferenceSession.create(spec.path, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
      enableCpuMemArena: false,
      enableMemPattern: false,
    });
    activeModelKey = modelKey;
    return activeSession;
  }

  // ---------------- Service Worker & Offline Cache Health ----------------
  async function verifyOfflineReadiness() {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;

    if (!("serviceWorker" in navigator) || !("caches" in window)) {
      offlinePill.textContent = "Online Only";
      offlinePill.className = "status-pill warn";
      cacheHealthMsg.textContent = "Browser does not expose Service Worker Cache API.";
      return false;
    }

    try {
      const reg = await navigator.serviceWorker.getRegistration("./");
      const swActive = Boolean(reg && (reg.active || navigator.serviceWorker.controller));
      let cachedCount = 0;
      for (const rel of REQUIRED_CACHE_URLS) {
        const hit = await caches.match(new URL(rel, location.href).href, { ignoreSearch: true });
        if (hit) cachedCount += 1;
      }

      let quotaStr = "";
      if (navigator.storage && typeof navigator.storage.estimate === "function") {
        try {
          const est = await navigator.storage.estimate();
          if (est && typeof est.usage === "number") {
            quotaStr = ` · ${(est.usage / (1024 * 1024)).toFixed(1)} MB stored`;
          }
        } catch (_e) {}
      }

      const allCached = cachedCount === REQUIRED_CACHE_URLS.length;
      cacheHealthMsg.textContent =
        `v${catalog ? catalog.version : "3.0"} · Core assets cached: ${cachedCount}/${REQUIRED_CACHE_URLS.length}${quotaStr}`;

      if (swActive && allCached) {
        offlinePill.textContent = "Ready Offline ✓";
        offlinePill.className = "status-pill ready";
        if (isStandalone && iosHint) iosHint.hidden = true;
        return true;
      }
      offlinePill.textContent = navigator.onLine ? "Caching (~18 MB)…" : "Cache Incomplete";
      offlinePill.className = "status-pill warn";
      return false;
    } catch (_e) {
      offlinePill.textContent = "Cache Check Error";
      offlinePill.className = "status-pill warn";
      return false;
    }
  }

  async function initOfflineSupport() {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      navigator.storage.persist().catch(() => {});
    }
    if ("serviceWorker" in navigator) {
      try {
        const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
        const check = () => verifyOfflineReadiness();
        if (reg.installing) reg.installing.addEventListener("statechange", check);
        if (reg.waiting) reg.waiting.addEventListener("statechange", check);
        reg.addEventListener("updatefound", () => {
          if (reg.installing) reg.installing.addEventListener("statechange", check);
        });
        navigator.serviceWorker.addEventListener("controllerchange", check);
      } catch (err) {
        console.warn("SW registration skipped:", err);
      }
    }
    await verifyOfflineReadiness();
    setTimeout(verifyOfflineReadiness, 2500);
    setTimeout(verifyOfflineReadiness, 6000);
  }

  btnSwUpdate.addEventListener("click", async () => {
    if (!("serviceWorker" in navigator)) return;
    cacheHealthMsg.textContent = "Checking for updated offline bundle…";
    try {
      const reg = await navigator.serviceWorker.getRegistration("./");
      if (reg) await reg.update();
      await verifyOfflineReadiness();
    } catch (e) {
      cacheHealthMsg.textContent = `Update check skipped (offline?): ${e.message || e}`;
    }
  });

  // ---------------- Load Catalog ----------------
  async function loadCatalog() {
    const resp = await fetch("./model/species_catalog.json");
    if (!resp.ok) throw new Error("Failed to load ./model/species_catalog.json");
    catalog = await resp.json();

    catalog.models.ne.items = catalog.models.ne.classes.map((r, i) => unpackRow(r, i, "ne"));
    catalog.models.global.items = catalog.models.global.classes.map((r, i) => unpackRow(r, i, "global"));

    unifiedBySci = new Map();
    for (const item of catalog.models.ne.items) {
      unifiedBySci.set(item.scientific_name.toLowerCase(), { ...item, inNE: true, inGlobal: false });
    }
    for (const item of catalog.models.global.items) {
      const k = item.scientific_name.toLowerCase();
      if (unifiedBySci.has(k)) {
        const ex = unifiedBySci.get(k);
        ex.inGlobal = true;
        if (!ex.caution && item.caution) ex.caution = item.caution;
      } else {
        unifiedBySci.set(k, { ...item, inNE: item.ne_regional, inGlobal: true });
      }
    }
    unifiedGuide = Array.from(unifiedBySci.values()).sort((a, b) => {
      if (a.ne_regional !== b.ne_regional) return a.ne_regional ? -1 : 1;
      return a.common_name.localeCompare(b.common_name);
    });

    headerSub.textContent = `${unifiedGuide.length.toLocaleString()} Species · NE & Global Offline`;
    diagMeta.textContent = `NE ${catalog.models.ne.size_mb} MB + Global ${catalog.models.global.size_mb} MB`;
    segBtns[1].textContent = `NE Trail (${catalog.models.ne.items.length})`;
    segBtns[2].textContent = `Global (${catalog.models.global.items.length})`;

    refreshGuideFilter();
    setStatus("Ready. Snap a photo or pick from your Photo Library.");
  }

  // ---------------- Zero-Leak Image Decoder ----------------
  async function decodeImageSource(blob) {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
        let closed = false;
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => { if (!closed) { closed = true; try { bitmap.close(); } catch (_e) {} } },
        };
      } catch (_e) {}
    }
    const objUrl = URL.createObjectURL(blob);
    let revoked = false;
    const revoke = () => { if (!revoked) { revoked = true; URL.revokeObjectURL(objUrl); } };
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not decode image."));
        el.src = objUrl;
      });
      return { source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, cleanup: revoke };
    } catch (err) {
      revoke();
      throw err;
    }
  }

  // ---------------- Retina Interactive Crop & Zoom Studio ----------------
  function syncCropCanvasDPI() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const target = Math.round(340 * dpr);
    if (cropCanvas.width !== target) {
      cropCanvas.width = target;
      cropCanvas.height = target;
    }
  }

  function closeCropper() {
    if (cropDecoded) {
      cropDecoded.cleanup();
      cropDecoded = null;
    }
    cropperPanel.hidden = true;
    activePointers.clear();
    dragLast = null;
  }

  function clampCropPan() {
    if (!cropDecoded) return;
    const cw = cropCanvas.width;
    const baseScale = Math.max(cw / cropDecoded.width, cw / cropDecoded.height);
    const drawW = cropDecoded.width * baseScale * cropZoom;
    const drawH = cropDecoded.height * baseScale * cropZoom;
    const maxX = Math.max(0, (drawW - cw) / 2);
    const maxY = Math.max(0, (drawH - cw) / 2);
    cropPanX = Math.max(-maxX, Math.min(maxX, cropPanX));
    cropPanY = Math.max(-maxY, Math.min(maxY, cropPanY));
  }

  function drawCropPreview() {
    if (!cropDecoded) return;
    syncCropCanvasDPI();
    clampCropPan();
    const cw = cropCanvas.width;
    const baseScale = Math.max(cw / cropDecoded.width, cw / cropDecoded.height);
    const drawW = cropDecoded.width * baseScale * cropZoom;
    const drawH = cropDecoded.height * baseScale * cropZoom;
    const dx = (cw - drawW) / 2 + cropPanX;
    const dy = (cw - drawH) / 2 + cropPanY;

    cropCtx.clearRect(0, 0, cw, cw);
    cropCtx.imageSmoothingEnabled = true;
    cropCtx.imageSmoothingQuality = "high";
    cropCtx.drawImage(cropDecoded.source, dx, dy, drawW, drawH);
  }

  function setZoomValue(val) {
    cropZoom = Math.max(1.0, Math.min(4.0, val));
    zoomSlider.value = cropZoom.toFixed(2);
    zoomLabel.textContent = `${cropZoom.toFixed(1)}×`;
    drawCropPreview();
  }

  async function openCropperForFile(file) {
    closeCropper();
    setStatus("Loading photo into cropper…");
    cropDecoded = await decodeImageSource(file);
    cropZoom = 1.0;
    cropPanX = 0;
    cropPanY = 0;
    zoomSlider.value = "1";
    zoomLabel.textContent = "1.0×";
    cropperPanel.hidden = false;
    drawCropPreview();
    setStatus("Drag & zoom onto the plant or mushroom, then tap Identify Crop.");
  }

  function exportCroppedSquareBlob(outSize = 256) {
    return new Promise((resolve, reject) => {
      if (!cropDecoded) return reject(new Error("No image in cropper."));
      const cw = cropCanvas.width;
      const baseScale = Math.max(cw / cropDecoded.width, cw / cropDecoded.height);
      const scaleRatio = outSize / cw;
      const drawW = cropDecoded.width * baseScale * cropZoom * scaleRatio;
      const drawH = cropDecoded.height * baseScale * cropZoom * scaleRatio;
      const dx = (outSize - drawW) / 2 + cropPanX * scaleRatio;
      const dy = (outSize - drawH) / 2 + cropPanY * scaleRatio;

      const tmp = document.createElement("canvas");
      tmp.width = outSize;
      tmp.height = outSize;
      const ctx = tmp.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(cropDecoded.source, dx, dy, drawW, drawH);
      const thumbUrl = tmp.toDataURL("image/jpeg", 0.82);
      tmp.toBlob((blob) => {
        tmp.width = 0;
        tmp.height = 0;
        if (!blob) return reject(new Error("Failed to create crop blob."));
        resolve({ blob, thumbUrl });
      }, "image/jpeg", 0.90);
    });
  }

  cropperStage.addEventListener("pointerdown", (e) => {
    cropperStage.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      dragLast = { x: e.clientX, y: e.clientY };
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartZoom = cropZoom;
      dragLast = null;
    }
  });

  cropperStage.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1 && dragLast) {
      const rect = cropperStage.getBoundingClientRect();
      const ratio = cropCanvas.width / Math.max(1, rect.width);
      cropPanX += (e.clientX - dragLast.x) * ratio;
      cropPanY += (e.clientY - dragLast.y) * ratio;
      dragLast = { x: e.clientX, y: e.clientY };
      drawCropPreview();
    } else if (activePointers.size === 2 && pinchStartDist > 0) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setZoomValue(pinchStartZoom * (dist / pinchStartDist));
    }
  });

  const endPointer = (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 1) {
      const pt = Array.from(activePointers.values())[0];
      dragLast = { x: pt.x, y: pt.y };
    } else {
      dragLast = null;
    }
  };
  cropperStage.addEventListener("pointerup", endPointer);
  cropperStage.addEventListener("pointercancel", endPointer);

  zoomSlider.addEventListener("input", () => setZoomValue(parseFloat(zoomSlider.value)));
  zoomPresets.forEach((b) => b.addEventListener("click", () => setZoomValue(parseFloat(b.dataset.zoom))));
  btnCropReset.addEventListener("click", () => { cropPanX = 0; cropPanY = 0; setZoomValue(1.0); });
  btnCropCancel.addEventListener("click", () => { closeCropper(); setExtraAngleMode(false); setStatus("Crop cancelled."); });

  // ---------------- Tensor Preprocessing & Inference ----------------
  function preprocessSourceToNCHW(source, srcW, srcH, modelSpec, useDirectSquare) {
    const imgSize = modelSpec.input_size;
    const resizeShort = modelSpec.resize_short_side;
    const mean = catalog.mean;
    const std = catalog.std;

    preprocessCanvas.width = imgSize;
    preprocessCanvas.height = imgSize;
    preprocessCtx.imageSmoothingEnabled = true;
    preprocessCtx.imageSmoothingQuality = "high";
    preprocessCtx.clearRect(0, 0, imgSize, imgSize);

    if (useDirectSquare) {
      preprocessCtx.drawImage(source, 0, 0, srcW, srcH, 0, 0, imgSize, imgSize);
    } else {
      const shortSide = Math.min(srcW, srcH);
      const scale = resizeShort / shortSide;
      const cropW = imgSize / scale;
      const cropH = imgSize / scale;
      const sx = (srcW - cropW) / 2;
      const sy = (srcH - cropH) / 2;
      preprocessCtx.drawImage(source, sx, sy, cropW, cropH, 0, 0, imgSize, imgSize);
    }

    const { data } = preprocessCtx.getImageData(0, 0, imgSize, imgSize);
    const plane = imgSize * imgSize;
    const nchw = new Float32Array(3 * plane);
    const m0 = mean[0], m1 = mean[1], m2 = mean[2];
    const s0 = std[0], s1 = std[1], s2 = std[2];

    for (let i = 0; i < plane; i++) {
      const p = i * 4;
      nchw[i] = (data[p] / 255.0 - m0) / s0;
      nchw[plane + i] = (data[p + 1] / 255.0 - m1) / s1;
      nchw[2 * plane + i] = (data[p + 2] / 255.0 - m2) / s2;
    }
    return nchw;
  }

  function softmax(logits) {
    let maxV = -Infinity;
    for (let i = 0; i < logits.length; i++) if (logits[i] > maxV) maxV = logits[i];
    const out = new Float32Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
      const e = Math.exp(logits[i] - maxV);
      out[i] = e;
      sum += e;
    }
    for (let i = 0; i < logits.length; i++) out[i] /= sum;
    return out;
  }

  async function runModelOnBlob(modelKey, blob, useDirectSquare) {
    const spec = catalog.models[modelKey];
    const sess = await loadExclusiveSession(modelKey);
    const decoded = await decodeImageSource(blob);
    let inTensor = null;
    let outputs = null;

    try {
      const nchw = preprocessSourceToNCHW(decoded.source, decoded.width, decoded.height, spec, useDirectSquare);
      decoded.cleanup();
      inTensor = new ort.Tensor("float32", nchw, [1, 3, spec.input_size, spec.input_size]);
      const t0 = performance.now();
      outputs = await sess.run({ [sess.inputNames[0]]: inTensor });
      const latencyMs = performance.now() - t0;
      return { probs: softmax(outputs[sess.outputNames[0]].data), latencyMs };
    } finally {
      decoded.cleanup();
      if (inTensor && typeof inTensor.dispose === "function") try { inTensor.dispose(); } catch (_e) {}
      if (outputs) {
        for (const k of Object.keys(outputs)) {
          if (outputs[k] && typeof outputs[k].dispose === "function") try { outputs[k].dispose(); } catch (_e) {}
        }
      }
    }
  }

  // ---------------- Confidence-Weighted Hybrid Fusion & Genus Rollup ----------------
  function averageProbArrays(arrays) {
    if (!arrays.length) return null;
    const len = arrays[0].length;
    const avg = new Float32Array(len);
    for (const arr of arrays) for (let i = 0; i < len; i++) avg[i] += arr[i];
    const inv = 1.0 / arrays.length;
    for (let i = 0; i < len; i++) avg[i] *= inv;
    return avg;
  }

  function maxProb(arr) {
    if (!arr || !arr.length) return 0;
    let m = 0;
    for (let i = 0; i < arr.length; i++) if (arr[i] > m) m = arr[i];
    return m;
  }

  function mergeAndRankPredictions(neAvg, globalAvg) {
    const bySci = new Map();

    // Adaptive confidence-weighted fusion so an uncertain NE model doesn't dilute a 94% Global plant match
    let wNE = 1.0;
    let wGL = 1.0;
    if (neAvg && globalAvg) {
      const pNE = maxProb(neAvg);
      const pGL = maxProb(globalAvg);
      const sNE = 0.08 + pNE * pNE * 1.12; // subtle NE regional preference when both agree
      const sGL = 0.08 + pGL * pGL;
      const tot = sNE + sGL;
      wNE = sNE / tot;
      wGL = sGL / tot;
    }

    const addEntries = (probs, items, weight, sourceTag) => {
      if (!probs) return;
      for (let i = 0; i < probs.length; i++) {
        const p = probs[i];
        if (p < 0.0005) continue;
        const it = items[i];
        const key = it.scientific_name.toLowerCase();
        const regionalBoost = (activeEngineMode === "hybrid" && it.ne_regional) ? 1.06 : 1.0;
        const score = p * weight * regionalBoost;

        if (bySci.has(key)) {
          const ex = bySci.get(key);
          ex.score += score;
          ex.sources.add(sourceTag);
          if (!ex.caution && it.caution) ex.caution = it.caution;
        } else {
          bySci.set(key, { ...it, score, sources: new Set([sourceTag]) });
        }
      }
    };

    if (neAvg && globalAvg) {
      addEntries(neAvg, catalog.models.ne.items, wNE, "NE");
      addEntries(globalAvg, catalog.models.global.items, wGL, "Global");
    } else if (neAvg) {
      addEntries(neAvg, catalog.models.ne.items, 1.0, "NE");
    } else if (globalAvg) {
      addEntries(globalAvg, catalog.models.global.items, 1.0, "Global");
    }

    const list = Array.from(bySci.values());
    let totalScore = 0;
    for (const x of list) totalScore += x.score;
    const norm = totalScore > 0 ? totalScore : 1;
    for (const x of list) x.probability = x.score / norm;
    list.sort((a, b) => b.probability - a.probability);

    const genusMap = new Map();
    for (const item of list) {
      const g = item.genus || "Unknown";
      const cur = genusMap.get(g) || { genus: g, family: item.family, category: item.category, prob: 0 };
      cur.prob += item.probability;
      if (!cur.family && item.family) cur.family = item.family;
      genusMap.set(g, cur);
    }
    const topGenus = Array.from(genusMap.values()).sort((a, b) => b.prob - a.prob)[0] || null;
    return { top5: list.slice(0, 5), topGenus };
  }

  function clearAllAngles() {
    angleItems = [];
    setExtraAngleMode(false);
    renderAnglesStrip();
    resultsCard.hidden = true;
    setStatus("Ready. Snap a photo or pick from your Photo Library.");
  }

  btnNewId.addEventListener("click", clearAllAngles);
  btnCancelExtra.addEventListener("click", () => setExtraAngleMode(false));

  function renderAnglesStrip() {
    if (!angleItems.length) {
      anglesWrap.hidden = true;
      return;
    }
    anglesWrap.hidden = false;
    anglesLabel.textContent = angleItems.length === 1 ? "1 angle captured" : `${angleItems.length} angles combined`;
    anglesStrip.innerHTML = "";
    angleItems.forEach((item, idx) => {
      const div = document.createElement("div");
      div.className = "angle-chip";
      div.innerHTML = `<img src="${item.thumbUrl}" alt="Angle ${idx + 1}"><button class="angle-remove" type="button" aria-label="Remove angle">×</button>`;
      div.querySelector(".angle-remove").addEventListener("click", () => {
        angleItems.splice(idx, 1);
        renderAnglesStrip();
        if (angleItems.length) recomputeAndRenderAngles();
        else clearAllAngles();
      });
      anglesStrip.appendChild(div);
    });
    const addBtn = document.createElement("button");
    addBtn.className = "angle-add-btn";
    addBtn.type = "button";
    addBtn.textContent = "+ Angle";
    addBtn.addEventListener("click", () => setExtraAngleMode(true));
    anglesStrip.appendChild(addBtn);
  }

  async function recomputeAndRenderAngles() {
    if (!angleItems.length) return;
    setBusy(true);
    let totalMs = 0;

    try {
      const needNE = activeEngineMode === "ne" || activeEngineMode === "hybrid";
      const needGlobalDirect = activeEngineMode === "global";

      if (needNE) {
        for (const item of angleItems) {
          if (!item.neProbs) {
            setStatus("Running NE Trail specialist locally (WASM)…");
            const r = await runModelOnBlob("ne", item.blob256, true);
            item.neProbs = r.probs;
            totalMs += r.latencyMs;
          }
        }
      }

      const neAvg = needNE ? averageProbArrays(angleItems.map((x) => x.neProbs).filter(Boolean)) : null;

      // In Hybrid mode: skip Global ONLY if NE is strongly confident (>= 0.72) OR has a solid mushroom match (>= 0.45)
      let runGlobalNow = needGlobalDirect;
      if (activeEngineMode === "hybrid" && neAvg) {
        let bestIdx = 0;
        for (let i = 1; i < neAvg.length; i++) if (neAvg[i] > neAvg[bestIdx]) bestIdx = i;
        const bestItem = catalog.models.ne.items[bestIdx];
        const isStrongMushroom = bestItem.category === "Mushroom" && neAvg[bestIdx] >= 0.45;
        if (neAvg[bestIdx] < 0.72 && !isStrongMushroom) {
          runGlobalNow = true;
        }
      }

      if (runGlobalNow) {
        for (const item of angleItems) {
          if (!item.globalProbs) {
            setStatus("Checking Global Flora (1,081 Pl@ntNet species) locally…");
            const r = await runModelOnBlob("global", item.blob256, true);
            item.globalProbs = r.probs;
            totalMs += r.latencyMs;
          }
        }
      }

      const globalAvg = runGlobalNow
        ? averageProbArrays(angleItems.map((x) => x.globalProbs).filter(Boolean))
        : null;

      const { top5, topGenus } = mergeAndRankPredictions(
        activeEngineMode === "global" ? null : neAvg,
        globalAvg
      );

      renderResults(top5, topGenus, totalMs, angleItems.length, Boolean(neAvg && globalAvg));
      setStatus(
        angleItems.length > 1
          ? `Combined ${angleItems.length} angles locally — 100% on-device.`
          : "Done — 100% local on-device inference."
      );
    } catch (err) {
      console.error(err);
      setStatus(`Inference error: ${err.message || err}`);
    } finally {
      setBusy(false);
    }
  }

  function renderResults(top5, topGenus, latencyMs, angleCount, usedFusion) {
    const spThresh = catalog.species_conf_threshold || 0.55;
    const gThresh = catalog.genus_conf_threshold || 0.72;
    const best = top5[0];
    const speciesUncertain = !best || best.probability < spThresh;

    resultsTitle.textContent = angleCount > 1 ? `Top Matches (${angleCount} Angles)` : "Top Matches";
    const modeTag = usedFusion ? "Hybrid Fusion" : (activeEngineMode === "global" ? "Global 1,081" : "NE Trail");
    latencyTag.textContent = `${latencyMs > 0 ? latencyMs.toFixed(0) + " ms · " : ""}${modeTag}`;

    if (speciesUncertain && topGenus && topGenus.prob >= gThresh) {
      genusCard.hidden = false;
      genusCard.innerHTML =
        `<strong>Genus-Level Match: <em>${escapeHtml(topGenus.genus)}</em> (${(topGenus.prob * 100).toFixed(0)}%)</strong><br>` +
        `Closely related species share traits here. Tap <strong>+ Add Angle</strong> (e.g., bark, stem, or underside) to narrow down the species.`;
      unknownBox.hidden = true;
    } else if (speciesUncertain) {
      genusCard.hidden = true;
      unknownBox.hidden = false;
      unknownBox.innerHTML =
        `<strong>Unknown / Low Confidence</strong>` +
        `Top match is below ${Math.round(spThresh * 100)}%. Try zooming closer on a single leaf/flower/cap or adding another angle.`;
    } else {
      genusCard.hidden = true;
      unknownBox.hidden = true;
    }

    candidatesList.innerHTML = "";
    top5.forEach((item, rank) => {
      const pct = (item.probability * 100).toFixed(1);
      const card = document.createElement("div");
      card.className = "candidate" + (rank === 0 && !speciesUncertain ? " top-match" : "");
      card.addEventListener("click", () => openSpeciesModal(item));

      const neBadge = item.ne_regional ? `<span class="badge badge-ne">NE Regional</span>` : "";
      const toxicBadge = item.caution ? `<span class="badge badge-toxic">CAUTION</span>` : "";
      const srcBadge = `<span class="badge">${Array.from(item.sources).join("+")}</span>`;
      const famHtml = item.family ? `<span>${escapeHtml(item.family)}</span>` : "";
      const cautionHtml = item.caution ? `<div class="caution-note">⚠️ ${escapeHtml(item.caution)}</div>` : "";

      card.innerHTML = `
        <div class="candidate-row">
          <span class="candidate-name">${rank + 1}. ${escapeHtml(item.common_name)}</span>
          <span class="candidate-prob">${pct}%</span>
        </div>
        <div class="candidate-sub">
          <em>${escapeHtml(item.scientific_name)}</em>
          <span class="badge">${escapeHtml(item.category)}</span>
          ${neBadge}${toxicBadge}${srcBadge}${famHtml}
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, Math.min(100, item.probability * 100)).toFixed(1)}%"></div></div>
        ${cautionHtml}
      `;
      candidatesList.appendChild(card);
    });

    lastResultSummary = best
      ? {
          common_name: best.common_name,
          scientific_name: best.scientific_name,
          genus: best.genus,
          category: best.category,
          probability: best.probability,
          top3: top5.slice(0, 3).map((x) => ({ common: x.common_name, sci: x.scientific_name, prob: Number(x.probability.toFixed(3)) })),
          engineMode: modeTag,
          thumbUrl: angleItems[0] ? angleItems[0].thumbUrl : "",
          angleCount,
          caution: best.caution || "",
        }
      : null;

    saveDrawer.hidden = true;
    pendingGps = null;
    gpsStatus.textContent = "";
    sightingNoteInput.value = "";
    resultsCard.hidden = false;
  }

  btnCropConfirm.addEventListener("click", async () => {
    if (isBusy || !cropDecoded) return;
    setBusy(true);
    try {
      const { blob, thumbUrl } = await exportCroppedSquareBlob(256);
      closeCropper();
      if (!addingExtraAngle) angleItems = [];
      setExtraAngleMode(false);
      angleItems.push({ thumbUrl, blob256: blob, neProbs: null, globalProbs: null });
      renderAnglesStrip();
      await recomputeAndRenderAngles();
    } catch (err) {
      console.error(err);
      setStatus(`Crop error: ${err.message || err}`);
      setBusy(false);
    }
  });

  // ---------------- Field Guide ----------------
  function refreshGuideFilter() {
    const q = guideQuery.trim().toLowerCase();
    guideFiltered = unifiedGuide.filter((item) => {
      if (guideFilter === "ne" && !item.ne_regional) return false;
      if (guideFilter === "plant" && item.category !== "Plant") return false;
      if (guideFilter === "mushroom" && item.category !== "Mushroom") return false;
      if (guideFilter === "toxic" && !item.caution) return false;
      if (guideFilter === "global" && !item.inGlobal) return false;
      if (!q) return true;
      return (
        item.common_name.toLowerCase().includes(q) ||
        item.scientific_name.toLowerCase().includes(q) ||
        item.genus.toLowerCase().includes(q) ||
        item.family.toLowerCase().includes(q)
      );
    });
    guideCount.textContent = `Showing ${guideFiltered.length.toLocaleString()} of ${unifiedGuide.length.toLocaleString()} offline species`;
    guideList.innerHTML = "";
    guideRenderedCount = 0;
    renderNextGuidePage();
  }

  function renderNextGuidePage() {
    const end = Math.min(guideFiltered.length, guideRenderedCount + GUIDE_PAGE_SIZE);
    const frag = document.createDocumentFragment();
    for (let i = guideRenderedCount; i < end; i++) {
      const it = guideFiltered[i];
      const div = document.createElement("div");
      div.className = "guide-item";
      div.addEventListener("click", () => openSpeciesModal(it));
      const neB = it.ne_regional ? `<span class="badge badge-ne">NE</span>` : "";
      const toxB = it.caution ? `<span class="badge badge-toxic">TOXIC</span>` : "";
      div.innerHTML = `
        <div class="guide-item-head">
          <strong>${escapeHtml(it.common_name)}</strong>
          <span class="badge">${escapeHtml(it.category)}</span>
        </div>
        <div class="guide-item-meta">
          <em>${escapeHtml(it.scientific_name)}</em>
          ${it.family ? `<span>· ${escapeHtml(it.family)}</span>` : ""}
          ${neB}${toxB}
        </div>
        ${it.caution ? `<div class="caution-note">${escapeHtml(it.caution)}</div>` : ""}
      `;
      frag.appendChild(div);
    }
    guideList.appendChild(frag);
    guideRenderedCount = end;
    btnGuideMore.hidden = guideRenderedCount >= guideFiltered.length;
    btnGuideMore.textContent = `Load More (${guideFiltered.length - guideRenderedCount} remaining)`;
  }

  let searchTimer = null;
  guideSearch.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { guideQuery = guideSearch.value; refreshGuideFilter(); }, 120);
  });

  guideFilters.forEach((chip) => {
    chip.addEventListener("click", () => {
      guideFilters.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      guideFilter = chip.dataset.filter;
      refreshGuideFilter();
    });
  });

  btnGuideMore.addEventListener("click", renderNextGuidePage);

  // ---------------- Offline IndexedDB Sightings Journal ----------------
  function openSightingsDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE, { keyPath: "id", autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveSightingRecord(rec) {
    const db = await openSightingsDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).add(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getAllSightings() {
    const db = await openSightingsDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readonly");
      const req = tx.objectStore(DB_STORE).getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.timestamp - a.timestamp));
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteSightingRecord(id) {
    const db = await openSightingsDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function renderSightings() {
    try {
      const items = await getAllSightings();
      navSightingsLabel.textContent = items.length ? `Sightings (${items.length})` : "Sightings";
      if (!items.length) {
        sightingsList.innerHTML = `<p class="meta-tag">No sightings saved yet. Identify a plant or mushroom and tap <strong>★ Save Sighting</strong>.</p>`;
        return;
      }
      sightingsList.innerHTML = "";
      for (const s of items) {
        const dt = new Date(s.timestamp).toLocaleString();
        const gpsStr = s.gps ? ` · 📍 ${s.gps.lat.toFixed(4)}, ${s.gps.lng.toFixed(4)}` : "";
        const card = document.createElement("div");
        card.className = "sighting-card";
        card.innerHTML = `
          ${s.thumbUrl ? `<img class="sighting-thumb" src="${s.thumbUrl}" alt="">` : ""}
          <div class="sighting-body">
            <div class="sighting-title">${escapeHtml(s.common_name)} (${(s.probability * 100).toFixed(0)}%)</div>
            <div class="sighting-meta"><em>${escapeHtml(s.scientific_name)}</em> · ${escapeHtml(s.category)}</div>
            <div class="sighting-meta">${escapeHtml(dt)}${escapeHtml(gpsStr)}</div>
            ${s.note ? `<div class="sighting-note">${escapeHtml(s.note)}</div>` : ""}
            <div class="sighting-actions">
              <button class="btn btn-danger-ghost btn-xs" type="button">Delete</button>
            </div>
          </div>
        `;
        card.querySelector("button").addEventListener("click", async () => {
          if (!confirm(`Delete sighting "${s.common_name}"?`)) return;
          await deleteSightingRecord(s.id);
          renderSightings();
        });
        sightingsList.appendChild(card);
      }
    } catch (err) {
      sightingsList.innerHTML = `<p class="meta-tag">IndexedDB error: ${escapeHtml(err.message)}</p>`;
    }
  }

  btnSaveSighting.addEventListener("click", () => { saveDrawer.hidden = !saveDrawer.hidden; });

  btnGpsTag.addEventListener("click", () => {
    if (!("geolocation" in navigator)) { gpsStatus.textContent = "GPS unavailable on this browser."; return; }
    gpsStatus.textContent = "Reading on-device GPS…";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pendingGps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        gpsStatus.textContent = `GPS locked: ${pendingGps.lat.toFixed(5)}, ${pendingGps.lng.toFixed(5)}`;
      },
      (err) => { gpsStatus.textContent = `GPS error: ${err.message}`; },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  btnConfirmSave.addEventListener("click", async () => {
    if (!lastResultSummary) return;
    await saveSightingRecord({
      ...lastResultSummary,
      note: sightingNoteInput.value.trim(),
      gps: pendingGps,
      timestamp: Date.now(),
    });
    saveDrawer.hidden = true;
    setStatus("✓ Saved to your offline Sightings Journal!");
    renderSightings();
  });

  btnExportLog.addEventListener("click", async () => {
    const items = await getAllSightings();
    const cleaned = items.map(({ thumbUrl, ...rest }) => rest);
    const blob = new Blob([JSON.stringify(cleaned, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tiny_nature_ne_sightings_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // ---------------- Dual-Engine Offline Parity Self-Test ----------------
  async function runDualOfflineSelfTest() {
    if (isBusy) return;
    setBusy(true);
    qaBox.className = "qa-box visible";
    qaBox.textContent = "Testing both local WASM engines against Colab Python references…";

    try {
      if (!catalog) await loadCatalog();
      const lines = [];
      let allPassed = true;

      for (const key of ["ne", "global"]) {
        const spec = catalog.models[key];
        const ref = spec.qa;
        const resp = await fetch(ref.image_path);
        if (!resp.ok) throw new Error(`Missing ${ref.image_path}`);
        const blob = await resp.blob();
        const { probs, latencyMs } = await runModelOnBlob(key, blob, false);

        let topIdx = 0;
        for (let i = 1; i < probs.length; i++) if (probs[i] > probs[topIdx]) topIdx = i;
        const actual = spec.items[topIdx];
        const ok = topIdx === ref.expected_index;
        if (!ok) allPassed = false;
        lines.push(
          `<strong>${key === "ne" ? "NE Trail (" + spec.items.length + ")" : "Global Pl@ntNet (1,081)"}: ${ok ? "PASS ✓" : "MISMATCH ✗"}</strong><br>` +
          `Python: ${escapeHtml(ref.expected_common)} (${(ref.expected_prob * 100).toFixed(1)}%) · ` +
          `WASM: ${escapeHtml(actual.common_name)} (${(probs[topIdx] * 100).toFixed(1)}%) · ${latencyMs.toFixed(0)} ms`
        );
      }

      qaBox.className = `qa-box visible ${allPassed ? "pass" : "fail"}`;
      qaBox.innerHTML = lines.join("<br><br>");
    } catch (err) {
      qaBox.className = "qa-box visible fail";
      qaBox.textContent = `Self-Test Error: ${err.message || err}`;
    } finally {
      setBusy(false);
    }
  }

  // ---------------- Event Wiring ----------------
  navBtns.forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

  segBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (isBusy) return;
      segBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeEngineMode = btn.dataset.engine;
      if (angleItems.length) recomputeAndRenderAngles();
    });
  });

  btnCamera.addEventListener("click", () => { cameraInput.value = ""; cameraInput.click(); });
  btnGallery.addEventListener("click", () => { galleryInput.value = ""; galleryInput.click(); });
  btnAddAngle.addEventListener("click", () => setExtraAngleMode(true));

  cameraInput.addEventListener("change", (e) => { if (e.target.files[0]) openCropperForFile(e.target.files[0]); });
  galleryInput.addEventListener("change", (e) => { if (e.target.files[0]) openCropperForFile(e.target.files[0]); });
  btnQa.addEventListener("click", runDualOfflineSelfTest);

  // ---------------- Boot ----------------
  (async () => {
    try {
      if (localStorage.getItem("tiny_nature_theme") === "daylight") applyTheme("daylight");
    } catch (_e) {}

    try {
      initOfflineSupport();
      await loadCatalog();
      renderSightings();
      const params = new URLSearchParams(location.search);
      if (params.get("qa") === "1") {
        switchTab("guide");
        await runDualOfflineSelfTest();
      }
    } catch (err) {
      console.error(err);
      setStatus(`Startup error: ${err.message || err}`);
    }
  })();
})();
