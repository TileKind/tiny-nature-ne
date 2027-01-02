/* Recognition maths shared by the app, its worker and its tests. No DOM access. */
(function (root) {
  "use strict";

  const DEADLY = /^Deadly/;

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

  // Share of the "not a plant or mushroom" classes (mapped to species -1)
  function otherShare(probs, map) {
    let p = 0;
    if (probs) for (let i = 0; i < probs.length; i++) if (map[i] < 0) p += probs[i];
    return p;
  }

  function bestClass(probs, map) {
    let idx = -1;
    for (let i = 0; i < probs.length; i++) if (map[i] >= 0 && (idx < 0 || probs[i] > probs[idx])) idx = i;
    return { idx, prob: idx < 0 ? 0 : probs[idx] };
  }

  // v4 only: skip the worldwide model when the Northeast model already has a firm answer.
  function needsGlobal(probs, map, species, fusion, otherThreshold) {
    if (otherShare(probs, map) >= otherThreshold) return false;
    const b = bestClass(probs, map);
    if (b.prob >= fusion.global_skip_threshold) return false;
    return !(species[map[b.idx]].kind === "M" && b.prob >= fusion.mushroom_skip_threshold);
  }

  // One model: class shares become species shares.
  function fromOne(probs, map, n) {
    const p = new Float64Array(n);
    for (let i = 0; i < probs.length; i++) if (map[i] >= 0) p[map[i]] += probs[i];
    return { p, other: otherShare(probs, map) };
  }

  // v4's two models, combined exactly as v4 did. hybrid=false when only one of them was asked for by the user.
  function fuse(ne, gl, neMap, glMap, species, fusion, hybrid) {
    let wN = 1, wG = 1;
    if (ne && gl) {
      const pN = bestClass(ne, neMap).prob, pG = bestClass(gl, glMap).prob;
      const sN = 0.08 + pN * pN * 1.12, sG = 0.08 + pG * pG;
      wN = sN / (sN + sG); wG = sG / (sN + sG);
    }
    const p = new Float64Array(species.length);
    let total = 0;
    const add = (probs, map, w, worldwide) => {
      if (!probs) return;
      for (let i = 0; i < probs.length; i++) {
        const s = map[i], local = s < 0 || species[s].tier === 1 || species[s].tier === 3;
        const v = probs[i] * w * (hybrid && worldwide && !local ? fusion.nonregional_weight : 1);
        total += v;
        if (s >= 0 && probs[i] >= 0.0005) p[s] += v;
      }
    };
    add(ne, neMap, wN, false);
    add(gl, glMap, wG, true);
    if (total > 0) for (let i = 0; i < p.length; i++) p[i] /= total;
    return { p, other: otherShare(ne, neMap) };
  }

  // ---------- Where and when ----------
  function parseRange(buf) {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x31474e52) throw new Error("range file not recognised");       // "RNG1"
    const n = dv.getUint32(4, true), r = { n, rows: dv.getUint32(8, true), cols: dv.getUint32(12, true), lat0: dv.getFloat32(16, true), lon0: dv.getFloat32(20, true), step: dv.getFloat32(24, true) };
    const total = dv.getUint32(28, true);
    let o = 32;
    const take = (T, len) => { const bytes = len * T.BYTES_PER_ELEMENT, a = o % T.BYTES_PER_ELEMENT ? new T(buf.slice(o, o + bytes)) : new T(buf, o, len); o += bytes; return a; };
    r.offsets = take(Uint32Array, n + 1); r.cell = take(Uint16Array, total); r.q = take(Uint8Array, total);
    r.absent = take(Uint8Array, n); r.month = take(Uint8Array, n * 12); r.flags = take(Uint8Array, n); r.records = take(Uint32Array, n);
    return r;
  }

  const llr = (q) => q / 16 - 8;

  function around(r, lat, lon) {
    const gx = (lon - r.lon0) / r.step - 0.5, gy = (lat - r.lat0) / r.step - 0.5, x0 = Math.floor(gx), y0 = Math.floor(gy), out = [];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x = x0 + dx, y = y0 + dy, w = (dx ? gx - x0 : 1 - gx + x0) * (dy ? gy - y0 : 1 - gy + y0);
      if (x >= 0 && y >= 0 && x < r.cols && y < r.rows && w > 0) out.push([y * r.cols + x, w]);
    }
    const sum = out.reduce((a, c) => a + c[1], 0);
    return sum > 0 ? out.map((c) => [c[0], c[1] / sum]) : [];
  }

  function placeValue(r, s, cells) {
    if (!cells.length || r.flags[s] & 1) return 0;
    let v = 0;
    for (const [c, w] of cells) {
      let q = r.absent[s];
      for (let i = r.offsets[s]; i < r.offsets[s + 1]; i++) if (r.cell[i] === c) { q = r.q[i]; break; }
      v += w * llr(q);
    }
    return v;
  }
  const monthValue = (r, s, m) => (m == null || r.flags[s] & 3 ? 0 : llr(r.month[s * 12 + m]));

  // ctx: { lat, lon, month 0-11 }, any of them null. The "not a plant" share isn't adjusted.
  // How many of a species' records lie around here in this month, up to a factor that is the same for every species.
  // null for house plants and species with too few records, whose numbers say nothing.
  function hereNow(r, s, cells, month) {
    if (r.flags[s] & 1 || (month != null && r.flags[s] & 2)) return null;
    return r.records[s] * Math.exp(placeValue(r, s, cells) + monthValue(r, s, month));
  }

  function applyPrior(img, r, prior, ctx) {
    if (!r || !prior || !prior.on || !ctx || r.n !== img.p.length) return img.p;
    const cells = ctx.lat == null || ctx.lon == null ? [] : around(r, ctx.lat, ctx.lon);
    if (!cells.length && ctx.month == null) return img.p;
    const cl = (v) => Math.max(prior.lo, Math.min(prior.hi, v)), out = new Float64Array(img.p.length);
    let before = 0, after = 0;
    for (let s = 0; s < out.length; s++) {
      const p = img.p[s];
      if (p <= 0) continue;
      before += p;
      out[s] = p * Math.exp(prior.alpha * cl(placeValue(r, s, cells)) + prior.beta * cl(monthValue(r, s, ctx.month)));
      after += out[s];
    }
    const k = after + Math.max(0, 1 - before);      // whatever isn't a species keeps its share
    if (!(k > 0)) return img.p;
    for (let s = 0; s < out.length; s++) out[s] /= k;
    return out;
  }

  // ---------- The answer ----------
  // singles: one { p } per photo when there are several. They never change the answer, only the deadly check.
  // stops: { hold: [genus], hold_except: [scientific name] }, or the catalog itself: groups whose species photos can't tell apart.
  function decide(img, species, t, range, prior, ctx, singles, stops) {
    const adj = applyPrior(img, range, prior, ctx);
    const order = [];
    for (let s = 0; s < adj.length; s++) if (adj[s] > 0) order.push(s);
    order.sort((a, b) => adj[b] - adj[a]);
    const top = order.slice(0, 6).map((s) => ({ s, p: adj[s] }));
    const sum = (field) => {
      const m = new Map();
      for (const s of order) { const k = species[s][field]; if (k) m.set(k, (m.get(k) || 0) + adj[s]); }
      let best = null;
      for (const [name, p] of m) if (!best || p > best.p) best = { name, p };
      return best;
    };
    const alone = singles && singles.length > 1 ? singles : [];
    const deadly = danger([img.p, adj].concat(...alone.map((one) => [one.p, applyPrior(one, range, prior, ctx)])), species);
    const r = { top, genus: sum("genus"), family: sum("family"), deadly, other: img.other, shifted: adj !== img.p && order.length > 0 && argmax(img.p) !== order[0] };
    // a photo that names a species without place and season keeps the stricter warning, even if they, or another photo, make it unsure
    r.sure = [img].concat(alone).some((one) => one.other < t.other && one.p.some((x) => x >= t.species));
    // Stop at the genus: never a species, whatever its share. The deadly check then uses the stricter limit, as for a named species.
    r.held = top.length > 0 && onHold(species[top[0].s], stops);
    if (r.held) r.sure = true;
    r.verdict = verdict(r, t);
    if (r.held && /^(strong|likely|genus|family|unsure)$/.test(r.verdict)) {
      const g = species[top[0].s].genus, p = order.reduce((a, s) => a + (species[s].genus === g ? adj[s] : 0), 0);
      if (p >= t.species || p >= t.genus) { r.genus = { name: g, p }; r.verdict = "genus"; } else r.verdict = verdict(r, Object.assign({}, t, { species: Infinity, strong: Infinity }));
    }
    r.alert = deadlyAlert(r, r.verdict === "strong" || r.verdict === "likely" ? top[0].s : null, species, t);
    return r;
  }

  const onHold = (sp, stops) => Boolean(stops && (stops.hold || []).includes(sp.genus) && !(stops.hold_except || []).includes(sp.sci || sp.name));

  // The largest deadly share, and the largest total of all deadly shares, over every set of scores: all photos together
  // and each photo alone, each with and without place and season. So nothing added later can take a warning away.
  // Returns { s: species, p: its share, total } or null. The species comes from the first set holding the largest share.
  function danger(sets, species) {
    const deadly = [];
    for (let s = 0; s < species.length; s++) if (DEADLY.test(species[s].caution)) deadly.push(s);
    let s = -1, p = 0, total = 0;
    for (const v of sets) {
      let all = 0;
      for (const i of deadly) { all += v[i]; if (v[i] > p) { p = v[i]; s = i; } }
      if (all > total) total = all;
    }
    return s < 0 ? null : { s, p, total };
  }

  function argmax(a) { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; }

  // "other" | "strong" | "likely" | "genus" | "family" | "unsure"
  function verdict(r, t) {
    if (r.other >= t.other) return "other";
    const p = r.top[0] ? r.top[0].p : 0;
    if (p >= Math.max(t.strong || 0.85, t.species)) return "strong";
    if (p >= t.species) return "likely";
    if (r.genus && r.genus.p >= t.genus) return "genus";
    if (t.family && r.family && r.family.p >= t.family) return "family";
    return "unsure";
  }

  // A deadly species to warn about beside an answer that isn't itself deadly, or null. named: species index, or null when
  // nothing is named; then, unless a photo alone would name a species, the bar is 1%, so a list of guesses isn't all warnings.
  // "Nothing plant-like found" doesn't silence it. The Python accuracy report uses the same rule.
  function deadlyAlert(r, named, species, t) {
    if (!r.deadly || (named != null && DEADLY.test(species[named].caution))) return null;
    const one = t.deadly_alert == null ? 0.005 : t.deadly_alert, sum = t.deadly_total == null ? 0.1 : t.deadly_total;
    const alone = r.deadly.p >= (named != null || r.sure ? one : Math.max(one, 0.01));
    return alone || r.deadly.total >= sum ? { s: r.deadly.s, p: r.deadly.p, total: r.deadly.total, many: !alone } : null;
  }

  // A poisonous guess close behind a named species that carries no such warning itself, or null
  function toxicRunnerUp(r, named, species) {
    if (named == null || /^(Deadly|Toxic)/.test(species[named].caution)) return null;
    return r.top.find((x) => x.s !== named && x.p >= 0.15 && /^Toxic/.test(species[x.s].caution)) || null;
  }

  // A touch-me-not guess close behind a named species that carries no such warning itself, or null
  function touchRunnerUp(r, named, species) {
    if (named == null || /^Touch/.test(species[named].caution)) return null;
    return r.top.find((x) => x.s !== named && x.p >= 0.15 && /^Touch/.test(species[x.s].caution)) || null;
  }

  // Do these photos show two plants? list: one array of species shares per photo. Returns the photos that clearly show something else than
  // the first one (or than the others, when the first is the odd one), or []. Clearly: a plant against a mushroom, or another genus, each at 60% or more.
  function twoPlants(list, species) {
    if (list.length < 2) return [];
    const see = list.map((p) => {
      const g = new Map(), k = { P: 0, M: 0 };
      for (let s = 0; s < p.length; s++) if (p[s] > 0) { g.set(species[s].genus, (g.get(species[s].genus) || 0) + p[s]); k[species[s].kind] += p[s]; }
      let best = ["", 0];
      for (const x of g) if (x[1] > best[1]) best = x;
      return { g, k, best };
    });
    const sure = (a) => (a.k.P >= 0.8 ? "P" : a.k.M >= 0.8 ? "M" : "");
    const clash = (a, b) => (sure(a) && sure(b) && sure(a) !== sure(b)) || (a.best[1] >= 0.6 && b.best[1] >= 0.6 && (a.g.get(b.best[0]) || 0) < 0.15 && (b.g.get(a.best[0]) || 0) < 0.15);
    const all = list.map((_p, i) => i), others = all.filter((i) => clash(see[0], see[i]));
    if (others.length) return others;
    const last = all.filter((i) => i && all.some((j) => j && j < i && clash(see[j], see[i])));
    return last.length < all.length ? last : [];
  }

  // Index of a photo that clearly shows something else than the rest, or -1.
  function oddOneOut(list, species) {
    if (list.length < 2) return -1;
    const best = list.map((p) => { const s = argmax(p); return { s, p: p[s], g: species[s].genus }; });
    const last = list.length - 1, rest = best.slice(0, last);
    return best[last].p >= 0.6 && rest.some((b) => b.p >= 0.6) && rest.every((b) => b.p < 0.3 || b.g !== best[last].g) ? last : -1;
  }

  // ---------- Everyday names of families ----------
  // Established English names only (USDA PLANTS, Flora of North America, field guides). A family without one shows its Latin name.
  const FAMILIES = new Map(`Acanthaceae:Acanthus|Acoraceae:Sweet flag|Actinidiaceae:Kiwi|Aizoaceae:Ice plant|Alismataceae:Water plantain|Alstroemeriaceae:Peruvian lily|Altingiaceae:Sweetgum|Amaranthaceae:Amaranth|Amaryllidaceae:Amaryllis and onion|Anacardiaceae:Sumac|Annonaceae:Pawpaw|Apiaceae:Carrot|Apocynaceae:Dogbane and milkweed|Aquifoliaceae:Holly|Araceae:Arum|Araliaceae:Ginseng|Araucariaceae:Monkey puzzle|Arecaceae:Palm|Aristolochiaceae:Birthwort|Asparagaceae:Asparagus|Asphodelaceae:Aloe|Aspleniaceae:Spleenwort|Asteraceae:Daisy|Athyriaceae:Lady fern|Balsaminaceae:Touch-me-not|Basellaceae:Madeira vine|Begoniaceae:Begonia|Berberidaceae:Barberry|Betulaceae:Birch|Bignoniaceae:Trumpet creeper|Blechnaceae:Chain fern|Boraginaceae:Borage|Brassicaceae:Mustard|Bromeliaceae:Pineapple|Butomaceae:Flowering rush|Buxaceae:Boxwood|Cabombaceae:Water shield|Cactaceae:Cactus|Calycanthaceae:Sweetshrub|Campanulaceae:Bellflower|Cannabaceae:Hemp|Cannaceae:Canna|Caprifoliaceae:Honeysuckle|Caricaceae:Papaya|Caryophyllaceae:Pink|Celastraceae:Bittersweet|Cephalotaxaceae:Plum yew|Ceratophyllaceae:Hornwort|Cercidiphyllaceae:Katsura|Characeae:Stonewort|Cistaceae:Rockrose|Cleomaceae:Spiderflower|Clethraceae:Summersweet|Colchicaceae:Autumn crocus|Commelinaceae:Spiderwort|Convolvulaceae:Morning glory|Cornaceae:Dogwood|Crassulaceae:Stonecrop|Cucurbitaceae:Gourd|Cupressaceae:Cypress|Cycadaceae:Cycad|Cyperaceae:Sedge|Cystopteridaceae:Bladder fern|Dennstaedtiaceae:Bracken|Diapensiaceae:Diapensia|Dioscoreaceae:Yam|Droseraceae:Sundew|Dryopteridaceae:Wood fern|Ebenaceae:Persimmon|Elaeagnaceae:Oleaster|Equisetaceae:Horsetail|Ericaceae:Heath|Eriocaulaceae:Pipewort|Euphorbiaceae:Spurge|Fabaceae:Pea|Fagaceae:Beech and oak|Garryaceae:Silktassel|Gelsemiaceae:Jessamine|Gentianaceae:Gentian|Geraniaceae:Geranium|Gesneriaceae:African violet|Ginkgoaceae:Ginkgo|Grossulariaceae:Currant|Haloragaceae:Water milfoil|Hamamelidaceae:Witch hazel|Hydrangeaceae:Hydrangea|Hydrocharitaceae:Frogbit|Hymenophyllaceae:Filmy fern|Hypericaceae:St. John's wort|Hypoxidaceae:Star grass|Iridaceae:Iris|Isoetaceae:Quillwort|Iteaceae:Sweetspire|Juglandaceae:Walnut|Juncaceae:Rush|Juncaginaceae:Arrow grass|Lamiaceae:Mint|Lardizabalaceae:Chocolate vine|Lauraceae:Laurel|Lentibulariaceae:Bladderwort|Liliaceae:Lily|Limnanthaceae:Meadowfoam|Linaceae:Flax|Linderniaceae:False pimpernel|Lycopodiaceae:Clubmoss|Lygodiaceae:Climbing fern|Lythraceae:Loosestrife|Magnoliaceae:Magnolia|Malvaceae:Mallow|Marantaceae:Prayer plant|Marsileaceae:Water clover|Melanthiaceae:Trillium|Melastomataceae:Meadow beauty|Meliaceae:Mahogany|Menispermaceae:Moonseed|Menyanthaceae:Buckbean|Molluginaceae:Carpetweed|Montiaceae:Spring beauty|Moraceae:Mulberry|Musaceae:Banana|Myricaceae:Bayberry|Nartheciaceae:Bog asphodel|Nelumbonaceae:Lotus|Nyctaginaceae:Four o'clock|Nymphaeaceae:Water lily|Nyssaceae:Tupelo|Oleaceae:Olive|Onagraceae:Evening primrose|Onocleaceae:Sensitive fern|Ophioglossaceae:Adder's tongue fern|Orchidaceae:Orchid|Orobanchaceae:Broomrape|Osmundaceae:Royal fern|Oxalidaceae:Wood sorrel|Paeoniaceae:Peony|Papaveraceae:Poppy|Passifloraceae:Passionflower|Paulowniaceae:Princess tree|Penthoraceae:Ditch stonecrop|Phrymaceae:Lopseed|Phytolaccaceae:Pokeweed|Pinaceae:Pine|Piperaceae:Pepper|Plantaginaceae:Plantain|Platanaceae:Sycamore|Plumbaginaceae:Leadwort|Poaceae:Grass|Podocarpaceae:Podocarp|Podostemaceae:Riverweed|Polemoniaceae:Phlox|Polygalaceae:Milkwort|Polygonaceae:Buckwheat|Polypodiaceae:Polypody fern|Polytrichaceae:Haircap moss|Pontederiaceae:Pickerelweed|Portulacaceae:Purslane|Potamogetonaceae:Pondweed|Primulaceae:Primrose|Proteaceae:Protea|Psilotaceae:Whisk fern|Pteridaceae:Maidenhair fern|Ranunculaceae:Buttercup|Resedaceae:Mignonette|Rhamnaceae:Buckthorn|Rosaceae:Rose|Rubiaceae:Coffee|Ruppiaceae:Ditch grass|Rutaceae:Citrus|Salicaceae:Willow|Salviniaceae:Floating fern|Santalaceae:Sandalwood|Sapindaceae:Soapberry and maple|Sarraceniaceae:Pitcher plant|Saururaceae:Lizard's tail|Saxifragaceae:Saxifrage|Scheuchzeriaceae:Pod grass|Sciadopityaceae:Umbrella pine|Scrophulariaceae:Figwort|Selaginellaceae:Spikemoss|Simaroubaceae:Quassia|Smilacaceae:Greenbrier|Solanaceae:Nightshade|Sphagnaceae:Peat moss|Staphyleaceae:Bladdernut|Strelitziaceae:Bird of paradise|Styracaceae:Snowbell|Symplocaceae:Sweetleaf|Tamaricaceae:Tamarisk|Taxaceae:Yew|Theaceae:Tea|Thelypteridaceae:Marsh fern|Thymelaeaceae:Mezereum|Tofieldiaceae:False asphodel|Tropaeolaceae:Nasturtium|Typhaceae:Cattail|Ulmaceae:Elm|Urticaceae:Nettle|Verbenaceae:Verbena|Viburnaceae:Viburnum and elder|Violaceae:Violet|Vitaceae:Grape|Woodsiaceae:Cliff fern|Xyridaceae:Yellow-eyed grass|Zosteraceae:Eelgrass|Zygophyllaceae:Caltrop|Agaricaceae:Field mushroom|Albatrellaceae:Albatrellus|Amanitaceae:Amanita|Auriculariaceae:Wood ear|Auriscalpiaceae:Earpick fungus|Bankeraceae:Tooth fungus|Boletaceae:Bolete|Cantharellaceae:Chanterelle|Cladoniaceae:Cup lichen and reindeer lichen|Clavariaceae:Coral fungus|Cortinariaceae:Webcap|Entolomataceae:Pinkgill|Erysiphaceae:Powdery mildew|Exobasidiaceae:Azalea gall|Fistulinaceae:Beefsteak fungus|Geastraceae:Earthstar|Geoglossaceae:Earth tongue|Gloeophyllaceae:Mazegill|Gomphidiaceae:Spike-cap|Helvellaceae:Saddle fungus|Hericiaceae:Tooth fungus|Hydnaceae:Hedgehog and chanterelle|Hydnangiaceae:Deceiver|Hygrophoraceae:Waxcap|Hymenogastraceae:Galerina and Hebeloma|Inocybaceae:Fibrecap|Lycoperdaceae:Puffball|Morchellaceae:Morel|Mycenaceae:Bonnet|Nidulariaceae:Bird's nest fungus|Omphalotaceae:Jack-o'-lantern|Parmeliaceae:Shield lichen|Paxillaceae:Rollrim|Peltigeraceae:Pelt lichen|Pezizaceae:Cup fungus|Phallaceae:Stinkhorn|Pleurotaceae:Oyster mushroom|Pluteaceae:Deer mushroom|Polyporaceae:Bracket fungus|Psathyrellaceae:Brittlestem and inkcap|Pucciniaceae:Rust fungus|Russulaceae:Brittlegill and milkcap|Sarcoscyphaceae:Scarlet cup|Schizophyllaceae:Split gill|Sclerodermataceae:Earthball|Sparassidaceae:Cauliflower fungus|Stereaceae:Crust fungus|Strophariaceae:Roundhead|Suillaceae:Slippery jack|Taphrinaceae:Leaf curl|Tremellaceae:Jelly fungus|Umbilicariaceae:Rock tripe|Ustilaginaceae:Smut fungus|Xylariaceae:Dead man's fingers`.split("|").map((x) => x.split(":")));
  const familyName = (f) => (FAMILIES.has(f) ? `${FAMILIES.get(f)} family` : f ? `${f} family` : "");

  // ---------- Finding a species by name ----------
  // "Queen Anne's lace", "queen annes lace" and "lace queen-anne" all come down to the same words
  const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'\u2018\u2019`.]/g, "").replace(/[^a-z0-9\u00df-\uffff]+/g, " ").trim();
  function searchKey(names) { const t = names.map(plain).filter(Boolean); return { text: ` ${t.join(" | ")} `, tight: t.join("|").replace(/ /g, ""), first: t[0] || "", words: Array.from(new Set(t.join(" ").split(" "))) }; }

  // One letter wrong, missing, extra, or two swapped. The end of the word may still be untyped.
  function nearly(a, b) {
    if (a[0] !== b[0] && a[1] !== b[1]) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i += 1;
    const from = (x, y) => b.startsWith(a.slice(x), y);
    return i === a.length || from(i + 1, i + 1) || from(i + 1, i) || from(i, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && from(i + 2, i + 2));
  }

  // items: [{ key: searchKey(...) }]. Every word must be there, in any order. Only when nothing fits, one typo a word is forgiven.
  function findByName(items, query) {
    const q = plain(query), words = q.split(" ").filter(Boolean), tight = q.replace(/ /g, "");
    if (!q) return items.slice();
    const hits = [];
    for (const it of items) {
      const k = it.key;
      if (words.every((w) => k.text.includes(w)) || (tight.length > 3 && k.tight.includes(tight))) hits.push([k.first.startsWith(q) ? 3 : k.text.includes(`| ${q}`) ? 2 : words.every((w) => k.text.includes(` ${w}`)) ? 1 : 0, it]);
    }
    if (!hits.length && words.some((w) => w.length > 3)) {
      for (const it of items) if (words.every((w) => it.key.text.includes(` ${w}`) || (w.length > 3 && it.key.words.some((x) => nearly(w, x))))) hits.push([0, it]);
    }
    return hits.sort((a, b) => b[0] - a[0]).map((h) => h[1]);
  }

  // ---------- Photo details, read from the file's own notes without opening the picture ----------
  // JPEG: { lat, lon, year, month, day }, any of them missing
  function readExif(buf) {
    const out = {}, dv = new DataView(buf);
    try {
      if (dv.getUint16(0) !== 0xffd8) return out;
      let o = 2;
      while (o + 4 < dv.byteLength) {
        const tag = dv.getUint16(o), len = dv.getUint16(o + 2);
        if (tag === 0xffe1 && dv.getUint32(o + 4) === 0x45786966) { tiff(dv, o + 10, out); break; }
        if ((tag & 0xff00) !== 0xff00 || tag === 0xffda) break;
        o += 2 + len;
      }
    } catch (_e) { /* damaged details are ignored */ }
    return realPlace(out);
  }
  function realPlace(out) {
    if (!(Math.abs(out.lat) <= 90 && Math.abs(out.lon) <= 180) || (out.lat === 0 && out.lon === 0)) { delete out.lat; delete out.lon; }
    return out;
  }
  // DataView throws on any read past its end, so a damaged file stops here instead of giving nonsense
  function tiff(dv, b, out) {
    const le = dv.getUint16(b) === 0x4949, u16 = (p) => dv.getUint16(p, le), u32 = (p) => dv.getUint32(p, le);
    const walk = (off, fn) => { const n = u16(b + off); for (let i = 0; i < n; i++) { const e = b + off + 2 + i * 12; fn(u16(e), e); } };
    const text = (e) => { const n = u32(e + 4), p = n > 4 ? b + u32(e + 8) : e + 8; let s = ""; for (let i = 0; i < Math.min(n, 64); i++) { const c = dv.getUint8(p + i); if (c) s += String.fromCharCode(c); } return s; };
    const degrees = (e) => { const p = b + u32(e + 8), v = (i) => u32(p + i * 8) / (u32(p + i * 8 + 4) || 1); return v(0) + v(1) / 60 + v(2) / 3600; };
    const date = (s) => { const m = /^(\d{4}):(\d\d):(\d\d)/.exec(s); if (m && +m[1] > 1990 && +m[2] >= 1 && +m[2] <= 12) { out.year = +m[1]; out.month = +m[2] - 1; out.day = +m[3]; } };
    let exif = 0, gps = 0;
    walk(u32(b + 4), (t, e) => { if (t === 0x8769) exif = u32(e + 8); else if (t === 0x8825) gps = u32(e + 8); });
    if (exif) walk(exif, (t, e) => { if (t === 0x9003 || (t === 0x9004 && out.month == null)) date(text(e)); });
    if (gps) {
      let la, lo, ns = "N", ew = "E";
      walk(gps, (t, e) => { if (t === 1) ns = text(e); else if (t === 2) la = degrees(e); else if (t === 3) ew = text(e); else if (t === 4) lo = degrees(e); });
      if (isFinite(la) && isFinite(lo)) { out.lat = ns[0] === "S" ? -la : la; out.lon = ew[0] === "W" ? -lo : lo; }
    }
  }

  // Width times height of a JPEG, or 0
  function jpegPixels(buf) {
    const dv = new DataView(buf);
    try {
      for (let o = 2; o + 9 < dv.byteLength;) {
        const m = dv.getUint8(o + 1);
        if (dv.getUint8(o) !== 0xff || m === 0xda) return 0;
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return dv.getUint16(o + 5) * dv.getUint16(o + 7);
        o += 2 + dv.getUint16(o + 2);
      }
    } catch (_e) { /* not known */ }
    return 0;
  }

  // file: a File or Blob. Only the parts that hold the notes are read.
  // -> { kind: "jpeg" | "heif" | "", pixels: 0 when not known, meta: { lat, lon, year, month, day } }. Never throws.
  async function photoDetails(file) {
    const got = { kind: "", pixels: 0, meta: {} };
    try {
      const head = await file.slice(0, 262144).arrayBuffer(), dv = new DataView(head);
      if (dv.byteLength > 12 && dv.getUint16(0) === 0xffd8) { got.kind = "jpeg"; got.meta = readExif(head); got.pixels = jpegPixels(head); }
      else if (dv.byteLength > 12 && dv.getUint32(4) === 0x66747970) { got.kind = "heif"; await heif(file, got); }     // "ftyp"
    } catch (_e) { /* damaged details are ignored */ }
    return got;
  }

  // HEIC, HEIF and AVIF (ISO 23008-12): the file's "meta" box says where its Exif item lies
  async function heif(file, got) {
    const read = async (at, n) => {
      if (!(Number.isSafeInteger(at) && Number.isSafeInteger(n) && at >= 0 && n > 0 && at + n <= file.size)) throw new RangeError("outside the file");
      return new DataView(await file.slice(at, at + n).arrayBuffer());
    };
    let meta = null;
    for (let at = 0, i = 0; i < 64 && at + 8 <= file.size; i++) {
      const h = await read(at, Math.min(16, file.size - at));
      let size = h.getUint32(0), head = 8;
      if (size === 1) { size = h.getUint32(8) * 4294967296 + h.getUint32(12); head = 16; } else if (size === 0) size = file.size - at;
      if (size < head) return;
      if (h.getUint32(4) === 0x6d657461) { if (size > 4194304) return; meta = await read(at + head, size - head); break; }   // "meta"
      at += size;
    }
    if (!meta) return;
    const boxes = (from, to, fn) => {
      for (let o = from; o + 8 <= to;) {
        let n = meta.getUint32(o), h = 8;
        if (n === 1) { n = meta.getUint32(o + 8) * 4294967296 + meta.getUint32(o + 12); h = 16; } else if (n === 0) n = to - o;
        if (n < h || o + n > to) return;
        fn(meta.getUint32(o + 4), o + h, o + n);
        o += n;
      }
    };
    const exif = [];
    let where = null;
    boxes(4, meta.byteLength, (type, a, z) => {
      if (type === 0x69696e66) boxes(a + (meta.getUint8(a) ? 8 : 6), z, (t, p) => {                                        // "iinf" holds one "infe" per item
        if (t !== 0x696e6665) return;
        const v = meta.getUint8(p), wide = v === 3 ? 2 : 0;
        if ((v === 2 || v === 3) && meta.getUint32(p + 8 + wide) === 0x45786966) exif.push(wide ? meta.getUint32(p + 4) : meta.getUint16(p + 4));
      });
      else if (type === 0x696c6f63) where = [a, z];                                                                        // "iloc"
      else if (type === 0x69707270) boxes(a, z, (t, p, q) => { if (t === 0x6970636f) boxes(p, q, (k, s) => { if (k === 0x69737065) got.pixels = Math.max(got.pixels, meta.getUint32(s + 4) * meta.getUint32(s + 8)); }); });   // "iprp", "ipco", "ispe"
    });
    if (!where || !exif.length) return;
    for (const [at, n] of extentsOf(meta, where[0], where[1], exif)) {
      const d = await read(at, Math.min(n, 262144)), out = {};
      let b = 4 + d.getUint32(0);                          // the item starts with the distance to the TIFF notes
      if (b + 6 <= d.byteLength && d.getUint32(b) === 0x45786966) b += 6;
      try { tiff(d, b, out); } catch (_e) { /* keep what was readable */ }
      realPlace(out);
      if (Object.keys(out).length) { got.meta = out; return; }
    }
  }
  // Item location box, versions 0 to 2. Only items that lie in this file as one piece, which is how phones write Exif.
  function extentsOf(dv, a, z, ids) {
    const v = dv.getUint8(a), b1 = dv.getUint8(a + 4), b2 = dv.getUint8(a + 5), sizes = [b1 >> 4, b1 & 15, b2 >> 4, v ? b2 & 15 : 0], out = [];
    let steps = 0;
    if (v > 2 || sizes.some((s) => s !== 0 && s !== 4 && s !== 8)) return out;
    let o = a + 6;
    const u = (n) => { if (o + n > z) throw new RangeError("box ends early"); const x = n === 0 ? 0 : n === 2 ? dv.getUint16(o) : n === 4 ? dv.getUint32(o) : dv.getUint32(o) * 4294967296 + dv.getUint32(o + 4); o += n; return x; };
    for (let left = u(v === 2 ? 4 : 2); left > 0; left--) {
      const id = u(v === 2 ? 4 : 2), way = v ? u(2) & 15 : 0, elsewhere = u(2), base = u(sizes[2]), n = u(2);
      for (let i = 0; i < n; i++) { if (++steps > 20000) throw new RangeError("too many pieces"); u(sizes[3]); const at = base + u(sizes[0]), len = u(sizes[1]); if (ids.includes(id) && n === 1 && way === 0 && elsewhere === 0 && len > 8) out.push([at, len]); }
    }
    return out;
  }

  // ---------- Framing: { zoom, cx, cy }, centre as a share of the photo ----------
  function frameBox(w, h, f) {
    const side = Math.min(w, h) / f.zoom, hx = side / 2 / w, hy = side / 2 / h;
    const cx = Math.max(hx, Math.min(1 - hx, f.cx)), cy = Math.max(hy, Math.min(1 - hy, f.cy));
    return { x: cx * w - side / 2, y: cy * h - side / 2, side, cx, cy };
  }

  const api = { softmax, average, otherShare, bestClass, needsGlobal, fromOne, fuse, parseRange, placeValue, monthValue, around, applyPrior, decide, verdict, danger, deadlyAlert, toxicRunnerUp, touchRunnerUp, twoPlants, hereNow, onHold, familyName, FAMILIES, oddOneOut, plain, searchKey, findByName, readExif, photoDetails, frameBox, llr, argmax };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TinyCore = api;
})(typeof self !== "undefined" ? self : this);
