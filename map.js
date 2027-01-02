/* TinyMap: a small offline map of New England. Draws data/map.bin on a canvas. No network, no dependencies. */
(function (root) {
  "use strict";
  const RAD = Math.PI / 180, MAXK = 1.7;
  const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));

  // ---------- Data ----------
  function parse(buf) {
    const u8 = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== "MAP1") throw new Error("This isn\u2019t a map file.");
    const hl = u8[4] | (u8[5] << 8) | (u8[6] << 16) | (u8[7] << 24), head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)));
    const base = 8 + hl, L = {};
    for (const [name, kind, off, len] of head.layers) {
      const b = u8.subarray(base + off, base + off + len);
      if (kind === "I") { L[name] = b; continue; }
      let i = 0;
      const vi = () => { let v = 0, s = 0, c; do { c = b[i++]; v += (c & 127) * 2 ** s; s += 7; } while (c > 127); return v; };
      const zz = () => { const v = vi(); return v & 1 ? -(v + 1) / 2 : v / 2; };
      const n = vi(), out = [];
      if (kind === "T") {
        let x = 0, y = 0;
        for (let f = 0; f < n; f++) { x += zz(); y += zz(); const rank = vi(); out.push({ x, y, rank, name: head.names[vi()] }); }
      } else {
        const two = name === "rivers" || name === "roads";
        for (let f = 0; f < n; f++) {
          const a = vi(), nm = two ? vi() : 0, np = vi();
          let x = 0, y = 0;
          for (let p = 0; p < np; p++) {
            const m = vi(), pts = new Float32Array(m * 2);
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            for (let q = 0; q < m; q++) {
              x += zz(); y += zz(); pts[q * 2] = x; pts[q * 2 + 1] = y;
              if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            }
            out.push({ a, f, name: head.names[nm], pts, x0, y0, x1, y1, last: p === np - 1 });
          }
        }
      }
      L[name] = out;
    }
    const K = head.q / ((head.w[2] - head.w[0]) * RAD), Y1 = merc(head.w[3]);
    return { head, L, w: head.q, h: head.h,
      project: (lat, lng) => ({ x: (lng - head.w[0]) * RAD * K, y: (Y1 - merc(lat)) * K }),
      unproject: (x, y) => ({ lng: head.w[0] + x / K / RAD, lat: (2 * Math.atan(Math.exp(Y1 - y / K)) - Math.PI / 2) / RAD }),
      metres: (lat) => 6378137 * Math.cos(lat * RAD) / K };
  }

  /** Group points closer than `gap` screen pixels. Every point lands in exactly one group. */
  function cluster(pts, k, gap) {
    const left = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y), used = new Set(), out = [], g = gap / k;
    for (let i = 0; i < left.length; i++) {
      if (used.has(i)) continue;
      const grp = [left[i]]; used.add(i);
      for (let j = i + 1; j < left.length && left[j].x - left[i].x <= g; j++) {
        if (!used.has(j) && Math.hypot(left[j].x - left[i].x, left[j].y - left[i].y) <= g) { used.add(j); grp.push(left[j]); }
      }
      out.push({ x: grp.reduce((s, p) => s + p.x, 0) / grp.length, y: grp.reduce((s, p) => s + p.y, 0) / grp.length, items: grp });
    }
    return out;
  }

  /** Roughly New England: used only to say "you're outside this map" kindly. */
  const HOME = [[-73.75, 40.95], [-71.75, 41.1], [-69.75, 41.1], [-69.75, 42.3], [-70.4, 43.1], [-68.5, 43.7], [-66.85, 44.7], [-67.7, 45.75], [-67.7, 47.15], [-68.4, 47.45], [-69.3, 47.5], [-70.35, 46.2], [-71.1, 45.4], [-73.45, 45.1]];
  function inHome(lat, lng) {
    let c = false;
    for (let i = 0, j = HOME.length - 1; i < HOME.length; j = i++) {
      const [xi, yi] = HOME[i], [xj, yj] = HOME[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  const STATE = ["", "ME", "NH", "VT", "MA", "RI", "CT"], FULL = ["", "Maine", "New Hampshire", "Vermont", "Massachusetts", "Rhode Island", "Connecticut"];
  function stateAt(M, x, y) {
    const c = [0, 0, 0, 0, 0, 0, 0];
    for (const p of M.L.land) { if (!p.a || x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) continue; const a = p.pts; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if (a[i + 1] > y !== a[j + 1] > y && x < ((a[j] - a[i]) * (y - a[i + 1])) / (a[j + 1] - a[i + 1]) + a[i]) c[p.a] ^= 1; }
    return c.indexOf(1) < 0 ? 0 : c.indexOf(1);
  }
  /** A place in words: "near Mt Washington, NH", "in Maine" when no named place is close, "" outside the map. */
  function near(M, lat, lng) {
    const { x, y } = M.project(lat, lng), km = M.metres(lat) / 1000;
    const best = (list, most) => { let b = null, d = most / km; for (const p of list || []) { const q = Math.hypot(p.x - x, p.y - y); if (q < d && stateAt(M, p.x, p.y)) { d = q; b = p; } } return b; };
    const p = best(M.L.summits, 2.5) || best(M.L.places, 12), s = stateAt(M, x, y);
    return p ? `near ${p.name}, ${STATE[stateAt(M, p.x, p.y)]}` : s ? `in ${FULL[s]}` : "";
  }

  const PAL = {
    light: { sea: "#c8dae3", seaEdge: "#a9c3d0", land: "#f2f3ea", far: "#dfe5de", farText: "#71857d", park: "#cbdec2", wet: "#d5e3da", lake: "#b3cedd", lakeEdge: "#8fb3c6", river: "#8db3c8",
      coast: "#7f9c98", border: "#8a9d95", intl: "#6f857c", motor: "#e0a63a", motorCase: "#b98322", us: "#ffffff", usCase: "#bac4b8", state: "#ffffff", stateCase: "#ccd3c8",
      text: "#15302b", halo: "rgba(246,248,242,.92)", town: "#33504a", water: "#2f6485", waterHalo: "rgba(222,234,240,.75)", green: "#2e6139", peak: "#6b4b2c", stateName: "rgba(47,77,68,.62)",
      pin: "#1b559c", onPin: "#ffffff", ring: "#ffffff", dot: "#1b559c", acc: "rgba(27,85,156,.16)", badge: "#15302b", badgeText: "#ffffff", relief: 0.62 },
    dark: { sea: "#0f222b", seaEdge: "#21414d", land: "#2c4139", far: "#1c2c27", farText: "#82978e", park: "#2e543f", wet: "#2b4a44", lake: "#1a4356", lakeEdge: "#36667c", river: "#3c6b80",
      coast: "#4d6a64", border: "#6c8279", intl: "#8ba096", motor: "#b98a35", motorCase: "#14231f", us: "#5d736a", usCase: "#1b2b26", state: "#465b53", stateCase: "#1f302a",
      text: "#edf3ef", halo: "rgba(20,35,31,.9)", town: "#cfdbd5", water: "#8fbdd6", waterHalo: "rgba(14,27,32,.75)", green: "#a5d3a9", peak: "#d9b98c", stateName: "rgba(214,228,220,.5)",
      pin: "#8fbdf2", onPin: "#0c2340", ring: "#14231f", dot: "#8fbdf2", acc: "rgba(143,189,242,.2)", badge: "#dfe8e3", badgeText: "#15302b", relief: 0.5 },
  };
  const FONT = "Overpass, system-ui, sans-serif";

  const CSS = `
.tm{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:16rem;color:var(--spruce,#15302b);font-family:${FONT}}
.tm-view{position:relative;flex:1;min-height:0;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.tm-view canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;outline-offset:-4px}
.tm-view canvas:active{cursor:grabbing}
.tm-view canvas:focus-visible{outline:3px solid var(--blaze,#1b559c)}
.tm-btns{position:absolute;right:.75rem;top:.75rem;display:grid;border-radius:.75rem;overflow:hidden;background:var(--paper,#fafcfa);box-shadow:0 0 0 1px var(--line,#bccac3),0 4px 14px rgba(13,26,23,.14)}
.tm-btns button,.tm-home{width:2.875rem;height:2.875rem;min-width:44px;min-height:44px;border:0;background:none;color:inherit;display:grid;place-items:center;padding:0;cursor:pointer;touch-action:manipulation}
.tm-btns button+button{border-top:1px solid var(--line,#bccac3)}
.tm-btns button:active{background:var(--birch,#e6ece8)}
.tm-btns button:disabled{opacity:.35}
.tm svg{width:1.375rem;height:1.375rem;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.tm button:focus-visible{outline:3px solid var(--blaze,#1b559c);outline-offset:-3px}
.tm-call{position:absolute;left:0;top:0;max-width:min(17rem,82%);background:var(--paper,#fafcfa);border-radius:.75rem;box-shadow:0 1px 3px rgba(13,26,23,.25),0 8px 24px rgba(13,26,23,.2);overflow:hidden;will-change:transform}
.tm-call button{display:flex;align-items:center;gap:.5rem;width:100%;min-height:44px;padding:.6rem .75rem .45rem .9rem;border:0;background:none;color:inherit;font:650 1rem/1.25 ${FONT};text-align:left;cursor:pointer}
.tm-call button span{flex:1;min-width:0;overflow-wrap:anywhere}
.tm-call button svg{width:1rem;height:1rem;flex:none;opacity:.55}
.tm-call button+button{border-top:1px solid var(--line,#bccac3)}
.tm-call.list{max-height:15rem;overflow-y:auto;touch-action:pan-y}
.tm-note{position:absolute;left:.75rem;right:4.5rem;top:.75rem;padding:.7rem .9rem .55rem;border-radius:.75rem;background:var(--paper,#fafcfa);box-shadow:0 1px 3px rgba(13,26,23,.2);font-size:.9375rem;line-height:1.35}
.tm-foot{padding:.55rem 0 0;font-size:.8125rem;line-height:1.4;color:var(--lichen,#4b635b)}
.tm-foot strong{font-weight:650;color:var(--spruce,#15302b)}
.tm-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
`;
  const ICON = { plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', me: '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>', go: '<path d="m9 5 7 7-7 7"/>' };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

  function mount(box, opt) {
    const M = opt.data && opt.data.L ? opt.data : parse(opt.data), L = M.L;
    let pal = PAL[opt.theme === "dark" ? "dark" : "light"], finds = [], me = null, W = 0, Hh = 0, dpr = 1, dead = false;
    let cx = 0, cy = 0, k = 1, minK = 0.01, raf = 0, anim = null, vel = null, scene = null, sceneTimer = 0, labels = [], labelKey = "", call = null, relief = null, clusters = [];
    const calm = root.matchMedia ? root.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    const stats = { scene: [], frame: [] };

    if (!document.getElementById("tm-css")) { const s = document.createElement("style"); s.id = "tm-css"; s.textContent = CSS; document.head.appendChild(s); }
    const el = document.createElement("div"); el.className = "tm"; el.setAttribute("role", "region"); el.setAttribute("aria-label", "Map of New England");
    el.innerHTML = `<div class="tm-view"><canvas tabindex="0" role="img" aria-label="Basic map of New England. Arrow keys move, plus and minus zoom. Your finds are also listed in the journal."></canvas>
      <div class="tm-btns"><button type="button" data-a="in" aria-label="Zoom in">${svg("plus")}</button><button type="button" data-a="out" aria-label="Zoom out">${svg("minus")}</button><button type="button" data-a="fit" aria-label="Show all of New England">${svg("fit")}</button><button type="button" data-a="me" aria-label="Go to my position" hidden>${svg("me")}</button></div>
      <p class="tm-note" role="status" hidden></p><div class="tm-sr" role="status"></div></div>
      <p class="tm-foot"><strong>A basic map for context. No trails are shown here, so don\u2019t navigate by it.</strong> ${M.head.credit}.</p>`;
    box.appendChild(el);
    const view = el.querySelector(".tm-view"), cv = el.querySelector("canvas"), g = cv.getContext("2d", { alpha: false }), note = el.querySelector(".tm-note"), sr = el.querySelector(".tm-sr");
    const btn = (a) => el.querySelector(`[data-a="${a}"]`);

    // ---------- View ----------
    const A = M.project(47.52, -73.78), B = M.project(40.92, -66.88), LV = () => Math.log2(k / minK);
    const fitK = () => Math.min(W / (B.x - A.x), Hh / (B.y - A.y));
    function clamp() {
      k = Math.max(minK, Math.min(MAXK, k));
      const hw = W / 2 / k, hh = Hh / 2 / k, pad = (lo, hi, c, h) => (hi - lo <= 2 * h ? (lo + hi) / 2 : Math.max(lo + h, Math.min(hi - h, c)));
      cx = pad(0, M.w, cx, hw); cy = pad(0, M.h, cy, hh);
    }
    const sx = (x) => (x - cx) * k + W / 2, sy = (y) => (y - cy) * k + Hh / 2;
    function home(soft) { const to = { cx: (A.x + B.x) / 2, cy: (A.y + B.y) / 2, k: minK }; if (soft) fly(to); else { cx = to.cx; cy = to.cy; k = to.k; clamp(); } }
    function size() {
      const w = view.clientWidth, h = view.clientHeight;
      if (!w || !h) return;
      const first = !W, wasFit = first || k <= minK * 1.02, d = Math.min(3, root.devicePixelRatio || 1);
      if (w === W && h === Hh && d === dpr) return;
      W = w; Hh = h; dpr = d; cv.width = Math.round(W * d); cv.height = Math.round(Hh * d); minK = fitK() * 0.98;
      if (wasFit) home(false); else clamp();
      scene = null; labelKey = ""; paint();
    }

    // ---------- Base picture: drawn once, larger than the screen, then moved with the finger ----------
    function trace(c, p, K, ox, oy, close) {
      const a = p.pts, n = a.length; let lx = a[0] * K + ox, ly = a[1] * K + oy; c.moveTo(lx, ly);
      for (let i = 2; i < n; i += 2) {
        const x = a[i] * K + ox, y = a[i + 1] * K + oy, dx = x - lx, dy = y - ly;
        if (dx * dx + dy * dy > 0.8 || i === n - 2) { c.lineTo(x, y); lx = x; ly = y; }
      }
      if (close) c.closePath();
    }
    function drawScene() {
      const t0 = performance.now(), mx = Math.round(W * 0.3), my = Math.round(Hh * 0.3), cw = W + 2 * mx, ch = Hh + 2 * my, c0 = scene ? scene.c : document.createElement("canvas");
      const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
      if (c0.width !== pw || c0.height !== ph) { c0.width = pw; c0.height = ph; }
      const c = c0.getContext("2d", { alpha: false }), K = k * dpr, ox = (W / 2 + mx) * dpr - cx * K, oy = (Hh / 2 + my) * dpr - cy * K, lv = LV(), P = pal;
      const x0 = -ox / K, y0 = -oy / K, x1 = x0 + pw / K, y1 = y0 + ph / K, seen = (p) => p.x1 >= x0 && p.x0 <= x1 && p.y1 >= y0 && p.y0 <= y1, tiny = 1.4 / K, big = (p) => p.x1 - p.x0 > tiny || p.y1 - p.y0 > tiny;
      const all = (list, ok, close) => { c.beginPath(); for (const p of list) if ((!ok || ok(p)) && seen(p) && big(p)) trace(c, p, K, ox, oy, close); };
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.lineJoin = "round"; c.lineCap = "round"; c.setLineDash([]);
      c.fillStyle = P.sea; c.fillRect(0, 0, pw, ph);
      // a soft band of shallower water along the shore
      all(L.land, null, true); c.strokeStyle = P.seaEdge; c.globalAlpha = 0.35; c.lineWidth = dpr * Math.min(7, 3 + lv * 2); c.stroke(); c.globalAlpha = 0.45; c.lineWidth = dpr * Math.min(3.4, 1.6 + lv); c.stroke(); c.globalAlpha = 1;
      all(L.land, (p) => !p.a, true); c.fillStyle = P.far; c.fill("evenodd"); c.strokeStyle = P.far; c.lineWidth = dpr * 1.2; c.stroke();
      all(L.land, (p) => p.a, true); c.fillStyle = P.land; c.fill("evenodd"); c.strokeStyle = P.land; c.lineWidth = dpr * 0.8; c.stroke();
      all(L.parks, null, true); c.fillStyle = P.park; c.fill("evenodd");
      if (lv > 2.2) { all(L.wetlands, lv > 3.2 ? null : (p) => p.a < 3, true); c.fillStyle = P.wet; c.fill("evenodd"); }
      if (relief) { c.globalCompositeOperation = "overlay"; c.globalAlpha = P.relief * Math.max(0.45, 1 - Math.max(0, lv - 3) * 0.18); c.imageSmoothingQuality = "high"; 
        // only the part on screen: asking for the whole picture at a close zoom would make the browser build an enormous copy
        const q = relief.width / M.w, a0 = Math.max(0, Math.floor(x0 * q) - 1), b0 = Math.max(0, Math.floor(y0 * q) - 1), a1 = Math.min(relief.width, Math.ceil(x1 * q) + 1), b1 = Math.min(relief.height, Math.ceil(y1 * q) + 1);
        if (a1 > a0 && b1 > b0) c.drawImage(relief, a0, b0, a1 - a0, b1 - b0, ox + (a0 / q) * K, oy + (b0 / q) * K, ((a1 - a0) / q) * K, ((b1 - b0) / q) * K);
         c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; }
      // water
      const rv = lv < 0.7 ? 1 : lv < 1.6 ? 2 : lv < 2.6 ? 3 : lv < 3.8 ? 4 : 5; c.strokeStyle = P.river;
      for (let r = rv; r >= 0; r--) { all(L.rivers, (p) => p.a === r); c.lineWidth = dpr * Math.max(0.55, (2.1 - r * 0.42) * (0.55 + lv * 0.17)); c.stroke(); }
      all(L.lakes, (p) => p.a < (lv < 0.8 ? 2 : lv < 1.8 ? 3 : 9), true); c.fillStyle = P.lake; c.fill("evenodd"); c.strokeStyle = P.lakeEdge; c.lineWidth = dpr * 0.7; c.stroke();
      all(L.land, (p) => p.a, true); c.strokeStyle = P.coast; c.globalAlpha = Math.min(0.6, 0.3 + lv * 0.15); c.lineWidth = dpr * Math.min(0.9, 0.5 + lv * 0.2); c.stroke(); c.globalAlpha = 1;
      // borders
      all(L.borders, (p) => p.a === 1); c.strokeStyle = P.border; c.lineWidth = dpr * 1.15; c.setLineDash([dpr * 5, dpr * 3.5]); c.stroke();
      all(L.borders, (p) => p.a === 2); c.strokeStyle = P.intl; c.lineWidth = dpr * 1.7; c.setLineDash([dpr * 8, dpr * 3.5]); c.stroke(); c.setLineDash([]);
      // roads, smallest first
      const road = (kind, wd, fill, edge) => { all(L.roads, (p) => p.a === kind); if (edge) { c.strokeStyle = edge; c.lineWidth = dpr * (wd + 1.3); c.stroke(); } c.strokeStyle = fill; c.lineWidth = dpr * wd; c.stroke(); };
      if (lv > 3.4) road(3, 0.9, P.state, P.stateCase);
      if (lv > 1.7) road(2, lv > 3.4 ? 1.7 : 0.7, lv > 3.4 ? P.state : P.stateCase, lv > 3.4 ? P.stateCase : null);
      if (lv > 0.9) road(1, lv > 2.4 ? 2.1 : 0.95, lv > 2.4 ? P.us : P.usCase, lv > 2.4 ? P.usCase : null);
      road(0, Math.min(3.3, 1.1 + lv * 0.48), P.motor, lv > 1.2 ? P.motorCase : null);
      scene = { c: c0, cx, cy, k, mx, my, th: pal };
      stats.scene.push(performance.now() - t0);
    }
    const stale = () => { const r = k / scene.k, e = 1.02; return scene.th !== pal || r > 1.9 || r < 0.72 || Math.abs(cx - scene.cx) * k > scene.mx * e * r + (W / 2) * (r - 1) || Math.abs(cy - scene.cy) * k > scene.my * e * r + (Hh / 2) * (r - 1); };
    function refine() { if (sceneTimer && scene.at === `${k},${cx},${cy}`) return; clearTimeout(sceneTimer); scene.at = `${k},${cx},${cy}`; sceneTimer = setTimeout(() => { sceneTimer = 0; if (!dead && scene && (scene.k !== k || scene.cx !== cx || scene.cy !== cy)) { drawScene(); layout(); paint(); } }, 110); }

    // ---------- Labels: most important first, and never on top of each other ----------
    const widths = new Map();
    function width(t, font) { const key = font + t; let w = widths.get(key); if (w === undefined) { g.font = font; w = g.measureText(t).width; widths.set(key, w); } return w; }
    function layout() {
      const lv = LV(), put = [[0, Hh - 40, 120, Hh], [W - 66, 4, W, me ? 204 : 158]], out = [], ex = W * 0.3, ey = Hh * 0.3;
      if (me) { const X = sx(me.x), Y = sy(me.y); put.push(X > W - 150 ? [X - 140, Y - 20, X + 12, Y + 20] : [X - 12, Y - 20, X + 140, Y + 20]); }
      const free = (a) => { for (const b of put) if (a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) return false; return true; };
      const on = (x, y, m) => x > -ex - m && x < W + ex + m && y > -ey - m && y < Hh + ey + m;
      const add = (o, bx, pad) => { const b = [bx[0] - pad, bx[1] - pad, bx[2] + pad, bx[3] + pad]; if (!free(b)) return false; put.push(b); out.push(o); return true; };
      const min = [0, 0.55, 1.45, 2.35, 3.15, 3.9];
      const place = (list) => { for (const p of list) {
        const rk = p.rank >> 1, cap = p.rank & 1; if (lv < min[rk] && !(cap && lv >= 0.3)) continue;
        const X = sx(p.x), Y = sy(p.y); if (!on(X, Y, 40)) continue;
        const fs = Math.min(17, [13.5, 12.5, 12, 11.5, 11, 11][rk] + Math.max(0, lv - min[rk]) * 0.85), font = `${rk < 2 ? 700 : rk < 4 ? 600 : 500} ${fs}px ${FONT}`, w = width(p.name, font), h = fs * 0.95, r = rk < 2 ? 3 : 2.3;
        for (const [dx, dy, al] of [[r + 4, 0, "left"], [-r - 4, 0, "right"], [0, -h * 0.5 - r - 3, "center"], [0, h * 0.5 + r + 3, "center"]]) {
          const l = X + dx - (al === "right" ? w : al === "center" ? w / 2 : 0);
          if (add({ t: "place", x: p.x, y: p.y, dx, dy, al, s: p.name, font, r, rk, cap }, [Math.min(l, X - r), Math.min(Y + dy - h / 2, Y - r), Math.max(l + w, X + r), Math.max(Y + dy + h / 2, Y + r)], rk < 2 ? 4 : 5)) break;
        }
      } };
      place(L.places.filter((p) => p.rank < 2));
      // state names sit under everything, but still claim their space when zoomed out
      if (lv < 3.1) for (const [n, x, y, far] of M.head.states) {
        const X = sx(x), Y = sy(y), small = n === "Rhode Island" || n === "Connecticut" || n === "New Hampshire" || n === "Vermont", fs = (far ? 11 : small ? 10.5 : 12.5) + Math.min(5, lv * 2.2), font = `700 ${fs}px ${FONT}`;
        if (!on(X, Y, 80) || (n === "Rhode Island" && lv < 1.1) || (n === "New Brunswick" && lv < 0.5)) continue;
        const lines = lv < 1.3 && n.includes(" ") ? n.split(" ") : [n], sp = fs * 0.13, w = Math.max(...lines.map((t) => width(t.toUpperCase(), font) + sp * t.length)), h = lines.length * fs * 1.15;
        add({ t: "state", x, y, lines: lines.map((s) => s.toUpperCase()), font, fs, sp, far }, [X - w / 2, Y - h / 2, X + w / 2, Y + h / 2], 1);
      }
      place(L.places.filter((p) => p.rank >= 2 && p.rank < 4));
      // seas, bays and islands
      for (const p of L.sea_labels) {
        if (lv < [0.2, 1.3, 2.3][p.rank]) continue;
        const X = sx(p.x), Y = sy(p.y); if (!on(X, Y, 60)) continue;
        const fs = Math.min(17, [13, 12, 11.5][p.rank] + lv * 0.7), font = `italic 500 ${fs}px ${FONT}`, lines = p.name.includes(" ") && lv < 3.5 ? [p.name.slice(0, p.name.lastIndexOf(" ")), p.name.slice(p.name.lastIndexOf(" ") + 1)] : [p.name], w = Math.max(...lines.map((s) => width(s, font)));
        add({ t: "water", x: p.x, y: p.y, lines, font, fs }, [X - w / 2, Y - fs * 0.6 * lines.length, X + w / 2, Y + fs * 0.6 * lines.length], 4);
      }
      for (const p of L.land_labels) { if (lv < [0, 1.6, 2.2, 3][p.rank]) continue; const X = sx(p.x), Y = sy(p.y), font = `600 italic ${11.5 + Math.min(3, lv * 0.5)}px ${FONT}`, w = width(p.name, font); if (on(X, Y, 50)) add({ t: "isle", x: p.x, y: p.y, s: p.name, font }, [X - w / 2, Y - 7, X + w / 2, Y + 7], 4); }
      // route numbers
      const shield = (kind, from, gap) => { if (lv < from) return; for (const p of L.roads) {
        if (p.a !== kind || !p.name) continue; const a = p.pts; let acc = gap * 0.5, px = sx(a[0]), py = sy(a[1]);
        for (let i = 2; i < a.length; i += 2) { const X = sx(a[i]), Y = sy(a[i + 1]); acc += Math.hypot(X - px, Y - py); px = X; py = Y;
          if (acc > gap && on(X, Y, 0)) { const font = `700 10.5px ${FONT}`, w = Math.max(17, width(p.name, font) + 8); if (out.some((o) => o.t === "road" && o.s === p.name && Math.hypot(sx(o.x) - X, sy(o.y) - Y) < gap * 0.8)) { acc = 0; continue; } if (add({ t: "road", x: a[i], y: a[i + 1], s: p.name, font, w, kind }, [X - w / 2, Y - 8, X + w / 2, Y + 8], 3)) acc = 0; } }
      } };
      shield(0, 1.1, 230); 
      place(L.places.filter((p) => p.rank >= 4 && p.rank < 6));
      for (const p of L.park_labels) { if (lv < [1.2, 2.3, 3.2][p.rank]) continue; const X = sx(p.x), Y = sy(p.y); if (!on(X, Y, 60)) continue; const font = `600 ${11.5 + Math.min(2.5, lv * 0.4)}px ${FONT}`, ws = p.name.split(" "), lines = []; for (const w of ws) { if (lines.length && (lines[lines.length - 1] + " " + w).length < 17) lines[lines.length - 1] += " " + w; else lines.push(w); } const w = Math.max(...lines.map((s) => width(s, font))); add({ t: "park", x: p.x, y: p.y, lines, font, fs: 12.5 }, [X - w / 2, Y - 7 * lines.length, X + w / 2, Y + 7 * lines.length], 4); }
      for (const p of L.summits) { if (lv < [1.7, 2.9, 3.5][p.rank]) continue; const X = sx(p.x), Y = sy(p.y); if (!on(X, Y, 40)) continue; const font = `600 ${11 + Math.min(2, Math.max(0, lv - 2) * 0.5)}px ${FONT}`, w = width(p.name, font); add({ t: "peak", x: p.x, y: p.y, s: p.name, font }, [X - w / 2, Y - 5, X + w / 2, Y + 17], 4); }
      for (const p of L.lake_labels) { if (lv < [1.5, 2.3, 3.1, 4][p.rank]) continue; const X = sx(p.x), Y = sy(p.y); if (!on(X, Y, 50)) continue; const fs = 11 + Math.min(2.5, lv * 0.35), font = `italic 500 ${fs}px ${FONT}`, i = p.name.lastIndexOf(" "), lines = p.name.length > 12 && i > 0 ? [p.name.slice(0, i), p.name.slice(i + 1)] : [p.name], w = Math.max(...lines.map((s) => width(s, font))); add({ t: "water", x: p.x, y: p.y, lines, font, fs }, [X - w / 2, Y - fs * 0.6 * lines.length, X + w / 2, Y + fs * 0.6 * lines.length], 4); }
      shield(1, 2.6, 260); shield(2, 3.9, 280);
      place(L.places.filter((p) => p.rank >= 6));
      // river names follow the river where it runs fairly straight
      if (lv > 2.1) for (const p of L.rivers) {
        if (!p.name || p.a > (lv > 4 ? 3 : lv > 3 ? 2 : 1)) continue; const font = `italic 500 11.5px ${FONT}`, w = width(p.name, font), a = p.pts; let i0 = 0, last = -1e9, run = 0;
        for (let i = 2; i < a.length; i += 2) {
          run += Math.hypot(a[i] - a[i - 2], a[i + 1] - a[i - 1]) * k; if (run - last < 420) { i0 = i; continue; }
          const X0 = sx(a[i0]), Y0 = sy(a[i0 + 1]), X1 = sx(a[i]), Y1 = sy(a[i + 1]), d = Math.hypot(X1 - X0, Y1 - Y0); if (d < w + 6) continue;
          let off = 0; for (let j = i0; j <= i; j += 2) off = Math.max(off, Math.abs((sx(a[j]) - X0) * (Y1 - Y0) - (sy(a[j + 1]) - Y0) * (X1 - X0)) / d);
          const mx = (a[i0] + a[i]) / 2, my = (a[i0 + 1] + a[i + 1]) / 2; let an = Math.atan2(Y1 - Y0, X1 - X0); if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI;
          const X = sx(mx), Y = sy(my), hw = (Math.abs(Math.cos(an)) * w) / 2 + 6, hh = (Math.abs(Math.sin(an)) * w) / 2 + 6;
          if (off < 9 && on(X, Y, 0) && !out.some((o) => o.t === "river" && o.s === p.name && Math.hypot(sx(o.x) - X, sy(o.y) - Y) < 380) && add({ t: "river", x: mx, y: my, s: p.name, font, an }, [X - hw, Y - hh, X + hw, Y + hh], 1)) last = run;
          i0 = i;
        }
      }
      const now = performance.now(), old = new Map(labels.map((o) => [o.t + (o.s || o.lines.join()) + o.x, o.t0]));
      for (const o of out) { const was = old.get(o.t + (o.s || o.lines.join()) + o.x); o.t0 = was !== undefined ? was : labels.length && !calm.matches ? now : 0; }
      labels = out; labelKey = "ok";
    }
    function text(s, x, y, fill, halo, w) { g.lineWidth = w || 3; g.strokeStyle = halo; g.strokeText(s, x, y); g.fillStyle = fill; g.fillText(s, x, y); }
    function drawLabels() {
      const P = pal, now = performance.now(); let fading = false; g.textBaseline = "middle"; g.lineJoin = "round"; g.miterLimit = 2;
      for (const o of labels) {
        const X = sx(o.x), Y = sy(o.y); if (X < -140 || X > W + 140 || Y < -40 || Y > Hh + 40) continue;
        const al = Math.min(1, (now - o.t0) / 200); if (al < 1) fading = true; g.globalAlpha = Math.max(0, al);
        g.font = o.font; g.textAlign = "center";
        if (o.t === "state") {
          g.fillStyle = o.far ? P.farText : P.stateName; if ("letterSpacing" in g) g.letterSpacing = `${o.sp}px`;
          o.lines.forEach((s, i) => g.fillText(s, X + o.sp / 2, Y + (i - (o.lines.length - 1) / 2) * o.fs * 1.15 + 1)); if ("letterSpacing" in g) g.letterSpacing = "0px";
        } else if (o.t === "place") {
          g.beginPath(); if (o.cap) { const r = o.r + 1; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.52 : r * 1.35; g[i ? "lineTo" : "moveTo"](X + Math.cos(a) * q, Y + Math.sin(a) * q); } g.closePath(); } else g.arc(X, Y, o.r, 0, 7);
          g.lineWidth = 2; g.strokeStyle = P.halo; g.stroke(); g.fillStyle = P.text; g.fill();
          g.textAlign = o.al; text(o.s, X + o.dx, Y + o.dy + 1.5, o.rk < 3 ? P.text : P.town, P.halo);
        } else if (o.t === "water") o.lines.forEach((s, i) => text(s, X, Y + (i - (o.lines.length - 1) / 2) * o.fs * 1.12 + 1, P.water, P.waterHalo, 2.5));
        else if (o.t === "park") o.lines.forEach((s, i) => text(s, X, Y + (i - (o.lines.length - 1) / 2) * 13.5 + 1, P.green, P.halo));
        else if (o.t === "isle") text(o.s, X, Y + 1, P.town, P.halo);
        else if (o.t === "peak") { g.beginPath(); g.moveTo(X, Y - 5.5); g.lineTo(X + 5, Y + 3); g.lineTo(X - 5, Y + 3); g.closePath(); g.lineWidth = 2.5; g.strokeStyle = P.halo; g.stroke(); g.fillStyle = P.peak; g.fill(); text(o.s, X, Y + 12, P.peak, P.halo); }
        else if (o.t === "river") { g.save(); g.translate(X, Y); g.rotate(o.an); text(o.s, 0, 1, P.water, P.waterHalo, 3); g.restore(); }
        else { const w = o.w, r = o.kind ? 3 : 6; g.beginPath(); g.roundRect ? g.roundRect(X - w / 2, Y - 7.5, w, 15, r) : g.rect(X - w / 2, Y - 7.5, w, 15); g.fillStyle = o.kind ? P.halo : P.badge; g.fill(); if (o.kind) { g.lineWidth = 1; g.strokeStyle = P.town; g.stroke(); } g.fillStyle = o.kind ? P.town : P.badgeText; g.fillText(o.s, X, Y + 1.5); }
      }
      g.globalAlpha = 1; return fading;
    }

    // ---------- Finds and position ----------
    let pinK = 0, pinSrc = null, want = null;
    function pins() { if (pinSrc !== finds || Math.abs(Math.log2(k / (pinK || 1e-9))) > 0.25) { clusters = cluster(finds, k, 34); pinK = k; pinSrc = finds; } return clusters; }
    function pin(X, Y, n, on) {
      const r = n > 1 ? 15 : 11, P = pal, ty = Y - r * 1.55;
      g.beginPath(); g.ellipse(X, Y, r * 0.5, r * 0.18, 0, 0, 7); g.fillStyle = "rgba(13,26,23,.28)"; g.fill();
      g.beginPath(); g.arc(X, ty, r, Math.PI * 0.82, Math.PI * 0.18); g.quadraticCurveTo(X + r * 0.42, Y - r * 0.5, X, Y); g.quadraticCurveTo(X - r * 0.42, Y - r * 0.5, X - r * Math.cos(Math.PI * 0.18), ty + r * Math.sin(Math.PI * 0.18)); g.closePath();
      g.lineWidth = on ? 4 : 2.5; g.strokeStyle = P.ring; g.stroke(); g.fillStyle = P.pin; g.fill();
      g.fillStyle = P.onPin; g.textAlign = "center"; g.textBaseline = "middle";
      if (n > 1) { g.font = `750 ${n > 99 ? 11 : 13.5}px ${FONT}`; g.fillText(n > 999 ? "999+" : String(n), X, ty + 1.5); }
      else { g.beginPath(); g.moveTo(X - 4.2, ty + 4.2); g.bezierCurveTo(X - 5.5, ty - 3.5, X + 0.5, ty - 5, X + 5, ty - 4.6); g.bezierCurveTo(X + 5.2, ty + 1, X + 2, ty + 5.4, X - 4.2, ty + 4.2); g.fill(); }
    }
    const nice = (m) => { const p = 10 ** Math.floor(Math.log10(m)); return m / p >= 5 ? 5 * p : m / p >= 2 ? 2 * p : p; };
    function scaleBar() {
      const c = M.unproject(cx, cy), mi = (M.metres(c.lat) / k) / 1609.344, v = nice(mi * 92), w = v / mi, x = 14, y = Hh - 14, t = `${v < 1 ? Number(v.toPrecision(2)) : v} mi`;
      g.lineCap = "butt"; for (const [lw, col] of [[4, pal.halo], [1.75, pal.text]]) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - 5); g.lineWidth = lw; g.strokeStyle = col; g.stroke(); }
      g.font = `600 11.5px ${FONT}`; g.textAlign = "left"; g.textBaseline = "alphabetic"; text(t, x + 5, y - 5, pal.text, pal.halo); return t;
    }

    function frame() {
      raf = 0; if (dead || !W) return;
      const t0 = performance.now(); let more = step(t0); clamp();
      if (!scene || stale()) { drawScene(); labelKey = ""; }
      if (!labelKey) layout();
      const r = k / scene.k, cw = (W + 2 * scene.mx) * r, ch = (Hh + 2 * scene.my) * r;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = pal.sea; g.fillRect(0, 0, W, Hh);
      const px = W / 2 - (cx - scene.cx) * k - cw / 2, py = Hh / 2 - (cy - scene.cy) * k - ch / 2;
      if (r === 1) g.drawImage(scene.c, Math.round(px * dpr) / dpr, Math.round(py * dpr) / dpr, cw, ch); else g.drawImage(scene.c, px, py, cw, ch);
      if (drawLabels()) more = more || "fade";
      if (me) { const X = sx(me.x), Y = sy(me.y), R = Math.min(2000, (me.acc / M.metres(me.lat)) * k); if (R > 12) { g.beginPath(); g.arc(X, Y, R, 0, 7); g.fillStyle = pal.acc; g.fill(); } g.beginPath(); g.arc(X, Y, 8.5, 0, 7); g.fillStyle = pal.ring; g.shadowColor = "rgba(0,0,0,.35)"; g.shadowBlur = 5; g.fill(); g.shadowBlur = 0; g.beginPath(); g.arc(X, Y, 6, 0, 7); g.fillStyle = pal.dot; g.fill();
        // the numbers to read out, right beside the dot
        const end = X > W - 150, tx = X + (end ? -14 : 14); g.textAlign = end ? "right" : "left"; g.textBaseline = "middle"; g.font = `650 12.5px ${FONT}`; text("You are here", tx, Y - 7, pal.text, pal.halo); g.font = `750 13.5px ${FONT}`; text(`${me.lat.toFixed(4)}, ${me.lng.toFixed(4)}`, tx, Y + 9, pal.text, pal.halo); }
      for (const c of pins().slice().sort((a, b) => a.y - b.y)) { const X = sx(c.x), Y = sy(c.y); if (X > -30 && X < W + 30 && Y > -10 && Y < Hh + 60) pin(X, Y, c.items.length, call && call.c === c); }
      if (want !== null && !anim) { const c = clusters.find((q) => q.items.some((f) => f.id === want)); want = null; if (c) label(c); }
      scaleBar(); placeCall();
      btn("in").disabled = k >= MAXK * 0.999; btn("out").disabled = k <= minK * 1.001;
      stats.frame.push(performance.now() - t0);
      if (more) paint(); if (!more || more === "fade") refine();
    }
    function paint() { if (!raf && !dead) raf = requestAnimationFrame(frame); }

    // ---------- Movement ----------
    function step(now) {
      if (anim) {
        const t = Math.min(1, (now - anim.t0) / anim.ms), e = 1 - (1 - t) ** 3, a = anim;
        k = a.k0 * (a.k1 / a.k0) ** e;
        if (a.px !== undefined) { cx = a.ax - (a.px - W / 2) / k; cy = a.ay - (a.py - Hh / 2) / k; }
        else { const f = Math.abs(a.k1 - a.k0) < 1e-9 ? e : (1 / a.k0 - 1 / k) / (1 / a.k0 - 1 / a.k1); cx = a.x0 + (a.x1 - a.x0) * f; cy = a.y0 + (a.y1 - a.y0) * f; }
        if (t >= 1) anim = null; return Boolean(anim);
      }
      if (vel) {
        const dt = Math.min(40, now - vel.t); vel.t = now; cx -= (vel.x * dt) / k; cy -= (vel.y * dt) / k; const d = Math.exp(-dt / 325); vel.x *= d; vel.y *= d;
        if (Math.hypot(vel.x, vel.y) < 0.02) vel = null; return Boolean(vel);
      }
      return false;
    }
    function fly(to, ms) {
      vel = null; const k1 = Math.max(minK, Math.min(MAXK, to.k === undefined ? k : to.k));
      if (calm.matches) { k = k1; if (to.px !== undefined) { cx = to.ax - (to.px - W / 2) / k; cy = to.ay - (to.py - Hh / 2) / k; } else { cx = to.cx; cy = to.cy; } paint(); return; }
      anim = { t0: performance.now(), ms: ms || 380, k0: k, k1, x0: cx, y0: cy, x1: to.cx, y1: to.cy, px: to.px, py: to.py, ax: to.ax, ay: to.ay }; paint();
    }
    const at = (px, py) => ({ x: cx + (px - W / 2) / k, y: cy + (py - Hh / 2) / k });
    function zoomAt(f, px, py, soft) { const a = at(px, py); if (soft) { fly({ k: k * f, px, py, ax: a.x, ay: a.y }, 260); return; } anim = null; vel = null; k = Math.max(minK, Math.min(MAXK, k * f)); cx = a.x - (px - W / 2) / k; cy = a.y - (py - Hh / 2) / k; paint(); }

    const ptr = new Map(); let trail = [], pinch = null, downAt = null, lastTap = null, tapTimer = 0;
    const loc = (e) => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    cv.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return; try { cv.setPointerCapture(e.pointerId); } catch (_e) {}
      const p = loc(e); ptr.set(e.pointerId, p); const moving = Boolean(vel); anim = null; vel = null;
      if (ptr.size === 1) { downAt = { ...p, t: performance.now(), moved: moving }; trail = [{ ...p, t: performance.now() }]; }
      else if (ptr.size === 2) { const [a, b] = ptr.values(), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; pinch = { d: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)), k, g: at(m.x, m.y) }; if (downAt) downAt.moved = true; }
    });
    cv.addEventListener("pointermove", (e) => {
      const was = ptr.get(e.pointerId); if (!was) return; const p = loc(e); ptr.set(e.pointerId, p);
      if (ptr.size === 1 && downAt) {
        if (!downAt.moved && Math.hypot(p.x - downAt.x, p.y - downAt.y) < 6) return;
        if (!downAt.moved) { downAt.moved = true; was.x = downAt.x; was.y = downAt.y; }
        cx -= (p.x - was.x) / k; cy -= (p.y - was.y) / k; trail.push({ ...p, t: performance.now() }); if (trail.length > 8) trail.shift(); paint();
      } else if (ptr.size === 2 && pinch) {
        const [a, b] = ptr.values(), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; k = Math.max(minK, Math.min(MAXK, (pinch.k * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d));
        cx = pinch.g.x - (mx - W / 2) / k; cy = pinch.g.y - (my - Hh / 2) / k; paint();
      }
    });
    function up(e) {
      if (!ptr.has(e.pointerId)) return; ptr.delete(e.pointerId); const now = performance.now();
      if (ptr.size === 1) { const [p] = ptr.values(); pinch = null; trail = [{ ...p, t: now }]; return; }
      if (ptr.size) return; pinch = null; const d = downAt; downAt = null; if (!d || e.type === "pointercancel") return;
      if (d.moved) {
        const t = trail.filter((q) => now - q.t < 90); if (t.length > 1 && !calm.matches) { const a = t[0], b = t[t.length - 1], dt = Math.max(8, b.t - a.t), vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt; if (Math.hypot(vx, vy) > 0.12) vel = { x: Math.max(-4, Math.min(4, vx)), y: Math.max(-4, Math.min(4, vy)), t: now }; }
        paint(); return;
      }
      if (lastTap && now - lastTap.t < 320 && Math.hypot(d.x - lastTap.x, d.y - lastTap.y) < 34) { clearTimeout(tapTimer); lastTap = null; zoomAt(2.2, d.x, d.y, true); return; }
      lastTap = { x: d.x, y: d.y, t: now }; const hit = hitPin(d.x, d.y);
      if (hit) { lastTap = null; openPin(hit); } else tapTimer = setTimeout(() => closeCall(), 10);
    }
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    const wheel = (e) => { e.preventDefault(); const p = loc(e); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022) * (e.deltaMode ? 18 : 1)), p.x, p.y); };
    cv.addEventListener("wheel", wheel, { passive: false });
    cv.addEventListener("keydown", (e) => {
      const s = 70 / k, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
      if (m) { const b = anim && anim.x1 !== undefined ? anim : { x1: cx, y1: cy }; fly({ cx: b.x1 + m[0], cy: b.y1 + m[1] }, 180); } else if (e.key === "+" || e.key === "=") zoomAt(1.7, W / 2, Hh / 2, true); else if (e.key === "-") zoomAt(1 / 1.7, W / 2, Hh / 2, true); else if (e.key === "0") home(true); else if (e.key === "Escape") closeCall(); else return;
      e.preventDefault();
    });
    // + goes to the find whose label is open, else to the middle of the finds on the screen, so a pin never slides out of sight
    function aim() {
      if (call) return call.c;
      const on = finds.filter((p) => { const X = sx(p.x), Y = sy(p.y); return X > 0 && X < W && Y > 0 && Y < Hh + 20; });
      if (!on.length) return me && !me.off && sx(me.x) > 0 && sx(me.x) < W && sy(me.y) > 0 && sy(me.y) < Hh ? me : null;
      const xs = on.map((p) => p.x), ys = on.map((p) => p.y), m = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }, K = k * 2;
      return on.some((p) => Math.abs(p.x - m.x) * K < W / 2 - 30 && Math.abs(p.y - m.y) * K < Hh / 2 - 50) ? m : on.reduce((a, p) => (Math.hypot(p.x - cx, p.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? p : a));
    }
    btn("in").onclick = () => { const p = aim(); if (p) fly({ cx: p.x, cy: p.y - 20 / (k * 2), k: (anim ? anim.k1 : k) * 2 }, 300); else zoomAt(2, W / 2, Hh / 2, true); }; btn("out").onclick = () => zoomAt(0.5, W / 2, Hh / 2, true); btn("fit").onclick = () => home(true);
    btn("me").onclick = () => { if (!me) return; if (me.off) showNote(); else fly({ cx: me.x, cy: me.y, k: Math.max(k, minK * 14) }, 600); };

    // ---------- Callout ----------
    function hitPin(x, y) { let best = null, bd = 30; for (const c of clusters) { const d = Math.hypot(sx(c.x) - x, sy(c.y) - 16 - y); if (d < bd) { bd = d; best = c; } } return best; }
    function openPin(c) {
      closeCall(); const it = c.items;
      if (it.length > 1) {
        const xs = it.map((p) => p.x), ys = it.map((p) => p.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), fit = Math.min((W - 110) / Math.max(w, 1e-6), (Hh - 150) / Math.max(h, 1e-6));
        if (Math.max(w, h) * MAXK > 40) { fly({ cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, k: Math.max(k * 1.6, Math.min(MAXK, fit)) }, 480); sr.textContent = `${it.length} finds, zooming in`; return; }
      }
      label(c);
    }
    function label(c) {
      closeCall(); const it = c.items, d = document.createElement("div"); d.className = "tm-call" + (it.length > 1 ? " list" : "");
      for (const f of it) { const b = document.createElement("button"); b.type = "button"; const s = document.createElement("span"); s.textContent = f.name || "Unnamed find"; b.appendChild(s); b.insertAdjacentHTML("beforeend", svg("go")); b.setAttribute("aria-label", `${f.name || "Unnamed find"}, open in journal`); b.onclick = () => { if (opt.onFind) opt.onFind(f.id); }; d.appendChild(b); }
      view.appendChild(d); call = { c, el: d, w: d.offsetWidth, h: d.offsetHeight }; sr.textContent = it.length > 1 ? `${it.length} finds here` : it[0].name || ""; paint();
    }
    function closeCall() { if (call) { call.el.remove(); call = null; paint(); } }
    function placeCall() {
      if (!call) return; if (!clusters.includes(call.c)) { const m = clusters.find((c) => c.items.includes(call.c.items[0]) && c.items.length === call.c.items.length); if (m) call.c = m; else { closeCall(); return; } }
      // off the screen, the label goes with its pin
      const X = sx(call.c.x), Y = sy(call.c.y), n = call.c.items.length, gone = X < -12 || X > W + 12 || Y < 0 || Y > Hh + 40; call.el.style.visibility = gone ? "hidden" : ""; if (gone) return; const top = Y - (n > 1 ? 46 : 36) - call.h, x = Math.max(8, Math.min(W - call.w - 8, X - call.w / 2)), y = top < 8 ? Y + 10 : top; call.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    }
    let noteTimer = 0;
    function showNote() { note.textContent = "You\u2019re outside this map, which covers New England. Your finds still save their location."; note.hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.hidden = true; }, 7000); }

    // ---------- Public ----------
    const num = (v) => typeof v === "number" && isFinite(v);
    let sig = null;
    function setFinds(list) { const s = JSON.stringify(list || []); if (s === sig) return; sig = s; finds = (list || []).filter((f) => f && num(f.lat) && num(f.lng) && Math.abs(f.lat) < 85).map((f) => ({ id: f.id, name: f.name, ...M.project(f.lat, f.lng) })).filter((p) => p.x >= 0 && p.x <= M.w && p.y >= 0 && p.y <= M.h); closeCall(); paint(); }
    function setPosition(p) {
      const ok = p && num(p.lat) && num(p.lng) && Math.abs(p.lat) < 85; btn("me").hidden = !ok; if (!ok) { me = null; note.hidden = true; paint(); return; }
      const q = M.project(p.lat, p.lng), off = !inHome(p.lat, p.lng), first = !me; me = { ...q, lat: p.lat, lng: p.lng, acc: num(p.accuracy) ? p.accuracy : 0, off }; if (off && first) showNote(); if (!off) note.hidden = true; paint();
    }
    function setTheme(t) { const n = PAL[t === "dark" ? "dark" : "light"]; if (n !== pal) { pal = n; paint(); } }
    /** All finds in view, not closer than a town */
    function frameFinds(soft) {
      if (!finds.length || !W) return false;
      const xs = finds.map((p) => p.x), ys = finds.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const to = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, k: Math.max(minK, Math.min(minK * 2 ** 4, (W - 120) / Math.max(x1 - x0, 1e-6), (Hh - 150) / Math.max(y1 - y0, 1e-6))) };
      if (soft) fly(to, 500); else { cx = to.cx; cy = to.cy; k = to.k; clamp(); paint(); } return true;
    }
    /** Goes to one find and opens its label */
    function select(id) { const f = finds.find((p) => p.id === id); if (!f) return false; closeCall(); want = id; fly({ cx: f.x, cy: f.y, k: Math.max(k, minK * 2 ** 4.5) }, 500); return true; }
    function centerOn(lat, lng, zoom) { const p = M.project(lat, lng); fly({ cx: p.x, cy: p.y, k: minK * 2 ** (zoom === undefined ? 4 : zoom) }, 600); }
    const ro = root.ResizeObserver ? new ResizeObserver(size) : null; if (ro) ro.observe(view); else root.addEventListener("resize", size);
    const redo = () => { widths.clear(); labelKey = ""; paint(); }; if (document.fonts && document.fonts.load) Promise.all(["700 13px Overpass", "italic 500 12px Overpass"].map((f) => document.fonts.load(f))).then(redo, () => {});
    if (L.relief && root.createImageBitmap) createImageBitmap(new Blob([L.relief], { type: "image/webp" })).then((b) => { relief = b; scene = null; paint(); }, () => {});
    setFinds(opt.finds); size(); frameFinds(false); setPosition(opt.position || null);
    return { frameFinds, select, setFinds, setPosition, setTheme, centerOn, fit: () => home(true), stats, view: () => ({ ...M.unproject(cx, cy), zoom: LV(), k, labels: labels.length }), ready: () => Boolean(relief),
      destroy() { dead = true; cancelAnimationFrame(raf); clearTimeout(sceneTimer); clearTimeout(noteTimer); clearTimeout(tapTimer); if (ro) ro.disconnect(); else root.removeEventListener("resize", size); if (relief && relief.close) relief.close(); el.remove(); } };
  }

  const api = { mount, parse, cluster, inHome, near };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.TinyMap = api;
})(typeof window !== "undefined" ? window : globalThis);
