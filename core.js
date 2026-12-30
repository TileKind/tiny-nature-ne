/* Recognition maths shared by the app and its tests. No DOM access. */
(function (root) {
  "use strict";

  function softmax(logits, temperature) {
    const t = temperature > 0 ? temperature : 1;
    let max = -Infinity;
    for (let i = 0; i < logits.length; i++) if (logits[i] > max) max = logits[i];
    const out = new Float32Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) { out[i] = Math.exp((logits[i] - max) / t); sum += out[i]; }
    for (let i = 0; i < out.length; i++) out[i] /= sum;
    return out;
  }

  function average(arrays) {
    if (!arrays.length) return null;
    const avg = new Float32Array(arrays[0].length);
    for (const a of arrays) for (let i = 0; i < avg.length; i++) avg[i] += a[i] / arrays.length;
    return avg;
  }

  // Best real species (the "not a plant or mushroom" class is never a species).
  function bestSpecies(probs, items) {
    let idx = -1;
    for (let i = 0; i < probs.length; i++) {
      if (items[i].category !== "Other" && (idx < 0 || probs[i] > probs[idx])) idx = i;
    }
    return { idx, prob: idx < 0 ? 0 : probs[idx] };
  }

  function otherProb(probs, items) {
    let p = 0;
    if (probs) for (let i = 0; i < probs.length; i++) if (items[i].category === "Other") p += probs[i];
    return p;
  }

  // Skip the worldwide model when the Northeast model already has a firm answer.
  function needsGlobal(neProbs, neItems, cfg) {
    if (otherProb(neProbs, neItems) >= cfg.otherThreshold) return false;
    const b = bestSpecies(neProbs, neItems);
    if (b.prob >= cfg.skipThreshold) return false;
    return !(neItems[b.idx].category === "Mushroom" && b.prob >= cfg.mushroomSkipThreshold);
  }

  function fuse(neProbs, glProbs, neItems, glItems, cfg) {
    const both = Boolean(neProbs && glProbs);
    let wN = 1, wG = 1;
    if (both) {
      const pN = bestSpecies(neProbs, neItems).prob, pG = bestSpecies(glProbs, glItems).prob;
      const sN = 0.08 + pN * pN * 1.12, sG = 0.08 + pG * pG;
      wN = sN / (sN + sG); wG = sG / (sN + sG);
    }
    const map = new Map();
    let total = 0;
    const add = (probs, items, w, tag) => {
      if (!probs) return;
      for (let i = 0; i < probs.length; i++) {
        const it = items[i];
        const prior = cfg.hybrid && (tag === "Global" || !cfg.globalPriorOnly) && it.category !== "Other" && !it.ne_regional ? cfg.nonregionalWeight : 1;
        const s = probs[i] * w * prior;
        total += s;
        if (it.category === "Other" || probs[i] < 0.0005) continue;
        const key = it.scientific_name.toLowerCase();
        const ex = map.get(key);
        if (ex) { ex.score += s; ex.sources.add(tag); if (!ex.caution) ex.caution = it.caution; }
        else map.set(key, Object.assign({}, it, { score: s, sources: new Set([tag]) }));
      }
    };
    add(neProbs, neItems, wN, "NE");
    add(glProbs, glItems, wG, "Global");
    const list = Array.from(map.values());
    for (const x of list) x.probability = total > 0 ? x.score / total : 0;
    list.sort((a, b) => b.probability - a.probability);
    // Most likely deadly species anywhere in the list, however far down
    const deadly = list.find((x) => /^Deadly/.test(x.caution || "")) || null;
    const genera = new Map();
    for (const x of list) {
      const g = genera.get(x.genus) || { genus: x.genus, family: x.family, prob: 0 };
      g.prob += x.probability;
      if (!g.family) g.family = x.family;
      genera.set(x.genus, g);
    }
    const topGenus = Array.from(genera.values()).sort((a, b) => b.prob - a.prob)[0] || null;
    return { top: list.slice(0, 5), topGenus, deadly, other: otherProb(neProbs, neItems) };
  }

  // "other" | "strong" | "likely" | "genus" | "unsure"
  function verdict(r, cfg) {
    if (r.other >= cfg.otherThreshold) return "other";
    const p = r.top[0] ? r.top[0].probability : 0;
    if (p >= Math.max(0.85, cfg.speciesThreshold)) return "strong";
    if (p >= cfg.speciesThreshold) return "likely";
    if (r.topGenus && r.topGenus.prob >= cfg.genusThreshold) return "genus";
    return "unsure";
  }

  // A deadly species worth mentioning beside a named answer that isn't itself marked deadly
  function deadlyLookalike(r, named, cfg) {
    if (!r.deadly || !named || /^Deadly/.test(named.caution || "")) return null;
    return r.deadly.scientific_name !== named.scientific_name && r.deadly.probability >= cfg.deadlyAlert ? r.deadly : null;
  }

  const api = { softmax, average, bestSpecies, otherProb, needsGlobal, fuse, verdict, deadlyLookalike };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TinyCore = api;
})(typeof self !== "undefined" ? self : this);
