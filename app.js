/* Tiny Nature NE — Low-RAM Offline Browser Inference Engine */
(() => {
  "use strict";

  const REQUIRED_CACHE_URLS = [
    "./index.html",
    "./app.js",
    "./vendor/ort.wasm.min.js",
    "./vendor/ort-wasm-simd-threaded.mjs",
    "./vendor/ort-wasm-simd-threaded.wasm",
    "./model/nature_tiny_int8.onnx",
    "./model/species_labels.json",
  ];

  // DOM references
  const offlinePill = document.getElementById("offline-pill");
  const iosHint = document.getElementById("ios-hint");
  const regionSubtitle = document.getElementById("region-subtitle");
  const btnCamera = document.getElementById("btn-camera");
  const btnGallery = document.getElementById("btn-gallery");
  const cameraInput = document.getElementById("camera-input");
  const galleryInput = document.getElementById("gallery-input");
  const previewWrap = document.getElementById("preview-wrap");
  const previewImg = document.getElementById("preview-img");
  const runtimeMsg = document.getElementById("runtime-msg");
  const resultsCard = document.getElementById("results-card");
  const latencyTag = document.getElementById("latency-tag");
  const unknownBox = document.getElementById("unknown-box");
  const candidatesList = document.getElementById("candidates-list");
  const speciesDrawerSummary = document.getElementById("species-drawer-summary");
  const speciesListEl = document.getElementById("species-list");
  const btnQa = document.getElementById("btn-qa");
  const qaBox = document.getElementById("qa-box");
  const footerMeta = document.getElementById("footer-meta");
  const preprocessCanvas = document.getElementById("preprocess-canvas");
  const preprocessCtx = preprocessCanvas.getContext("2d", { willReadFrequently: true });

  // App state
  let modelConfig = null;
  let ortSession = null;
  let sessionPromise = null;
  let isBusy = false;

  // Configure ONNX Runtime Web for maximum iOS Safari stability (no COOP/COEP needed, low RAM)
  function configureOrtEnv() {
    if (typeof ort === "undefined" || !ort.env || !ort.env.wasm) {
      throw new Error("Local onnxruntime-web WASM runtime failed to load.");
    }
    // Absolute URL prevents dynamic .mjs import failures on GitHub Pages subpaths
    ort.env.wasm.wasmPaths = new URL("./vendor/", location.href).href;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
  }

  // Singleton InferenceSession (created once and reused across all photos)
  async function getSession() {
    if (ortSession) return ortSession;
    if (!sessionPromise) {
      configureOrtEnv();
      setStatusMessage("Initializing local WASM AI model (first run ~1–2s)…");
      sessionPromise = ort.InferenceSession.create("./model/nature_tiny_int8.onnx", {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
        enableCpuMemArena: false,
        enableMemPattern: false,
      })
        .then((sess) => {
          ortSession = sess;
          return sess;
        })
        .catch((err) => {
          sessionPromise = null;
          throw err;
        });
    }
    return sessionPromise;
  }

  function setStatusMessage(msg) {
    runtimeMsg.textContent = msg;
  }

  function setControlsBusy(busy) {
    isBusy = busy;
    btnCamera.disabled = busy;
    btnGallery.disabled = busy;
    btnQa.disabled = busy;
  }

  // Verify Service Worker + Cache Storage actually hold model & WASM runtime
  async function verifyOfflineReadiness() {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;

    if (!("serviceWorker" in navigator) || !("caches" in window)) {
      offlinePill.textContent = "Online Only";
      offlinePill.className = "status-pill warn";
      return false;
    }

    try {
      const reg = await navigator.serviceWorker.getRegistration("./");
      const swActive = Boolean(reg && (reg.active || navigator.serviceWorker.controller));

      let allCached = true;
      for (const relPath of REQUIRED_CACHE_URLS) {
        const hit = await caches.match(new URL(relPath, location.href).href, { ignoreSearch: true });
        if (!hit) {
          allCached = false;
          break;
        }
      }

      if (swActive && allCached) {
        offlinePill.textContent = "Ready Offline ✓";
        offlinePill.className = "status-pill ready";
        if (isStandalone && iosHint) {
          iosHint.hidden = true;
        }
        return true;
      }

      offlinePill.textContent = navigator.onLine ? "Caching Assets…" : "Cache Incomplete";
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
        const onStateChange = () => {
          verifyOfflineReadiness();
        };
        if (reg.installing) reg.installing.addEventListener("statechange", onStateChange);
        if (reg.waiting) reg.waiting.addEventListener("statechange", onStateChange);
        reg.addEventListener("updatefound", () => {
          if (reg.installing) reg.installing.addEventListener("statechange", onStateChange);
        });
        navigator.serviceWorker.addEventListener("controllerchange", onStateChange);
      } catch (err) {
        console.warn("SW registration skipped:", err);
      }
    }

    await verifyOfflineReadiness();
    setTimeout(verifyOfflineReadiness, 1800);
  }

  // Load species_labels.json metadata
  async function loadMetadata() {
    const resp = await fetch("./model/species_labels.json");
    if (!resp.ok) {
      throw new Error("Could not load ./model/species_labels.json");
    }
    modelConfig = await resp.json();

    if (modelConfig.input_size) {
      preprocessCanvas.width = modelConfig.input_size;
      preprocessCanvas.height = modelConfig.input_size;
    }

    regionSubtitle.textContent = `${modelConfig.region_name || "Northeast USA"} · On-Device`;
    speciesDrawerSummary.textContent = `Supported Species (${modelConfig.classes.length} Northeast USA)`;
    footerMeta.textContent =
      `Pure WASM (ORT ${modelConfig.ort_web_version || "1.22.0"}) · ` +
      `${modelConfig.input_size}×${modelConfig.input_size} INT8 (${modelConfig.model_size_mb} MB) · Zero CDNs`;

    speciesListEl.innerHTML = "";
    for (const cls of modelConfig.classes) {
      const li = document.createElement("li");
      li.className = "species-item";
      li.innerHTML =
        `<span><strong>${escapeHtml(cls.common_name)}</strong> <em>${escapeHtml(cls.scientific_name)}</em></span>` +
        `<span class="cat-badge">${escapeHtml(cls.category)}</span>`;
      speciesListEl.appendChild(li);
    }

    setStatusMessage("Ready. Take a photo or pick one from your library.");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Decode image blob cleanly with EXIF orientation support and guaranteed cleanup
  async function decodeImageSource(blob) {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
        let closed = false;
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => {
            if (!closed) {
              closed = true;
              try { bitmap.close(); } catch (_e) {}
            }
          },
        };
      } catch (_fallbackErr) {
        // Fall through to HTMLImageElement for older Safari builds
      }
    }

    const objUrl = URL.createObjectURL(blob);
    let revoked = false;
    const revokeOnce = () => {
      if (!revoked) {
        revoked = true;
        URL.revokeObjectURL(objUrl);
      }
    };

    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not decode selected image."));
        el.src = objUrl;
      });
      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: revokeOnce,
      };
    } catch (err) {
      revokeOnce();
      throw err;
    }
  }

  // Render a small downscaled preview (<= 480px) so iOS Safari does not retain 12MP bitmaps in DOM
  function updateLowRamPreview(source, srcW, srcH) {
    const maxDim = 480;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const pw = Math.max(1, Math.round(srcW * scale));
    const ph = Math.max(1, Math.round(srcH * scale));
    const tmp = document.createElement("canvas");
    tmp.width = pw;
    tmp.height = ph;
    const tctx = tmp.getContext("2d");
    tctx.drawImage(source, 0, 0, pw, ph);
    previewImg.src = tmp.toDataURL("image/jpeg", 0.85);
    previewWrap.classList.add("visible");
    tmp.width = 0;
    tmp.height = 0;
  }

  // Pixel-exact preprocessing matching PyTorch val_transform:
  // 1) Aspect-preserving resize so short side = 184
  // 2) Center crop 160x160
  // 3) RGB / 255.0 -> ImageNet mean/std normalization -> NCHW Float32Array
  function preprocessToFloat32NCHW(source, srcW, srcH) {
    const imgSize = modelConfig.input_size || 160;
    const resizeShortSide = modelConfig.resize_short_side || 184;
    const mean = modelConfig.mean || [0.485, 0.456, 0.406];
    const std = modelConfig.std || [0.229, 0.224, 0.225];

    const shortSide = Math.min(srcW, srcH);
    const scale = resizeShortSide / shortSide;
    const cropW = imgSize / scale;
    const cropH = imgSize / scale;
    const sx = (srcW - cropW) / 2;
    const sy = (srcH - cropH) / 2;

    preprocessCtx.imageSmoothingEnabled = true;
    preprocessCtx.imageSmoothingQuality = "high";
    preprocessCtx.clearRect(0, 0, imgSize, imgSize);
    preprocessCtx.drawImage(source, sx, sy, cropW, cropH, 0, 0, imgSize, imgSize);

    const { data } = preprocessCtx.getImageData(0, 0, imgSize, imgSize);
    const planeSize = imgSize * imgSize;
    const nchw = new Float32Array(3 * planeSize);

    const m0 = mean[0], m1 = mean[1], m2 = mean[2];
    const s0 = std[0], s1 = std[1], s2 = std[2];

    for (let i = 0; i < planeSize; i++) {
      const p = i * 4;
      nchw[i] = (data[p] / 255.0 - m0) / s0;
      nchw[planeSize + i] = (data[p + 1] / 255.0 - m1) / s1;
      nchw[2 * planeSize + i] = (data[p + 2] / 255.0 - m2) / s2;
    }

    return nchw;
  }

  function softmax(logits) {
    let maxVal = -Infinity;
    for (let i = 0; i < logits.length; i++) {
      if (logits[i] > maxVal) maxVal = logits[i];
    }
    const exps = new Float32Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
      const v = Math.exp(logits[i] - maxVal);
      exps[i] = v;
      sum += v;
    }
    for (let i = 0; i < logits.length; i++) {
      exps[i] /= sum;
    }
    return exps;
  }

  async function classifyBlob(blob, { showPreview = true } = {}) {
    if (!modelConfig) await loadMetadata();
    const sess = await getSession();

    const decoded = await decodeImageSource(blob);
    let inputTensor = null;
    let outputs = null;

    try {
      if (showPreview) {
        updateLowRamPreview(decoded.source, decoded.width, decoded.height);
      }

      const imgSize = modelConfig.input_size || 160;
      const nchwData = preprocessToFloat32NCHW(decoded.source, decoded.width, decoded.height);
      // Free decoded bitmap immediately before running WASM inference
      decoded.cleanup();

      const inputName = sess.inputNames[0];
      const outputName = sess.outputNames[0];
      inputTensor = new ort.Tensor("float32", nchwData, [1, 3, imgSize, imgSize]);

      const t0 = performance.now();
      outputs = await sess.run({ [inputName]: inputTensor });
      const latencyMs = performance.now() - t0;

      const logits = outputs[outputName].data;
      const probs = softmax(logits);

      const ranked = modelConfig.classes
        .map((cls, idx) => ({ ...cls, probability: probs[idx] || 0 }))
        .sort((a, b) => b.probability - a.probability);

      return {
        top3: ranked.slice(0, 3),
        latencyMs,
      };
    } finally {
      decoded.cleanup();
      if (inputTensor && typeof inputTensor.dispose === "function") {
        try { inputTensor.dispose(); } catch (_e) {}
      }
      if (outputs) {
        for (const key of Object.keys(outputs)) {
          if (outputs[key] && typeof outputs[key].dispose === "function") {
            try { outputs[key].dispose(); } catch (_e) {}
          }
        }
      }
    }
  }

  function renderResults(top3, latencyMs) {
    const threshold = modelConfig.confidence_threshold || 0.70;
    const best = top3[0];
    const isUnknown = !best || best.probability < threshold;

    latencyTag.textContent = `${latencyMs.toFixed(1)} ms (local WASM)`;
    unknownBox.hidden = !isUnknown;
    candidatesList.innerHTML = "";

    top3.forEach((item, rank) => {
      const pct = (item.probability * 100).toFixed(1);
      const card = document.createElement("div");
      card.className = "candidate" + (rank === 0 && !isUnknown ? " top-match" : "");

      const cautionHtml = item.caution
        ? `<div class="caution-note">${escapeHtml(item.caution)}</div>`
        : "";

      card.innerHTML = `
        <div class="candidate-row">
          <span class="candidate-name">${rank + 1}. ${escapeHtml(item.common_name)}</span>
          <span class="candidate-prob">${pct}%</span>
        </div>
        <div class="candidate-sub">
          <em>${escapeHtml(item.scientific_name)}</em>
          <span class="cat-badge">${escapeHtml(item.category)}</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width: ${Math.max(2, Math.min(100, item.probability * 100)).toFixed(1)}%"></div>
        </div>
        ${cautionHtml}
      `;
      candidatesList.appendChild(card);
    });

    resultsCard.hidden = false;
  }

  async function handleFileSelection(file) {
    if (!file || isBusy) return;
    setControlsBusy(true);
    setStatusMessage("Running local 160×160 WASM inference…");
    try {
      const { top3, latencyMs } = await classifyBlob(file, { showPreview: true });
      renderResults(top3, latencyMs);
      setStatusMessage("Done — 100% local on-device inference.");
    } catch (err) {
      console.error(err);
      setStatusMessage(`Inference error: ${err.message || err}`);
    } finally {
      setControlsBusy(false);
    }
  }

  // Offline Parity Self-Test against Colab Python ONNX reference
  async function runOfflineSelfTest() {
    if (isBusy) return;
    setControlsBusy(true);
    qaBox.className = "qa-box visible";
    qaBox.textContent = "Running offline WASM parity check on bundled qa_sample.jpg…";

    try {
      if (!modelConfig) await loadMetadata();
      const ref = modelConfig.qa_reference;
      if (!ref || !ref.image_path) {
        throw new Error("No QA reference metadata found in species_labels.json.");
      }

      const resp = await fetch(ref.image_path);
      if (!resp.ok) throw new Error(`Failed to load ${ref.image_path}`);
      const blob = await resp.blob();

      const { top3, latencyMs } = await classifyBlob(blob, { showPreview: true });
      renderResults(top3, latencyMs);

      const actual = top3[0];
      const passed = actual.index === ref.expected_class_index;
      const pyPct = (ref.expected_probability * 100).toFixed(1);
      const jsPct = (actual.probability * 100).toFixed(1);
      const diffPct = Math.abs(actual.probability - ref.expected_probability) * 100;

      qaBox.className = `qa-box visible ${passed ? "pass" : "fail"}`;
      qaBox.innerHTML =
        `<strong>${passed ? "SELF-TEST PASSED ✓" : "SELF-TEST MISMATCH ✗"}</strong><br>` +
        `Python ONNX expected: <strong>${escapeHtml(ref.expected_common_name)}</strong> (${pyPct}%)<br>` +
        `Browser WASM actual : <strong>${escapeHtml(actual.common_name)}</strong> (${jsPct}%) · ` +
        `Δ ${diffPct.toFixed(2)} pp · ${latencyMs.toFixed(1)} ms`;
      setStatusMessage(passed ? "Offline self-test verified parity with Colab Python." : "Self-test mismatch — see details below.");
    } catch (err) {
      qaBox.className = "qa-box visible fail";
      qaBox.textContent = `Self-Test Error: ${err.message || err}`;
    } finally {
      setControlsBusy(false);
    }
  }

  // Wire UI events
  btnCamera.addEventListener("click", () => {
    cameraInput.value = "";
    cameraInput.click();
  });
  btnGallery.addEventListener("click", () => {
    galleryInput.value = "";
    galleryInput.click();
  });
  cameraInput.addEventListener("change", (e) => handleFileSelection(e.target.files[0]));
  galleryInput.addEventListener("change", (e) => handleFileSelection(e.target.files[0]));
  btnQa.addEventListener("click", runOfflineSelfTest);

  // Boot app
  (async () => {
    try {
      initOfflineSupport();
      await loadMetadata();
      const params = new URLSearchParams(location.search);
      if (params.get("qa") === "1") {
        await runOfflineSelfTest();
      }
    } catch (err) {
      console.error(err);
      setStatusMessage(`Startup error: ${err.message || err}`);
    }
  })();
})();
