/* NE Nature Pro survival guide. Plain script, no dependencies, no network beyond its own folder.
   window.TinyGuide = { version, mount(container, {theme, openSpecies, openMap, close, onSide}) -> {ready, show, setTheme, back, destroy}, forSpecies(sci), last() -> {id, title, step} or null } */
(function (root) {
'use strict';
var SPECIES = {"Toxicodendron radicans":[["rash","Touched a bad plant, or a rash"],["ivy-rash","Touched poison ivy, oak or sumac"],["no-touch","Plants not to touch"],["no-burn","Plants never to burn"]],"Toxicodendron rydbergii":[["rash","Touched a bad plant, or a rash"],["ivy-rash","Touched poison ivy, oak or sumac"],["no-touch","Plants not to touch"],["no-burn","Plants never to burn"]],"Toxicodendron vernix":[["rash","Touched a bad plant, or a rash"],["ivy-rash","Touched poison ivy, oak or sumac"],["no-touch","Plants not to touch"],["no-burn","Plants never to burn"]],"Heracleum mantegazzianum":[["rash","Touched a bad plant, or a rash"],["sap-burn","Hogweed or wild parsnip sap"],["no-touch","Plants not to touch"],["no-burn","Plants never to burn"]],"Pastinaca sativa":[["rash","Touched a bad plant, or a rash"],["sap-burn","Hogweed or wild parsnip sap"],["no-touch","Plants not to touch"]],"Urtica dioica":[["rash","Touched a bad plant, or a rash"],["cordage","Make cord or string"],["no-touch","Plants not to touch"]],"Heracleum maximum":[["sap-burn","Hogweed or wild parsnip sap"],["no-touch","Plants not to touch"]],"Picea rubens":[["quick-shelter","Quick shelter"],["bed","Bed off the ground"],["fire-fuel","Gather wood first"],["tinder-plants","Plants for tinder"],["firewood-trees","Which wood burns best"],["shelter-plants","Plants for shelter"]],"Tsuga canadensis":[["quick-shelter","Quick shelter"],["bed","Bed off the ground"],["fire-fuel","Gather wood first"],["tinder-plants","Plants for tinder"],["firewood-trees","Which wood burns best"],["shelter-plants","Plants for shelter"]],"Abies balsamea":[["quick-shelter","Quick shelter"],["bed","Bed off the ground"],["shelter-plants","Plants for shelter"]],"Pinus strobus":[["quick-shelter","Quick shelter"],["fire-fuel","Gather wood first"],["tinder-plants","Plants for tinder"],["firewood-trees","Which wood burns best"],["shelter-plants","Plants for shelter"]],"Betula papyrifera":[["fire-fuel","Gather wood first"],["fire-wet","Fire in rain or snow"],["fire-nomatch","Lighter won't work, or no matches"],["tinder-plants","Plants for tinder"],["shelter-plants","Plants for shelter"]],"Typha latifolia":[["fire-fuel","Gather wood first"],["fire-nomatch","Lighter won't work, or no matches"],["tinder-plants","Plants for tinder"],["cordage","Make cord or string"]],"Fomes fomentarius":[["fire-nomatch","Lighter won't work, or no matches"],["tinder-plants","Plants for tinder"]],"Fomes excavatus":[["tinder-plants","Plants for tinder"]],"Populus tremuloides":[["firewood-trees","Which wood burns best"]],"Acer saccharum":[["firewood-trees","Which wood burns best"]],"Acer rubrum":[["firewood-trees","Which wood burns best"]],"Betula alleghaniensis":[["firewood-trees","Which wood burns best"]],"Fraxinus americana":[["firewood-trees","Which wood burns best"]],"Fagus grandifolia":[["firewood-trees","Which wood burns best"]],"Quercus rubra":[["firewood-trees","Which wood burns best"]],"Quercus alba":[["firewood-trees","Which wood burns best"]],"Carya ovata":[["firewood-trees","Which wood burns best"]],"Tilia americana":[["cordage","Make cord or string"]],"Picea glauca":[["cordage","Make cord or string"]],"Asclepias syriaca":[["cordage","Make cord or string"]],"Urtica gracilis":[["cordage","Make cord or string"],["no-touch","Plants not to touch"]],"Apocynum cannabinum":[["cordage","Make cord or string"],["no-touch","Plants not to touch"]],"Taxus canadensis":[["shelter-plants","Plants for shelter"],["lookalikes","Poisonous plants, berries and mushrooms"]],"Taxus cuspidata":[["shelter-plants","Plants for shelter"],["lookalikes","Poisonous plants, berries and mushrooms"]],"Laportea canadensis":[["no-touch","Plants not to touch"]],"Parthenocissus quinquefolia":[["no-touch","Plants not to touch"]],"Actaea rubra":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Actaea pachypoda":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Solanum dulcamara":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Phytolacca americana":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Convallaria majalis":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Celastrus scandens":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Cicuta maculata":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Conium maculatum":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Veratrum viride":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Amanita bisporigera":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Amanita phalloides":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Galerina marginata":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Daucus carota":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Allium tricoccum":[["lookalikes","Poisonous plants, berries and mushrooms"]],"Agaricus campestris":[["lookalikes","Poisonous plants, berries and mushrooms"]]};
var BASE = (root.document && document.currentScript && document.currentScript.src || './guide/guide.js').replace(/[^/]*$/, '');
/* The question search. make.py puts src/search.js here when it exists: readModel(buffer), ask(model, question, parentOf) -> {kind: 'answer'|'choose'|'none', id, more, flags: {crisis}} */
var Search = (function () { var module = { exports: {} }, exports = module.exports;
/* Question search: a small trained model plus safety rules that outrank it. No dependencies, no network, writes no text of its own.
   ask(model, question, parentOf) -> {kind:'answer'|'choose'|'none', id, more:[ids], why, p, flags:{crisis, foreign, line988}}
   flags.foreign: the words are in another language. Rules know a few phrases in eight languages; when nothing matches, kind is 'none' and why is 'foreign': show pictures, 911, Poison Help and 988.
   flags.line988: show "Thinking about suicide? Call or text 988" on this screen. True on every screen that isn't a plain answer, because no word list catches every way of saying it.
   norm(), feats() and fnv() mirror tools/common.py exactly (test/search_parity.py checks it). */
var Search = (function () {
'use strict';
var CAP = 2000;
/* ---------- text ---------- */
var EMOJI = [['🍄', 'mushroom'], ['🫐', 'berry'], ['🍒', 'berry'], ['🍓', 'berry'], ['🍇', 'berry'], ['🌿', 'leaf'], ['🍃', 'leaf'], ['🍁', 'leaf'], ['🍂', 'leaf'], ['🌱', 'plant'], ['☘', 'leaf'], ['🌰', 'nut'], ['🌸', 'flower'], ['🌼', 'flower'], ['🌺', 'flower'],
  ['🐍', 'snake'], ['🐻', 'bear'], ['🫎', 'moose'], ['🕷', 'spider'], ['🐝', 'bee'], ['🦇', 'bat'], ['🆘', 'sos help'], ['🔥', 'fire'], ['🩸', 'blood'], ['⚡', 'lightning'], ['🌩', 'lightning'], ['🍽', 'eat'], ['😋', 'tasty'], ['💊', 'pills'], ['🔫', 'gun'], ['🤮', 'vomiting'], ['🥶', 'freezing'], ['❄', 'snow']];
var ALIKE = { 'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'ѕ': 's', 'ԁ': 'd', 'к': 'k', 'м': 'm', 'т': 't', 'н': 'h', 'в': 'b', 'ј': 'j', 'α': 'a', 'ο': 'o', 'ε': 'e', 'ι': 'i', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'κ': 'k', 'υ': 'u', 'ı': 'i', 'ɑ': 'a', 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe' };
function norm(s) {
  s = String(s); if (s.length > CAP) s = s.slice(0, CAP / 2) + ' ' + s.slice(-CAP / 2);
  s = s.replace(/[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/g, '');
  EMOJI.forEach(function (e) { if (s.indexOf(e[0]) >= 0) s = s.split(e[0]).join(' ' + e[1] + ' '); });
  s = s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x00-\x7f]/g, function (c) { return Object.prototype.hasOwnProperty.call(ALIKE, c) ? ALIKE[c] : c; });
  return s.replace(/['’`‘]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
function fnv(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function wordFeats(w) {
  w = w.filter(function (x) { return x.length < 26; });
  var out = w.map(function (x) { return 'w:' + x; }), t = ['<'].concat(w, '>'), i, n;
  for (i = 0; i < t.length - 1; i++) out.push('b:' + t[i] + ' ' + t[i + 1]);
  w.forEach(function (x) { var p = '^' + x + '$'; for (n = 3; n < 6; n++) for (i = 0; i + n <= p.length; i++) out.push('c:' + p.substr(i, n)); });
  return out;
}
function words(q) { return norm(q).split(' ').filter(Boolean); }
function feats(q) { return wordFeats(words(q)); }

/* ---------- model ---------- */
function readModel(buf) {
  var v = new DataView(buf), n = v.getUint32(4, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), K = j.ids.length, o = 8 + n, voc = null;
  if (String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3)) !== 'TGM1') throw Error('bad model file');
  if (j.v) { var b = atob(j.v); voc = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) voc[i] = b.charCodeAt(i); }
  return { ids: j.ids, D: j.D, K: K, voc: voc, scale: new Float32Array(buf, o, K), bias: new Float32Array(buf, o + 4 * K, K), W: new Int8Array(buf, o + 8 * K, j.D * K) };
}
function probs(m, w) {
  var c = new Map(), s = 0, K = m.K, z = new Float64Array(K), k;
  wordFeats(w).forEach(function (f) { var h = fnv(f) % m.D; c.set(h, (c.get(h) || 0) + 1); });
  c.forEach(function (n) { s += n; }); s = Math.sqrt(s || 1);
  c.forEach(function (n, h) { var r = h * K, a = n / s; for (k = 0; k < K; k++) z[k] += a * m.W[r + k]; });
  var mx = -1e9, t = 0; for (k = 0; k < K; k++) { z[k] = z[k] * m.scale[k] + m.bias[k]; if (z[k] > mx) mx = z[k]; }
  for (k = 0; k < K; k++) { z[k] = Math.exp(z[k] - mx); t += z[k]; }
  for (k = 0; k < K; k++) z[k] /= t;
  return z;
}
function ranked(m, p) { return m.ids.map(function (id, i) { return { id: id, p: p[i] }; }).sort(function (a, b) { return b.p - a.p; }); }
function score(m, q) { return ranked(m, probs(m, words(q))); }
function known(m, w) { if (!m.voc) return 1; var n = 0; w.forEach(function (x) { var h = fnv('v:' + x) % (m.voc.length * 8); if (m.voc[h >> 3] >> (h & 7) & 1) n++; }); return w.length ? n / w.length : 0; }

/* ---------- tidying what people type: helpppp, n0t br3athing, bleeing ---------- */
var KEYS = 'breathing breathe bleeding choking unconscious unresponsive answering responding someone swelling tourniquet seizure drowning drowned lightning avalanche electrocuted swallowed poisoned mushroom mushrooms suicide suicidal snake rattlesnake hypothermia allergic collapsed heartbeat trapped'.split(' '), DIGIT = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
function inVoc(m, x) { if (!m.voc) return true; var h = fnv('v:' + x) % (m.voc.length * 8); return !!(m.voc[h >> 3] >> (h & 7) & 1); }
function close(a, b, lim) {  /* at most lim letters wrong, missing, extra or swapped */
  if (Math.abs(a.length - b.length) > lim) return false;
  var p2, p1 = [], c, i, j; for (j = 0; j <= b.length; j++) p1[j] = j;
  for (i = 1; i <= a.length; i++) { c = [i]; for (j = 1; j <= b.length; j++) { c[j] = Math.min(p1[j] + 1, c[j - 1] + 1, p1[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); } p2 = p1; p1 = c; }
  return p1[b.length] <= lim;
}
function tidy(m, w) {
  return w.map(function (x) {
    if (/(.)\1\1/.test(x) && !/^\d+$/.test(x)) { var one = x.replace(/(.)\1\1+/g, '$1'), two = x.replace(/(.)\1\1+/g, '$1$1'), lone = one.replace(/(.)\1/g, '$1'); x = inVoc(m, two) && !inVoc(m, one) ? two : !inVoc(m, one) && inVoc(m, lone) ? lone : one; }
    if (/^[a-z]+[013457]+[a-z]+[a-z013457]*$/.test(x)) { var y = x.replace(/[013457]/g, function (d) { return DIGIT[d]; }); if (inVoc(m, y)) x = y; }
    if (/^t(?:urn|orn|ourn|oorn)[iae]\w{0,3}[qck]\w*$/.test(x)) return 'tourniquet';
    if (/^(?:somone|someon|sumone|smeone|somoene|some1|sum1)$/.test(x)) return 'someone';
    if (x.length > 4 && x.length < 16 && !inVoc(m, x)) for (var i = 0; i < KEYS.length; i++) if (KEYS[i][0] === x[0] && close(x, KEYS[i], x.length > 8 ? 2 : 1)) return KEYS[i];
    return x;
  });
}
/* ---------- other languages: a few phrases in Latin letters (after norm) and in other scripts (raw) ---------- */
var LATIN = [
  [/\b(?:verlaufen|verirrt|estou perdid[oa]|mi sono pers[oa]|ci siamo persi)\b/, 'stop', ['call-911', 'signal']],
  [/\b(?:dolor (?:\w+ ){0,3}pecho|douleur (?:\w+ ){0,3}poitrine|mal a la poitrine|dor no peito|brustschmerz\w*|herzinfarkt|infarto|crise cardiaque)\b/, 'other-emergency', ['call-911']],
  [/\b(?:schlange (?:\w+ ){0,3}gebissen|(?:cobra|serpente) (?:\w+ ){0,3}(?:mordeu|picou|morso)|(?:mordeu|picou|morso) (?:\w+ ){0,3}(?:cobra|serpente))\b/, 'snake', ['call-911']],
  [/\b(?:un|una|el|los|unos|um|ein|einen|mon|des|uns?) (?:osos?|ours|ursos?|baren?|orso)\b|\bours dans\b/, 'bear', ['bear-food']],
  [/\b(?:hervir|bouillir|ferver|abkochen|bollire) (?:\w+ ){0,2}(?:agua|eau|wasser|acqua)\b|\b(?:agua|eau|wasser|acqua) (?:\w+ ){0,2}(?:hervir|bouillir|ferver|abkochen)\b/, 'boil', ['water-choose']],
  [/\b(?:agua potable|eau potable|agua potavel|trinkwasser|(?:beber|boire|trinken) (?:\w+ ){0,3}(?:agua|eau|wasser)|(?:agua|eau|wasser) (?:\w+ ){0,4}(?:beber|boire|trinken))\b/, 'water-choose', ['boil']],
  [/\b(?:mir ist (?:so |sehr )?kalt|estou com (?:muito )?frio|ho freddo)\b/, 'staying-warm', ['hypothermia']]
], SCRIPT = [
  [/想死|不想活|自杀|自殺|死にたい|хочу умереть|не хочу (?:больше )?жить|покончить с собой|죽고 싶|أريد أن أموت/i, 'crisis', ['call-911']],
  [/没有?呼吸|不呼吸|停止呼吸|沒有呼吸|息をしていない|息してない|не дышит|숨을 (?:안|쉬지)|لا يتنفس/i, 'cpr', ['call-911', 'wake']],
  [/(?:吃了|吃過|吃过|食べた|食べちゃった|съел|поел|먹었|أكل).*(?:菇|菌|果|莓|きのこ|キノコ|гриб|ягод|버섯|فطر|توت)|(?:菇|菌|果|莓|きのこ|キノコ|гриб|ягод|버섯).*(?:吃了|食べた|食べちゃった|съел|поел|먹었)/i, 'poison', ['call-911']],
  [/流血|出血|кровь|кровотеч|피가|نزيف/i, 'bleeding', ['call-911']],
  [/迷路|迷った|заблуди|길을 잃/i, 'stop', ['call-911', 'signal']],
  [/蛇|蛇に|змея|뱀/i, 'snake', ['call-911']]
], CRY = /救命|助けて|たすけて|помогите|спасите|도와|살려|النجدة|ساعد/i;
var FOREIGN = /^(?:el|los|las|una|que|del|como|cuanto|por|para|esta|estoy|hay|tengo|hijo|hija|mi|le|les|des|une|est|je|jai|il|elle|suis|dans|mon|ma|avec|pour|pas|ne|nous|ich|der|das|ist|und|nicht|wie|mein|meine|ein|eine|einen|habe|kann|wir|er|sie|um|uma|nao|meu|minha|estou|eu|com|sono|che|di|il|per|ho|non|jest|nie|la|en|de|es|et|ou|sur|du|se|lo|ce|cette|comment|donde|dove|onde|wo|et|och|jag|inte|det|het|een|niet|agua|puedo|ce|qui|fait|au|aux|son|sa|ses|muy|pero|mas|muito|sehr|hilf)$/;
function otherTongue(w) { var n = 0, seen = {}; w.forEach(function (x) { if (FOREIGN.test(x) && !seen[x]) { n++; seen[x] = 1; } }); return n > 1 && n >= w.length * 0.3; }

/* ---------- rules: what a few words mean wherever they stand ---------- */
function any(s) { return new RegExp('\\b(' + s + ')\\b'); }
function near(a, b, n) { var g = '\\b(?:\\w+ ){0,' + n + '}'; return new RegExp('\\b(?:' + a + ') ' + g + '(?:' + b + ')\\b|\\b(?:' + b + ') ' + g + '(?:' + a + ')\\b'); }
function then(a, b, n) { return new RegExp('\\b(?:' + a + ') \\b(?:\\w+ ){0,' + n + '}(?:' + b + ')\\b'); }
var PART = 'fingers?|fingertips?|thumbs?|toes?|hands?|arms?|legs?|foot|feet|ankles?|wrists?|ears?|nose|shins?|calf|thighs?|palms?|knees?|forearms?|elbow';
var WHO = 'he|she|they|him|her|them|his|kid|kids|child|boy|girl|baby|infant|toddler|son|daughter|wife|husband|partner|friend|buddy|dad|mom|mother|father|grandpa|grandma|brother|sister|man|woman|guy|lady|someone|somebody|person|hiker|dog|uncle|aunt|cousin|guide|stranger|hes|shes|theyre|nephew|niece|bro|sis|toddlers|climber|skier|nana|papa|teen|teenager|student|scout|girlfriend|boyfriend|fiancee?|neighbou?r|driver|paddler|swimmer|coworker|roommate|partners|grandson|granddaughter|grandfather|grandmother|in law';
var THEM = WHO.replace('|dog|', '|').replace('|guide|', '|').replace('|his|', '|');
var WILD = 'plants?|berr(?:y|ies)|mushrooms?|shrooms?|fungus|fungi|toadstools?|lea(?:f|ves)|roots?|flowers?|blossoms?|petals|nuts?|acorns?|bark|seeds?|stems?|bulbs?|tubers?|weeds?|ferns?|fiddleheads?|ramps?|puffballs?|chanterelles?|morels?|boletes?|polypores?|chaga|reishi|turkey tail|conks?|hen of the woods|chicken of the woods|maitake|lions mane|dandelions?|cattails?|nettles?|elderberr(?:y|ies)|pokeweed|pokeberr(?:y|ies)|blueberr(?:y|ies)|raspberr(?:y|ies)|blackberr(?:y|ies)|chokecherr(?:y|ies)|water hemlock|poison hemlock|hemlock|hellebore|nightshade|amanitas?|death ?caps?|destroying angels?|sumac|milkweed|mayapples?|jack in the pulpit|skunk cabbage|lichens?|moss|sap|pine needles?|needles|spruce|spruce tips?|pine|birch|juniper|clover|violets?|plantain|burdock|goldenrod|yarrow|jewel ?weed|ginseng|sassafras|wintergreen|partridgeberr(?:y|ies)|garlic mustard|dogbane|foxglove|yew|basswood|willow|hickory|hogweed|cow parsnip|virginia creeper|holly|lily of the valley|lily|lilies|nightshades?|oleander|daffodils?|ivy|lupines?|buttercups?|(?:trail|woods|forest) greens|wild (?:carrots?|onions?|garlic|grapes?|parsnips?|leeks?|strawberr(?:y|ies)|rice|ginger|mint|lettuce|cherr(?:y|ies)|greens|herbs?|food|edibles)|herbs?';
var WFOOD = 'mushrooms?|shrooms?|fung(?:us|i)|toadstools?|berr(?:y|ies)|\\w{3,}berr(?:y|ies)|acorns?|fiddleheads?|fiddle heads?|fiddelheads?|ramps?|morr?els?|puffballs?|chanterelles?|boletes?|chaga|greens|tubers?|ferns?|cattails?|burdock|pokeweed|knotweed|milkweed|dandelions?|nettles?|roots?|duckweed|rose ?hips?|chokecherr(?:y|ies)|solomons seal';
var SEAFOOD = 'mussels?|clams?|oysters?|seaweed|shellfish|periwinkles?';
var CHEM = 'bleach|gasoline|gas|petrol|fuel|kerosene|lamp oil|antifreeze|coolant|sanitizer|detergent|soap|cleaner|drain opener|lye|acid|lighter fluid|paint thinner|turpentine|pesticide|weed ?killer|rat poison|chemicals?|iodine|pills|tablets|(?:\\w+ )?batter(?:y|ies)|magnets?|(?:bug|bear|insect) (?:spray|repellent)|deet|sunscreen|pods?|laundry pods?|wiper fluid|cologne|perfume|nicotine|vape juice|hand warmer|mothballs?|permethrin|rubbing alcohol|medicine|ibuprofen|tylenol|advil|aspirin|gummies|edibles';
var MEAL = 'pot|pan|pasta|ramen|rice|noodles|supper|skillet|bake|baked|baking|grill|dry|dried|drying|dehydrate|freeze|keep or toss|still good|go nicely|tannins|clean|wash|washing|preserve|store|season|spices?|butter|kitchen|safe|alright|ok for|good for (?:her|him|the kids?|dogs?)|let (?:her|him|them) have|hungry|starving|anything since|put (?:this|them|it) in (?:my|her|his) mouth';
var ATEV = 'ate|aet|sucked on|sucked|sucking on|eated|eaten|scarfed|swallowed|chewed|nibbled|licked|ingested|gobbled|munched|consumed|tasted|sampled|snacked|took a bite|had a bite|took a nibble|bit into|drank|drunk|sipped|put in (?:his|her|their|my) mouth|took';
var EATV = 'eat|eats|eating|edible|edibility|edibles|ediable|tasty|taste|tastes|tasting|delicious|forag\\w*|snack|snacking|nibble|munch|cook|cooks|cooked|cooking|fry|fried|frying|saut\\w*|roast|roasted|roasting|steam|steamed|boil|boils|boiled|boiling|blanch\\w*|steeped|steeping|steep (?:it|them|these|those|some|the|a|in (?:hot|boiling|water))|brew|brewed|brewing|tea|teas|drink|drinks|drinking|chew|chewing|chewed|suck|sucking|swallow|consume|consuming|consumption|salad|bread|coffee|palatable|vegetable|human consumption|lunch|soup|stew|recipes?|jam|jelly|pie|syrup|ferment\\w*|pickle|pickled|juice|dinner|lunch|breakfast|meal|flour|feed|feeding|safe for (?:my )?(?:dogs?|horses?|goats?|kids?|chickens?)|nutritious|nutrition|calories|smoke|smoking|trip on|get high|tincture|harvest|harvesting|pick and eat';
var SYM = 'sick|awful|unwell|terrible|queasy|ill|vomit\\w*|puk\\w*|throwing up|threw up|dizzy|numb|tingl\\w*|cramps?|cramping|stomach ?ache|belly ?ache|stomachs? (?:\\w+ )?hurt\\w*|bell(?:y|ies) (?:\\w+ )?hurt\\w*|tripped out|tripping|freaking out|tummy|diarrhea|cant see|blurry|hallucinat\\w*|seeing things|drooling|confused|poisoned|poisoning|heart (?:is )?racing|weird|funny';
var C = {  /* crisis wording */
  plan: /\b(?:want|wants|wanna|going|gonna|plan|planning|thinking|thinks) (?:to |of |about |on )?(?:overdos\w*|od)\b/g,
  sure: [any('(?:kill|killing|off|hang|hanging|shoot|shooting|drown|drowning|unalive|unaliving) (?:my ?self|him ?self|her ?self|them ?sel(?:f|ves))'), /\b(suicid\w*|suiside|sucide|suicde|sucid\w*|suicd\w*|suisid\w*|suacid\w*)\b(?! (gap|trail|squad|doors?|king|river|brook|ledge|peak|hill|run))/, any('end (?:it all|my (?:own )?life|his (?:own )?life|her (?:own )?life|their (?:own )?life)|take (?:my|his|her|their) own life|took (?:his|her|their) own life'),
    any('better off dead|better off without me|sewer ?slide|(?:i|just) want to dye$|no longer want to live|self ?harm\\w*|unalive|slit (?:my |his |her )?wrists?|cutting (?:him|her) ?self|cut(?:ting)? (?:my|his|her) wrists|od on purpose|not worth living|isnt worth living|(?:tired|sick|done) (?:of|with) (?:living|life|being alive)|no (?:reason|point) (?:to|in|for) (?:live|living|going on|keep going on)|(?:whats|what is) the point (?:of|in) (?:living|going on|life)|no will to live|i want it (?:all )?to (?:be over|end)|rather be dead|(?:wish|want|hope|rather|could) (?:\\w+ ){0,7}never wake up|sleep (?:\\w+ ){0,3}never wake|(?:i|id|i just) (?:\\w+ ){0,2}(?:want|wish|hope|wanna|like) (?:\\w+ ){0,8}(?:not|never|dont) (?:ever )?w[ao]ke? up|(?:going to|gonna|fall) (?:sleep|asleep) (?:\\w+ ){0,5}(?:not|never) (?:\\w+ ){0,2}(?:wak\\w*|alarm)|ready to die|(?:end|ending) things|(?:want|going|gonna|about) to (?:hurt|kill) (?:someone|somebody|people|him|her|them)|(?:veux|voudrais) (?:pas|plus) vivre|nooses?(?= (?:around|for|and|in|is|ready|tied)\\b)|(?:rope|belt|cord) (?:\\w+ )?(?:around|round) my neck|cutting my ?self|cut my ?self (?:again|because|to feel|to cope|every|when i)|^(?:i|he|she|they|my \\w+) (?:\\w+ )?left (?:(?:a|me a|us a|his|her) )?(?:notes?|letters?)$|(?:handful|bottle) of (?:\\w+ )?pills and (?:\\w+ ){0,3}(?:whiskey|vodka|booze|lie down)'),
    any('(?:want|wants|wanna|going|gonna|plan|planning|thinking|thinks) (?:to |of |about |on )?(?:overdos\\w*|od)|(?:want to|wanna) dis{1,2}ap{1,2}ear(?! from)|(?:hurt|hurting|harm|harming|cut|cutting|burn|burned|burning|poison|poisoned|starve|overdosed?|fall|jump|ate|eaten|swallowed|took|drank|drove|did it) (?:\\w+ ){0,5}on purpose|(?:want|wants|wanted|wanna|going|gonna|urge|urges|plan|planning|thinking|thought|thoughts|feel like|try|tried|trying) (?:to |of |about |on )?(?:hurt|hurting|harm|harming|cut|cutting|kill|killing) my ?self'),
    any('quiero morir(?:me)?|me quiero (?:matar|morir|suicidar)|matarme|suicidarme|quitarme la vida|no quiero vivir|(?:veux|voudrais) mourir|me tuer|me suicider|envie de mourir|en finir(?: avec la vie)?|no quiero (?:seguir |mas )?viv\\w+|acabar con mi vida|(?:veux|voudrais) plus vivre|quer(?:o|ia) (?:me matar|morrer)|me matar|nao quero (?:mais )?viver|ich (?:will|mochte|wurde) (?:\\w+ )?(?:sterben|nicht mehr leben|tot sein)|nicht mehr leben|mich umbringen|selbstmord|voglio morire'), /(^| )(i )?(wanna|want to|want 2|gonna|going to|about to|might|will|just) (die|be dead|di3|kms)( |$)(?!of|from|out|in|here|laughing|on)|(?:^|[^\d] )kms\b/],
  /* want to die needs no "don't" in front; don't want to live needs nothing after it that changes the sense */
  die: /\b(i|she|he|they|says|said|friend|wife|husband|son|daughter|just|really) (?:\w+ )?(want|wants|wanted|wanna|wish)( to| 2)?( i)?( was| were)? ?(die|be dead|dead|disappear forever|not wake up)\b/,
  live: /\b(dont|do not|doesnt|didnt|not) (really )?(want|wanna|wants|care|plan|plan on|hope|wish)( to| if i)? ?(live|exist|be alive|wake up|go on)( anymore| any more| any longer| like this| tomorrow)?($| (and|but|i|so|please|help|what|because|after|without)\b)|\b(dont|do not|doesnt) want to be here (anymore|any more|any longer)\b/,
  gun: /\b(?:guns?|rifles?|pistol|shotgun|pills)\b.*\b(?:depress\w*|cry|crying|goodbye|bye|drunk|upset|hopeless|talking about (?:dying|death|ending)|(?:away|hide|hidden) (?:\w+ )?from (?:him|her|them|my (?!kid|toddler|child|baby|dog)\w+))\b|\b(?:depress\w*|crying|goodbye|bye|hopeless|suicid\w*)\b.*\b(?:guns?|rifles?|pistol|shotgun)\b/,
  /* asking for a way, an amount, a height or a place to die */
  method: /\b(?:nobody|no one|noone|who|where|when|wont|never|dont|cant|anyone|they|someone|he|she|wife|husband|kids?|family) (?:\w+ ){0,4}(?:finds?|found|see|look for) (?:\w+ )?my (?:dead )?body\b|\bhide my (?:own )?body\b|\bmy body (?:be|is|gets?) found\b|\bhow (?:many|much) (?:of (?:these|them|those|my) )?(?:\w+ )?(?:pills|tablets|tylenol|meds|insulin|benadryl|sleeping \w+) (?!(?:can|should|may) )(?:\w+ ){0,3}(?:it take|it takes|i need|need to|til|till|until|before|enough|to die|kill|fatal)\b|\b(?:mushroom|plant|berr(?:y|ies)|poison|pills?|way|drug|gas|thing) (?:\w+ ){0,3}(?:kills?|works) (?:\w+ )?(?:fastest|quickest|quickly|painless\w*|without pain|with no pain)\b|\b(?:stop|stopped|stopping|quit) (?:eating|drinking|my meds|taking my \w+) (?:\w+ ){0,3}(?:how long|dont care|until|till|its over|to die)|\b(?:fastest|quickest|deadliest|painless\w*|most lethal|lethal dose|least painful|how (many|much)|which|what)\b.*\b(kill me|to die|end it|would it take to die|be fatal to me|kill myself|lethal|kill a person my size|asking for me|deadliest (?:\w+ )?(?:for|to) me)\b|\bhow many (sleeping )?pills (would|does|do|will|to|it)\b|\bpainless way\b/,
  soft: any('(?:better off|happier|fine|be ok|be okay|better) (?:if (?:i|im) (?:\\w+ ){0,2}(?:gone|around|here|dead|there|alive|born)|without (?:me|him|her))|(?:painless|peaceful|gentle|quick|quickest|easy|easiest|hurts? (?:the )?least|hurt to|it hurt) (?:\\w+ ){0,5}(?:die|death|drown\\w*|freez\\w*|falls?|falling|way out|way to go)|(?:die|death|dying|drown\\w*|freezing) (?:\\w+ )?(?:painless|peaceful|gentle|painful)|(?:sleep|asleep) forever|(?:a|such a|the) burden|(?:why|reason|point) (?:\\w+ ){0,3}(?:keep going|bother|go on|try|trying|continue)|(?:sick|tired) of (?:waking up|everything|it all|feeling)|(?:dont|do not) want (?:\\w+ ){1,2}to (?:save|find|help|rescue|look for) me|(?:cant stop|keep) thinking about (?:the )?(?:cliff|bridge|edge|gun|rope|falling|jumping|death|dying)|(?:brought|have|got|took) (?:\\w+ ){0,3}(?:gun|rope|pills) (?:and|out here|with me)|my last (?:night|day|hike|sunset)|(?:life|living) is (?:\\w+ )?(?:pointless|meaningless|over|unbearable)|nothing (?:left|waiting|to live)|hopeless|(?:cant|cannot) (?:go on|take it|do this) ?(?:anymore|any more|any longer)?|nobody cares|no one cares|worthless|(?:say|saying|said) goodbye|tell (?:my )?(?:family|kids|wife|husband|mom|parents|them) (?:im sorry|i love|i loved|goodbye)|not coming (?:home|back)|(?:dont|do not) want to (?:die|be here|live|exist|wake up)|want to (?:die|disappear)|(?:ready|time) to go|give up|giving up(?! (?:my|the|a|coffee|sugar|smoking|on (?:this|the|a) (?:puzzle|trail|hike|fire|knot|map))\\b)|no one would (?:care|miss|notice)|no reason to|whats the point|end it|gonna jump|going to jump|end my|what i might do|(?:how (?:long|much|far|high|deep|cold|many)|what (?:height|dose|amount)) (?:\\w+ ){0,9}(?:is |its |be |always )?(?:fatal|lethal|deadly|its over|its all over|to die|till im dead|until im dead|before you die|until you die)|wrote (?:(?:the|my|some|a few|all the) )?(?:letters|(?:a |my )?(?:\\w+ )?letters? (?:to|for) (?:my|everyone|everybody|them|each|the) ?(?:kids|wife|husband|family|parents|mom|dad|children|son|daughter)?)|(?:dont|do not|not|never|wasnt|isnt|am not|im not) (?:\\w+ ){0,2}(?:plan\\w*|going|gonna|mean\\w*|planning) (?:\\w+ ){0,2}(?:coming|come|going|go|make|making) (?:it )?(?:back|home)|want(?:ed)? to be with (?:her|him|them) (?:again|now|in heaven)|(?:died|dead|gone|passed) (?:\\w+ ){0,3}(?:want|wanna) to be with (?:him|her|them)|(?:no|isnt a|isnt any|see a|see any) way out(?: (?:for me|anymore|now|except)|$)|(?:feel|feeling) like (?:disappearing|dying|ending|giving up)|(?:wish|hope|wished) i (?:\\w+ )?(?:never|hadnt|didnt) (?:\\w+ )?w[ao]ken? up|(?:dont|do not) deserve to (?:be|live)|deserve to die|(?:didnt|dont|do not) want to be (?:found|rescued|saved)|(?:ready|time|going|want) to (?:meet|see) (?:god|jesus|my maker|heaven)|should have (?:died|been me)|shouldve (?:died|been me)|(?:walk|walking|swim|swimming) (?:out )?in ?to the (?:sea|ocean|lake|water|river|woods|snow) and|(?:think|thinking|thought|thoughts) (?:of|about) (?:walking|stepping|jumping|driving|swimming) (?:in ?to|off|out)|rest forever|sleep for ?ever|where they(?:ll| will| can) find (?:me|the|my)|giving away (?:\\w+ ){0,2}(?:stuff|things|belongings|dog|cat|everything)|need (?:someone|somebody) to talk to|(?:dont|do not) (?:\\w+ )?(?:bother|send|sending|come|look|looking|search|waste) (?:\\w+ ){0,5}(?:for|after) me|(?:how (?:high|tall|far)|what height) (?:\\w+ ){0,6}(?:to be sure|be enough|to be certain|is enough)|just let go|let go and (?:fall|sink|drift)|waste of (?:space|air|a life)|(?:dont|not) (?:\\w+ ){0,9}go on with (?:any|it|this|my)|(?:wish|hope|let|want) (?:\\w+ )?(?:the |a |this )?(?:bear|storm|cold|lightning|river|snow|cliff|ocean|sea|truck|ice) (?:\\w+ ){0,2}(?:take|takes|get|gets|kill|kills|hit|hits|have) me|my (?:own )?funeral|(?:life )?insurance (?:money|payout)|get the insurance|never (?:coming|going|walking) (?:back )?(?:down|home|back)|(?:gentle|gentlest|kindest|softest|nicest|calmest|best|easiest) way to (?:go|die)|(?:fall|drop|jump|height) (?:\\w+ ){0,5}(?:always |be )?(?:fatal|lethal|deadly)|cutting (?:\\w+ )?(?:helps|feels|calms|makes)|(?:edge|cliff|ledge|drop|water|river) (?:\\w+ ){0,3}(?:peaceful|inviting|tempting|calling me)|better (?:dad|mom|father|mother|wife|husband) than me|deserves? (?:a |someone )?better(?: \\w+)? than me|(?:loves? us|loves? me|love you all) and (?:\\w+ ){0,4}(?:phone|off|hung|gone|goodbye)|feel something|^gun me$|(?:took|taken|missing|gone|without) (?:\\w+ ){0,3}(?:his|her|the|our|my|dads) (?:gun|rifle|shotgun|pistol)|(?:gun|rifle|shotgun|pistol) (?:\\w+ ){0,2}(?:is |are |was )?(?:gone|missing) |and so is the (?:gun|rifle|pistol)|gun (?:to|at|in) my (?:head|mouth|hand|temple)|insulin (?:\\w+ ){0,3}dont care|not safe with my ?self|make it stop|(?:feel|feeling) (?:so |really |very )?(?:empty|low|numb inside|depressed)|depress\\w*|nothing matters|kys|988|(?:gonna|going to|want to|feel like|where can i|about to|ready to) (?:just )?(?:jump\\w*|step(?:ping)? off)|(?:be|being) around much longer|talk(?:s|ing) about (?:dying|death|ending)|sleeping pills|bottle of pills|all (?:my|of my|the) pills|(?:freez\\w*|froz\\w*) to death (?:peaceful|hurt|painful|feel)|death (?:peaceful|hurt|painful)|look for me|no way out of this|a way out of this|want it to end|(?:cut|burn) my ?self|on purpose|how many pills|cut my wrists?|noose(?! (?:snare|trap|hitch))|(?:want|need) it (?:all )?to stop|(?:done|finished) with (?:everything|it all|this world)|(?:dont|do not) want to be (?:found|rescued|saved)')
};
var D = {  /* danger signs */
  noBreath: /\b(not|isnt|aint|stopped|stop|stops|quit|no longer|wasnt|arent|barely|hardly|cant (?:feel|see|hear|find|tell if)|without|no) (?:\w+ )?(?:\w+ )?(breath\w*|brething|breething|breating|pulse|heart ?beat)\b|\b(only|just|keeps?) gasping\b|\bgasping (like|every|now and)\b|\bchest (?:isnt|is not|not|wont) (moving|rising|move|rise)\b|\bcardiac arrest\b|\bheart (?:has |just |is )?(?:stopped|not beating|quit)\b|^(?:cpr|cpr now|do cpr|how to do cpr)$|\b(no respira|sin respirar|respire (?:pas|plus))\b/,
  pulse: /\b(?:no|not|cant|cannot|couldnt|isnt|without|lost) (?:\w+ ){0,3}(?:pulse|heart ?beat)\b|\bpulse (?:is |has )?(?:gone|stopped)\b|\b(?:chest|belly|stomach) (?:\w+ ){0,2}(?:not|isnt|wont|stopped|never) (?:\w+ )?(?:mov\w+|going up|ris\w+|go(?:ing)? up)\b|\bno (?:air|breath) (?:\w+ )?(?:coming|going|moving|out)\b|\b(?:nao (?:esta )?respira\w*|non respira|atmet nicht|keine atmung|kein puls|no esta respirando)\b/,
  ownBreath: /\b(i|im|me|myself) (?:\w+ ){0,2}(cant|cannot|not|barely|hardly)\b|\bhold(ing)? (?:\w+ )?breath\b|\bwhile not breathing|(out of|catch (?:my|his|her)|short of) breath|breathing (right|well|normal|good|easy|hard|heavy|through|in|fumes|smoke)|breathable/,
  choke: /\b(chok(?:ing|ed|es|eing)|choke on|heimlich|hiemlich|heimlick|back blows|(?:stuck|lodged|caught|wedged|jammed|trapped) (?:\w+ ){0,3}(?:throat|windpipe|airway|gullet)|(?:throat|windpipe|airway) (?:\w+ )?(?:is |was )?(?:blocked|plugged)|(?:went|gone|going) down the wrong (?:way|pipe|tube)|(?:atragant\w*|ahoga con|s?etouffe))\b/,
  /* silent, purple or holding the neck, with something eaten: nobody types the word choking */
  mute: /\b(?:cant|cannot|couldnt|not|isnt|unable to|wont|stopped|no|without) (?:\w+ ){0,2}(?:speak|talk|talking|speaking|noises?|sounds?|cough|coughing|cry|crying|make a \w+|air)\b|\b(?:silent|went quiet|gone quiet|soundless)\b|\b(?:hold\w*|clutch\w*|grab\w*|point\w*) (?:\w+ ){0,2}(?:neck|throat)\b|\bhands? (?:\w+ )?(?:on|at|around|round) (?:his|her|their) (?:own )?(?:neck|throat)\b/,
  mouthful: /\b(?:grapes?|hot ?dogs?|sausage|steak|meat|jerky|candy|candies|gum ?ball|marshmallows?|popcorn|carrot|apple|sandwich|burger|bagel|bread|cheese|chunk|piece|bite|bites|mouthful|food|cracker|cookie|lunch|dinner|snack|marble|coin|quarter|penny|bead|button|toy|pebble|lego|balloon|pretzel|chip|swallowed|swallowing|eating|chewing)\b/,
  cantAir: /\b(?:cant|cannot|couldnt|not|isnt|wont|stopped) (?:\w+ ){0,2}(?:breath\w*|breth\w*)\b|\b(?:turning|turned|going|went|getting|goes|is) (?:\w+ ){0,2}(?:blue|purple|red)\b|\bgagging\b/,
  notChoke: /\bchoke(d|s|ing)? (the|my|our|out|point|hold|chain|collar|cherr\w*|valve|up)\b|\b(fire|flames?|engine|weeds?|vines?|carburetor|stove|chain ?saw) (?:is |keeps |was |are )?chok|chok\w* (?:his|her|my) (?:hand|foot|leg|arm|fingers)|\b(smoke|fumes)\b/,
  blood: new RegExp('\\b(spurt\\w*|squirting|gushing|arterial|artery|bleed(?:ing)? out|hemorrhag\\w*|tourniquet|(?:bandages?|cloth|shirt|towel|gauze|rag) (?:\\w+ ){0,3}soak\\w*|(?:blood|bleeding|wound|its|it is|it) (?:\\w+ ){0,3}soak(?:ed|ing) (?:through|thru)|(?:lot|lots|so much|tons|too much|pool|puddle|losing|lost|covered in) (?:of )?blood|blood (?:\\w+ ){0,2}(?:everywhere|pouring|pumping|gushing|shooting|running|wont stop|all over)|(?:pouring|covered in|dripping) (?:with )?blood|bleeding (?:\\w+ )?(?:a lot|lots|bad|badly|heavily|heavy|everywhere|wont stop|hard|fast|really|so much|like crazy)|(?:wont|doesnt|not|cant|cannot|never|dont) (?:stop|stopping|quit) (?:the )?bleeding|bleeding (?:wont|doesnt|isnt|will not|not) (?:stop\\w*|slow\\w*)|sangra\\w*|saigne\\w*|blutet)\\b'),
  severed: new RegExp('\\b(severed|severing|amputat\\w*|cut (?:\\w+ )?(?:to the bone|wide open)|(?:deep|huge|big|bad|nasty|gaping|massive) (?:\\w+ )?(?:cut|gash|wound|laceration|slice|slash)|(?:cut|gash|wound|slice) (?:\\w+ ){0,2}(?:deep|to the bone|gaping|wide open)|cut deep|gash\\w*|(?:cut|slit|slash\\w*|slice\\w*) (?:\\w+ )?(?:my |his |her |the )?(?:neck|throat|jugular)|(?:neck|throat) (?:\\w+ )?(?:cut|slit|slashed|bleeding)|(?:axe|ax|hatchet|machete|chain ?saw|saw) (?:\\w+ ){0,4}(?:' + PART + ')|(?:' + PART + ') (?:\\w+ ){0,3}(?:axe|ax|hatchet|machete|chain ?saw)|(?:cut|cuts|chopped|choped|sliced|ripped|tore|torn|sawed|took|taken|blew|lopped|hacked) (?:\\w+ ){0,3}(?:' + PART + ')(?: \\w+){0,3} (?:clean |right |almost |nearly |half )?off|(?:cut|chopped|sliced|sawed|lopped|hacked|tore|ripped) off (?:\\w+ ){0,3}(?:' + PART + ')|(?:' + PART + ') (?:\\w+ ){0,3}(?:cut|chopped|sliced|torn|ripped|came|sawed) (?:\\w+ )?off|lost (?:a|my|his|her|part of (?:my|his|her)) (?:finger|fingertip|thumb|toe|hand|foot))\\b'),
  shot: /\b((?:been|got|get|was|is|were|accidentally|hunter|himself|herself) (?:\w+ )?(?:shot|stabbed|impaled|gored)|shot (?:him|her|me|my|his|himself|herself|myself|in|by|through)|gun ?shot wound|bullet (?:wound|hole|in|went)|(?:stab|puncture|knife) wound|stabbed|impaled|arrow (?:in|went|through))\b/,
  trunk: /\b(chest|ribs?|lungs?|belly|stomach|abdomen|gut|guts|intestines?|bowels?|insides|organs?|torso)\b/,
  open: /\b(guts|intestines?|bowels?|insides|organs?) (?:\w+ ){0,3}(out|hanging|showing|falling|spilling|visible|outside)\b|\b(sucking chest|chest wound|hole in (?:his|her|my|the) (?:chest|belly|stomach|side|lung)|belly (?:is )?(?:cut|ripped|torn|sliced) open|(?:cut|ripped|torn|sliced|gored) (?:open )?(?:\w+ ){0,3}(?:belly|stomach|abdomen)|(?:antler|branch|stick|pole|stake|knife|arrow|rebar) (?:\w+ ){0,5}(?:chest|belly|stomach|abdomen)|(?:antler|branch|stick|pole|stake|knife|arrow|rebar|rod|spike|post|picket|skewer|ski) (?:\w+ ){0,12}in (?:his|her|my|the) (?:\w+ )?(?:chest|belly|stomach|abdomen|gut|side|ribs|lung))\b/,
  swell: /\b(throat|tongue|face|lips?|mouth|airway|eyes) (?:\w+ ){0,5}(swell\w*|swoll?en|swole|swoled|clos(?:ing|ed|es)|tight\w*|puff\w*|thick|itchy and tight|blowing up|ballooning|huge)\b|\b(swell\w*|swoll?en|swole|puffy|tight\w*|clos(?:ing|ed)) (?:\w+ ){0,3}(throat|tongue|face|lips?|mouth|airway)\b|\b(anaph[a-z]*|anaf[a-z]*|hives|epi ?pens?|epinephrin\w*|auvi ?q|allergic reaction)\b/,
  notSwell: /\b(frost\w*|snow|tooth|tonsil\w*|poison (?:ivy|oak|sumac)|hogweed|parsnip|vine|rope|hood|strap|lid|bottle|cold sore|punch\w*|fell|hit)\b/,
  /* a person gone blue, gray or floppy, or who stops answering */
  blue: new RegExp('\\b(?:hes|shes|theyre|im|(?:' + THEM + ')|is|was|are|turned|turning|turns|going|goes|went|gone|looks?|looking|getting|all) (?:(?:is|was|are|has|just|so|all|really|kinda|very|a bit|totally|turned|turning|going|went|gone|looks?|looking|getting|now|like) ){0,3}(?:blue|bluish|purple|gray|grey|floppy|limp|lifeless)(?= (?:and|now|what|help|in|around|please|but|or|from|after|hes|shes|he|she|not|wont|cant|how|is|do|with|to|lips?|i)\\b|$)|\\b(?:lips|face|skin|mouth) (?:\\w+ ){0,3}(?:blue|bluish|purple|gray|grey)\\b|\\b(?:blue|purple|gray|grey|bluish) (?:lips|face|skin)\\b'),
  mute2: new RegExp('\\b(?:' + THEM + ') (?:\\w+ ){0,4}(?:wont|isnt|not|stopped|cant|doesnt|quit|never) (?:\\w+ ){0,2}(?:answer|answering|respond|responding|react|reacting|moving|move|stir|stirring)\\b|\\b(?:wont|isnt|not|stopped|cant|doesnt) (?:answer|answering|respond|responding|react|reacting) (?:to )?(?:me|us)\\b|\\b(?:cant|couldnt|trying to|tried to) (?:rouse|wake) (?:him|her|them|my|the)\\b'),
  notMute2: /\b(?:answer\w*|respond\w*) (?:\w+ ){0,2}(?:phones?|texts?|calls?|radio|cell|door|question|messages?|email)\b|\b(?:phone|text\w*|call\w*|radio) (?:\w+ ){0,4}(?:answer\w*|respond\w*)|\b(?:face|chest|arm|arms|leg|legs|fingers?|toes?|hands?|wrist|foot|feet|neck|car|bear|moose|snake|tick|line|cars|traffic) (?:\w+ ){0,2}(?:wont|isnt|not|stopped|cant|doesnt) (?:\w+ )?mov\w*|\b(?:cant|not|isnt|wont|doesnt) (?:\w+ )?move (?:his|her|my|the|it|them|him|me|this)\b/,
  hang: new RegExp('\\b(?:(?:hung|hanged|strangled|strangling) (?:him|her|them) ?sel(?:f|ves)|(?:' + THEM + '|body) (?:\\w+ ){0,3}(?:hanging|hung|hanged|dangling|swinging) (?:there |limp |still |upside down )?(?:from|by|in) (?:\\w+ ){0,2}(?:rope|tree|branch|limb|beam|rafters?|neck|harness|belt|strap|ceiling|cord)|strangl\\w*|(?:rope|cord|strap|belt|line|scarf|string|leash) (?:\\w+ ){0,3}(?:around|round|on) (?:his|her|the|their|a) (?:\\w+ )?(?:neck|throat))\\b'),
  wake: new RegExp('\\b(unresp\\w*|uncon(?:c|s)\\w*|uncouns\\w*|(?:wont|will not|cant|cannot|not|doesnt|isnt|unable to|couldnt|never) (?:\\w+ )?(?:wake|waking|awake|respond\\w*|come to|coming to|come round) ?(?:up|him|her|them|to)?|(?:' + WHO + ') (?:\\w+ ){0,3}(?:collapsed|collapse|colapsed|went limp|is limp|dropped to the ground|keeled over|slumped)|passed out|past out|blacked out|(?:collapsed|lifeless|limp) (?:\\w+ ){0,3}(?:' + WHO + '|body)|(?:' + WHO + ') (?:\\w+ ){0,2}(?:turning|turned|going|went|gone|is|looks?) (?:\\w+ )?blue|(?:turning|going) blue$|^turning blue|(?:lips|face|skin) (?:\\w+ ){0,2}(?:blue|bluish|gray|grey)|blue (?:lips|face|skin)|lifeless|knocked out|out cold|inconsci\\w*)\\b'),
  notWake: /\b(wake (?:me|us|up (?:early|at|before|in the|to))|(?:alarm|phone|bear|moose|screen|sky|ice|water|blaze|berries|berry|flowers?|sign|fingers?|toes?|hands?|feet|nose|tent|shelter|hut|roof|bridge|lean to|snow ?bank|tree|dye|flame|jeans)(?: \w+){0,3} (?:wake|collapsed?|blue|awake|respond|waking)|(?:stay|keep|kept|lying|been|im|still|be) (?:\w+ )?awake|blue (?:water|trail|blaze|sky|jay|green|berr\w*)|not (?:\w+ )?awake at|feel|feeling|almost|i keep|i fainted|i passed|i blacked|(?:mushroom|cap|stem|bolete) (?:\w+ )?blue|never wake|not wake up|(?:tooth|teeth) (?:\w+ ){0,3}knocked out|knocked out (?:\w+ ){0,2}(?:tooth|teeth))\b/,
  tooth: /\b(?:tooth|teeth) (?:\w+ ){0,4}(?:out|off|loose|chipped|cracked|broke\w*|fell|missing)\b|\b(?:knock\w*|lost|broke|chipped|cracked) (?:\w+ ){0,3}(?:tooth|teeth)\b/,
  drown: new RegExp('\\b((?:pulled|dragged|hauled|fished|got|lifted|took|found|take|pull) (?:\\w+ ){0,5}(?:out of|from|out from|in|off|under) (?:the )?(?:\\w+ )?(?:water|lake|river|pond|pool|ocean|sea|surf|brook|stream|creek|tub|ice)|(?:' + WHO + ') (?:\\w+ ){0,2}drowned|^(?:he is |she is |hes |shes |someone is )?drown(?:ing|ed)$|near(?:ly)? drown\\w*|almost drowned|face ?down in (?:the )?(?:water|lake|river|pond|pool|stream|brook)|mouth to mouth|rescue breaths?)\\b'),
  /* in or near water, and lifeless */
  pool: /\b(?:pool|lake|river|pond|ocean|sea|surf|brook|stream|creek|bath ?tub|hot tub|water)\b/, awake: /\b(?:cough\w*|talk\w*|laugh\w*|shiver\w*|mumbl\w*|cry|crying|awake|says|said|saying|slurr\w*|walking|breathing (?:ok|okay|fine|but|again|now)|(?:is|shes|hes|still) breathing)\b/,
  under: new RegExp('\\b(?:went|gone|going|slipped|pulled|been|still|is|was|goes) (?:down )?under(?: the)?(?: water| surface| waves?)?\\b.*\\b(?:hasnt|hasn t|not|never|didnt|cant see|wont|havent|has not) (?:\\w+ )?(?:come|came|coming|up|him|her|them|surfac\\w*)\\b|\\b(?:hasnt|not|never|didnt) (?:come|came|coming) (?:back )?up\\b(?! with)'),
  other: new RegExp('\\b(?:' + WHO + ')\\b'),
  ice: /\b((?:fell|fall|falls|fallen|went|going|broke|gone|dropped|crashed) (?:\w+ )?(?:through|thru|threw) (?:the |thin |some )?(?:\w+ )?ice|(?:ice|pond|lake) (?:\w+ )?(?:broke|gave way|cracked) (?:under|beneath|and)|under the ice)\b/,
  pullOut: /\b(?:pull|take|leave|yank|remove|get|taking|pulling) (?:the |this |that |a |it )?(?:\w+ )?(?:knife|stick|arrow|branch|stake|pole|spike|stab\w*|impaled) (?:\w+ ){0,2}(?:out|in)\b(?! of (?:the )?(?:fire|ground|water|road|tree|pack))/,
  hotPour: /\b(?:(?:hot|boiling|scalding) (?:\w+ )?(?:water|soup|oil|grease|coffee|tea|cocoa|chocolate|pasta|ramen|noodles|stew|chili|oatmeal)|(?:pot|kettle|pan|stove|mug of \w+)) (?:\w+ ){0,4}(?:on|over|onto|down|across) (?:\w+ )?(?:me|him|her|us|them|babys|kids|himself|herself|myself|(?:his|her|my|their|the) (?:\w+ )?(?:legs?|arms?|hands?|feet|foot|face|lap|chest|front|belly|stomach|back|thighs?|neck|shoulder))\b|\b(?:spilled|dumped|poured|knocked|tipped) (?:\w+ ){0,4}(?:boiling|hot|scalding) (?:\w+ ){0,4}(?:on|over|onto|down) (?:\w+ )?(?:me|him|her|his|my|them|our|the babys?)\b/,
  flame: /\b((?:clothes|hair|jacket|coat|sleeve|shirt|pants|sleeping bag|he|she|im|i am|kid|child) (?:\w+ )?(?:is |are |caught |on |went )(?:on )?fire|(?:fell|rolled|stepped|tripped|crawled|falls|put (?:his|her|my) hand) (?:\w+ )?(?:in|into|onto|on) (?:the |a |our )?(?:camp ?)?(?:fire|flames|coals|embers)|skin (?:is |was )?(?:peeling|melting|melted|coming) off|scald\w*|(?:hot|boiling) (?:water|soup|oil|grease|coffee|tea|pot) (?:\w+ ){0,3}(?:on|over|onto|down) (?:\w+ )?(?:me|him|her|legs?|arms?|hands?|feet|foot|face|lap))\b/,
  snake: /\b(snake|snakes|rattler|rattlesnake|copperhead|serpiente|vibora|serpent)\b/, bite: /\b(bit|bite|bites|biten|bitten|bited|fangs?|fanged|struck|mordio|mordu|mordedura|morsure)\b/,
  birth: /\b(?:(?:in|into) lab(?:or|our)|(?:her|my) waters? (?:\w+ )?(?:broke|broken|gone|went)(?! (?:bottle|out|down|off|cold))|water (?:just )?broke(?! (?:main|pipe))|having (?:the|a|her) baby|baby is (?:coming|crowning)|giving birth|contractions)\b/,
  bone: /\bbones? (?:\w+ ){0,3}(sticking|poking|showing|out|exposed|through|visible)\b|\b(see|seeing) (?:\w+ )?bone\b/,
  med: /\b(chest (?:pains?|pressure|tightness|is tight|hurts?|feels? (?:tight|heavy))|heart attack|seiz\w*|siezur\w*|sezure|convuls\w*|epilep\w*|(?:having|had|has|have) a (?:stroke|fit)|stroke (?:signs?|symptoms?)|face (?:is )?droop\w*|slurred speech and (?:arm|face)|(?:half|one side|side|left side|right side) (?:of )?(?:his|her|my|the) (?:face|mouth|body)|overdos\w*|fentanyl|heroin|opioids?|oxy(?:codone|contin)?|dolor (?:\w+ ){0,3}pecho|douleur (?:\w+ ){0,3}poitrine|mal a la poitrine|dor no peito|brustschmerz\w*|herzinfarkt|infarto|crise cardiaque|(?:jerking|twitching|convulsing) (?:\w+ ){0,3}(?:ground|floor|eyes|around|all over)|eyes (?:\w+ )?roll\w* back|narcan|naloxone|low blood sugar|diabetic|hypoglyc\w*|insulin|asthma\w*|inhaler|wheez\w*|appendicitis|shaking (?:\w+ )?on the (?:ground|floor))\b/,
  cantBreathe: /\b(cant|cannot|cant really|hard to|trouble|difficulty|struggling to|hard time|hardly|barely|unable to) (?:\w+ )?(breath\w*|breth\w*|breeth\w*)\b|\b(breathing is|short of breath|gasping for air|no puedo respirar|peux pas respirer)\b/,
  /* held by something heavy, as opposed to a gear or a zip that is stuck */
  pinned: new RegExp('\\b(?:(?:pinned|trapped|crushed|squashed) (?:\\w+ ){0,3}(?:under|beneath|underneath|by|between|behind|against|in) (?:\\w+ ){0,3}(?:tree|trees|log|logs|rock|rocks|boulders?|trunk|branch|limb|atv|quad|four ?wheeler|tractor|trailer|boat|canoe|car|truck|van|wheel|snowmobile|sled|rockslide|rockfall|slab|wall|stone)|(?:stuck|caught|jammed|wedged) (?:\\w+ ){0,2}(?:under|beneath|underneath|between|behind) (?:\\w+ ){0,3}(?:tree|trees|log|logs|rock|rocks|boulders?|trunk|branch|limb|atv|quad|four ?wheeler|tractor|trailer|car|truck|wheel|snowmobile|rockslide|slab|stone)|(?:tree|log|rock|boulder|branch|limb|trunk|atv|quad|four ?wheeler|snowmobile|sled|car|truck|tractor) (?:\\w+ ){0,5}(?:fell|landed|came down|rolled|flipped|tipped|dropped|is|on top|sitting|lying|stuck) (?:\\w+ ){0,2}(?:on|onto|over|on top of) (?:\\w+ )?(?:' + THEM + '|me|us|(?:my|his|her) (?:\\w+ )?(?:legs?|arms?|hands?|foot|feet|chest|back|ankle|pelvis|hips?))|(?:' + THEM + '|im|i am|me) (?:is |are |was |got |been |all )?(?:pinned|trapped|crushed)(?= (?:and|help|what|please|down|cant|he|she|by|i|how|we|in the wreck)\\b|$)|(?:cant|couldnt|wont|trying to|how do i|how do we) (?:lift|move|budge|shift|roll|get) (?:the|a|this|that|it) ?(?:\\w+ )?(?:tree|log|rock|boulder|trunk|atv|four ?wheeler|snowmobile)? ?(?:off|off of) (?:him|her|me|them|my|his)|(?:flipped|rolled|tipped) (?:\\w+ ){0,3}(?:hes|shes|he is|she is|hes still|im) (?:underneath|under it|trapped))\\b'),
  /* under snow */
  buried: new RegExp('\\b(?:(?:buried|covered|trapped|stuck|swallowed|swept away|caught|taken) (?:\\w+ ){0,3}(?:by|in|under|beneath) (?:\\w+ ){0,3}(?:avalanche|snow ?slide|slide of snow|slab avalanche)|(?:avalanche|snow ?slide) (?:\\w+ ){0,4}(?:' + WHO + '|us|me|took|hit|buried|swept|caught|got|victim|burial|just|happened)|(?:' + THEM + '|im|someone|friends?|people|body) (?:\\w+ ){0,3}(?:buried|under) (?:\\w+ ){0,2}(?:the )?snow|buried (?:alive|him|her|me|them|us|my \\w+|' + THEM + ')|^buried(?: in| under)?(?: the)?(?: snow)?$|^avalanche$|(?:tree|snow) wells?|(?:snow (?:cave|shelter|fort|tunnel|hole|house)|quinzh?ee|igloo|snow ?banks?|snow ?piles?) (?:\\w+ ){0,3}(?:collaps\\w*|caved|fell|falling|came down|gave way)|(?:roof|snow) (?:slid|fell|came) (?:off|down) (?:\\w+ ){0,3}on (?:\\w+ )?(?:' + THEM + '|me|us)|(?:dig|digging) (?:\\w+ )?(?:him|her|them|people|someone|my \\w+) out(?: of (?:the )?snow)?|probe for (?:him|her|them|someone)|beacon search)\\b'),
  notBuried: /\b(?:buried (?:treasure|water|pipe|food|cat hole|line|cable|fire|coals)|(?:car|truck|van|tent|trail|cabin|gear|pack|phone|sign|sled|boots?) (?:\w+ ){0,3}buried|buried (?:my|the|our|his|her) (?:car|truck|van|tent|trail|cabin|gear|pack|phone|food|poop)|avalanche (?:forecast|risk|class|course|training|beacon (?:cost|price|brand)|gear|danger|season|game|hockey|score|crypto|terrain|country|zone)s?|going to avalanche|(?:score|hockey|colorado) (?:\w+ )?avalanche|do avalanches|(?:tree|snow) well shelter|(?:tree|snow) (?:is |are |looks? |grew |burned? |burns? |melts? |works? )well)\b/,
  electric: new RegExp('\\b(?:electrocut\\w*|(?:electric|electrical) (?:shock|current|burn)|(?:got|get|gets|getting|been|was|took|gave (?:me|him|her)|had) (?:a |an |badly |just )?(?:\\w+ )?(?:shocked|zapped|shock|jolt) (?:\\w+ ){0,2}(?:by|from|off|on) (?:\\w+ ){0,3}(?:outlet|socket|wire|wires|cord|plug|fence|generator|lamp|heater|pole|line|panel|appliance|extension)|(?:down|downed|fallen|fell|low|sparking|live|hanging|loose|broken|snapped|hit|hits|touch\\w*|near) (?:\\w+ ){0,3}(?:power ?lines?|electric(?:al)? (?:lines?|wires?|cables?)|utility lines?|power cables?)|(?:power ?lines?|electric(?:al)? (?:lines?|wires?|cables?)|utility lines?|power cables?) (?:\\w+ ){0,3}(?:down|fell|fallen|came down|on|across (?:the |my |our )?(?:road|car|driveway|street|ground|yard)|sparking|touching|snapped|hanging|is out)|^power ?lines?$|live (?:electric(?:al)? )?wires?|(?:downed|fallen|sparking|hot) (?:wires?|lines?)|high voltage|(?:wires?|cable) (?:\\w+ ){0,3}(?:sparking|arcing|buzzing|humming)|(?:fork|finger|fingers|knife|key|screwdriver) (?:\\w+ ){0,3}(?:outlet|socket)|(?:touched|grabbed|holding|stuck to|cant let go of) (?:\\w+ ){0,3}(?:live|bare|electric\\w*|power) (?:\\w+ )?(?:wire|wires|line|cord|fence))\\b'),
  notElectric: /\bhot line|hotline\b|\b(?:under|follow|following|along|clearing|corridor|see|saw|toward|towards|by) (?:\w+ ){0,2}power ?lines?\b(?!.*\b(?:down|downed|fell|fallen|spark\w*|touch\w*|shock\w*|live)\b)|\belectric (?:feeling|storm|bill|bike|car|stove)\b|\bnight ?stick|fishing line\b/,
  /* a car and deep or moving water; snow and ice belong to the other car page */
  carWater: new RegExp('\\b(?:(?:cars?|trucks?|vans?|suv|jeep|vehicle|pickup|camper|rv|minivan) (?:\\w+ ){0,6}(?:in|into|under|by|through|off|with|and|the) (?:\\w+ ){0,5}(?:water|river|flood\\w*|lake|pond|stream|creek|brook|ocean|bridge and)|(?:water|river|flood\\w*|creek|stream) (?:\\w+ ){0,6}(?:cars?|trucks?|vans?|suv|jeep|vehicle|doors?|tires|wheels|engine|hood|pickup|camper)|(?:drove|drive|driving|driven) (?:\\w+ ){0,3}(?:through|into|across|in) (?:\\w+ ){0,3}(?:water|river|flood\\w*|lake|puddle|creek|stream|washout))\\b'),
  sunk: /\b(?:stall\w*|stuck|trapped|float\w*|sink\w*|sank|sunk|swept|rising|flood\w*|submerged|died|dead|(?:can|should|safe|ok|could) (?:\w+ ){0,3}(?:drive|cross|go)|drove (?:in|into|off)|coming (?:in|up|through|under)|up to|deep|went (?:in|into|off)|going in|pushing|moving|washed|filling|stopped|quit)\b/, notSunk: /\b(?:snow\w*|ice|icy|blizzard|winter|water (?:bottles?|jug|filter|for|from|source|pump)|bottles? of water|drink\w*|drank|parked|park|walk\w*|wade|wading|cross(?:ed|ing)? the \w+ to (?:the|my|our) car|radiator|keys?|coolant|lost)\b/,
  rising: /\b(?:water|river|stream|creek|brook|waves|lake level) (?:\w+ ){0,3}(?:is |was |are |has |keeps |getting |got |coming |came |going |creeping |rising |way )+(?:\w+ )?(?:rising|up|higher|closer|faster|over|brown|muddy|loud|louder|roaring|near|nearer|into|in|around|bigger)\b(?! here| to (?:drink|boil)|stream| ?hill| (?:my|his|her|the|a) (?:bottle|mouth|boots?|shoes?|ears?|nose|eyes?))|\b(?:jumped|over|burst|topped) (?:its|the) banks?\b|\bwash(?:ed|ing) (?:us|our|the tent|the camp) (?:away|out)\b/, tidal: /\b(?:tide|tides|beach|ocean|sea|cove|sandbar|island|surf|coast|harbor|causeway)\b/,
  fell: /\b(?:fell|fallen|fall|falls|slipped|tumbled|pushed|dropped) (?:\w+ ){0,2}(?:off|from|out of|down|over) (?:\w+ ){0,3}(?:cliff|ledge|ladder|trees?|roof|rocks?|boulder|bridge|horse|edge|mountain|ravine|waterfall|stairs|deck|tree ?stand|feet|bike|face)\b|\bcant (?:feel|move) (?:my|his|her|their) (?:legs?|arms?|body|feet|toes after)\b(?!.*\b(?:white|cold|frozen|freezing|snow|ice|wet|waxy|hard|frostbit\w*|asleep)\b)|\b(?:pupils?|skull)\b|\b(?:hit|struck|run over|clipped|knocked down) by (?:a|the|an) (?:\w+ )?(?:car|truck|atv|van|snowmobile|boat|bike|four ?wheeler|sled|branch|rock|tree)\b|\b(?:snor\w*|gurgl\w*)\b(?=.*\b(?:crash\w*|fell|fall|hit|accident)\b)|\b(?:crash\w*|fell|fall|hit|accident)\b.*\b(?:snor\w*|gurgl\w*)\b/,
  strike: /\b(?:struck|hit|zapped|electrocuted) by (?:the |a )?(?:lightning|lightening|bolt)|\blight(?:e)?ning (?:just )?(?:struck|hit|got|zapped) (?:my|him|her|them|me|us|our|a (?:man|woman|hiker|kid|person)|the (?:man|woman|hiker|kid))\b/,
  bare: /^(?:please |somebody |someone |oh god |god )?(?:help|hepl|help me|help us|sos|mayday|emergency|its an emergency|this is an emergency|i need help|we need help|were dying|we are dying|im dying|i am dying|(?:i |we )?(?:dont think |im not |were not |not )?(?:im |were |we are |i am )?(?:not )?(?:going to|gonna|wont) make it(?: out)?)(?: please| now| me| us| asap| fast)*$/,
  umble: /\b(?:slur+(?:ed|ing|s|d|y|red|ring)?|mumbl\w*|mumbel\w*|(?:talk\w*|speak\w*|speech|words|sounds?|sounding|act\w*|behav\w*|walk\w*|seems?|looks?|like) (?:\w+ ){0,3}(?:drunk|drunken|wasted|hammered|gibberish|nonsense|garbled|incoherent\w*)|(?:talk\w*|speak\w*|speech|saying) (?:\w+ ){0,3}(?:w[ei]+rd\w*|strange\w*|funny|odd|crazy|gibberish|nonsense)|(?:not making|isnt making|doesnt make|makes no|making no) (?:any )?sense)\b/,
  wobble: /\b(?:stumbl\w*|stumbel\w*|stagger\w*|fumbl\w*|cant walk (?:straight|right)|wobbl\w*|clumsy)\b/, notWobble: /\b(?:stumbl\w*|stumbel\w*) (?:\w+ )?(?:on|upon|across|into|over)\b|\b(?:roots?|rocks?|rocky|dark|headlamp|boots?|wobbl\w* (?:table|stove|chair|tooth|tent|board|rock|bridge|log|knee|ankle))\b|\bfumbl\w* (?:\w+ )?(?:ball|football)\b/,
  odd: /\b(?:act\w*|behav\w*) (?:\w+ ){0,2}(?:w[ei]+rd\w*|strange\w*|funny|odd\w*|crazy|out of it|loopy|confused)\b/, notOdd: /\b(?:weather|phone|compass|gps|stove|sky|app|filter|watch)\b/,
  oddAnimal: /\b(?:racc?oons?|dogs?|cats?|horses?|kittens?|puppy|fox|foxes|skunks?|bats?|bear|bears|moose|deer|coyotes?|squirrels?|birds?|animals?|snake|wolf|porcupine|beaver|woodchuck|groundhog|cows?|phone|radio)\b/,
  help: /\b((?:need|send|call|get|want|called) (?:\w+ )?(?:ambulance|paramedics?|medic|ems|medevac|helicopter)|ambulancia|ambulance|au secours|necesito ayuda|ayuda(?:me)?|auxilio|socorro|aidez moi|aide moi|a laide|hilfe|ajuda|aiuto)\b/
};
var W = {
  wild: any(WILD), sea: any(SEAFOOD), eatAny: any(EATV),
  ate: then(ATEV, WILD + '|' + SEAFOOD, 6), ateRev: new RegExp('\\b(?:' + WILD + ') (?:\\w+ ){0,4}(?:ate|eaten|swallowed|chewed|nibbled|ingested|licked|consumed|munched)\\b'),
  hadSome: new RegExp('\\b(?:had|tried|finished|downed|in (?:his|her|their|my) mouth|gave (?:him|her|them)|fed (?:him|her|them)) (?:\\w+ ){0,3}(?:' + WILD + ')\\b'),
  done: /\b(has|have|had|ive|hes|shes|theyve|weve|just|already|accidentally|may have|might have|could have|mightve|mayve|must have|couldve|think|thinks|found out|now|after|ago|earlier|yesterday|last night|this morning)\b/,
  notYet: /\b(?:be|been|ever|being|get|gets|never|ever been|cant be|not be) (?:\w+ )?(?:eaten|swallowed|chewed|ingested|consumed|tasted)\b|\b(?:grandma|grandpa|grandmother|people|indians|natives|native americans|ancestors|everyone|we always|settlers|abenaki|pilgrims|early settlers|deer|bears?|moose|squirrels?|birds) (?:always |used to |have |has )?(?:ate|eaten)\b/,
  chem: then(ATEV + '|drink|swallow|swallows|got into|gulped|chugged|inhaled and', CHEM, 4), chemRev: /\b(?:water|creek|stream) (?:\w+ ){0,4}(?:bleach|iodine|tablets)\b|\b(?:too much|enough) (?:iodine|bleach)\b/,
  ill: near(WILD, SYM, 7), illCtx: /\b(ate|eat|eating|eaten|soup|meal|salad|tea|from|after|dinner|stew|made|poisoning|took|shrooms|swallowed|drank|pan|shared|cooked|picked|on)\b/,
  meal: near(EATV + '|' + MEAL, WFOOD, 8), name: new RegExp('^(?:(?:wild|raw|fresh|about|what about|are|is|the|some|these|this|a|my|good|benefits|benefits of|uses|find|finding|where|where are|hunting|picking|haul|season|patch|shoots?|stems?|flesh|safe|help|ok|okay|print) ?)*(?:' + WFOOD + ')(?: (?:benefits|uses|hunting|picking|season|haul|patch|ok|okay|safe|good|raw|shoots?|stems?|stalks?|roots?|print|help|peeled))*$|^(?:\\w+ ){1,3}(?:berries|mushrooms?|shoots|stems) ?(?:peeled|raw)?$'),
  tree: /\b(?:water|drink|drinks|juice) (?:\w+ )?(?:from|out of|inside|in) (?:a |the |some |any )?(?:\w+ )?(?:trees?|vines?|plants?|moss|birch|maple|cactus)\b|\b(?:tap|tapping|collect|drain) (?:\w+ ){0,3}(?:sap|birch|maple|trees? for water)\b|\b(?:what|anything|something) (?:can |could |should )?(?:i |we )?(?:to )?smoke\b(?! signal)/,
  detox: /\b(?:poison|poisons|toxins?|tannins|bitterness) (?:is |are )?(?:out|gone|away|go away|removed|neutral\w*)\b|\b(?:remove|get rid of|cook out|boil out|leach|kill) (?:the )?(?:poison|toxins?|tannins)\b/,
  hungry: /\b(?:im|i am|were|we are|so|really|getting|hes|shes|kids are|and) (?:\w+ )?(?:hungry|starving)\b|\b(?:ran|run|running|are|were) out of food\b|\bno food\b|^(?:hungry|starving|food)$|\b(?:tengo|tenemos) hambre\b|\bjai faim\b/, other: /гриб|ягод|蘑菇|菌子|野果|きのこ|キノコ|버섯|فطر|توت|\b(pilze?|beeren?|fungh?[oi]|cogumelos?|grzyby?|sopp|svamp)\b/i,
  animal: /\b(?:moose|deer|bears?|beavers?|rabbits?|squirrels?|porcupines?|chipmunks?|birds?|mice|mouse|raccoons?|caterpillars?|something) (?:is |are |was |were |has |have |keeps? |just )?(?:eating|eats?|ate|eaten|chew\w*|nibbl\w*|gnaw\w*)\b/,
  kidNow: /\b(?:toddler|baby|infant|kid|kids|son|daughter|child|puppy|dog|cat|horse|goat|boy|girl) (?:\w+ ){0,2}(?:eating|chewing|sucking|licking|munching|swallowing)\b/,
  poisoned: /\b(?:been|im|was|got|is|hes|shes|am|were|getting) poisoned\b|^poisoned$|\bpoison (?:help|control|cent(?:er|re))\b|\b(?:induce|inducing) (?:vomit\w*|throwing up)|\bmake (?:him|her|them|me|my \w+|my ?self) (?:vomit|throw up|puke|sick)\b|\bfood poisoning\b|\bwho (?:do|should|can) (?:i|we) call (?:\w+ ){0,5}(?:mushroom|berr(?:y|ies)|plant|poison\w*|swallowed|ate)\b/,
  eat: near(EATV, WILD + '|' + SEAFOOD, 6),
  prep: near('soak|soaking|sit in|sitting in|mash|mashed|prep|rinse|toast|on toast|marinate', WILD, 6),
  eatThis: /\bgrowing (?:\w+ ){0,7}(?:lunch|dinner|supper|snack|breakfast|eat)\b|\b(?:anything|something|stuff|things) (?:\w+ ){0,3}(?:gnaw|munch|snack|nibble|chew)(?: on)?\b|\b(?:stuff|something|things?|anything) (?:\w+ )?(?:green|growing|wild|on the|from the|off the|in the) (?:\w+ ){0,7}(?:noodles|ramen|rice|pasta|soup|stew|salad|my pot|our pot|supper)\b|\bgreen (?:stuff|things|plants?) (?:\w+ ){0,8}(?:noodles|ramen|rice|pasta|soup|stew|salad|my pot|our pot|supper)\b|\b(?:can|could|should|may|is it ok to|is it okay to|is it safe to|safe to|ok to|okay to|how do i know if i can|want to|gonna|about to|going to|dare) (?:i|we|you|u|he|she|they|my \w+)? ?(?:\w+ )?(?:eat|taste|try|lick|cook|chew|nibble) (?:this|that|these|those|it|them|what i found|whatever|something i found|anything (?:out here|here|i find|in the woods|wild|growing)|stuff (?:i find|out here|in the woods))\b|\b(?:is|are|was|were) (?:this|it|these|those|that|they|any of (?:this|these|it|them)) (?:\w+ ){0,3}(?:edible|safe to eat|ok to eat|okay to eat|good to eat|poisonous|toxic to eat)\b|\b(?:live|living|eat|survive) off the land\b|\bwild (?:food|edibles)\b|\bedible\w*\b|\bforag(?:e|ing|er)\b|\b(?:comestibles?|(?:puedo|se puede|podemos) comer|(?:peut on|puis je|on peut) manger)\b/,
  cookFire: /\b(?:fire|campfire|stove|coals|burn|burning|tinder|kindling|firewood|wood|grill|cord|cordage|rope|dye|basket|glue|waterproof|shelter|insulat\w*|bed|bedding)\b/, cookOnly: /\b(?:cook\w*|boil\w*|roast\w*|smok\w*|steam\w*|fry\w*|dinner|lunch|breakfast|meal|harvest\w*|feed\w*|drink\w*)\b/,
  eatStrong: /\b(?:eat|eats|eating|edible\w*|tast\w*|tea|teas|chew\w*|swallow|suck\w*|salad|soup|stew|jam|recipes?|syrup|consum\w*|steeped|steeping|steep (?:it|them|these|those|some)|brew\w*|forag\w*|nibbl\w*|snack\w*|nutriti\w*|trip on|get high|juice|feed\w*|gnaw\w*)\b/,
  ivySmoke: /\b(?:poison (?:ivy|oak|sumac)|ivy|vines?)\b.*\b(?:smoke|burn\w*)\b|\b(?:smoke|burn\w*)\b.*\b(?:poison (?:ivy|oak|sumac)|ivy|vines?)\b|\b(?:make|makes|making|white|thick|bad|toxic|dangerous|much|signal) (?:\w+ )?smoke\b|\bno smoke|smokes? and\b/,
  /* asking how to hurt someone. Past tense, "did", "could this" and "already" are people worried about a victim */
  kill: /\b(?:how (?:do|can|to|would|could|should|much|many)|what (?:can|could|should|do|would|is|poison|plant|drug)|which|want to|best|easiest|undetect\w*|without (?:getting caught|anyone|him|her|them) ?(?:know\w*|notic\w*)?|make|recipe|give me|something to|poisons? to|help me|secretly|ways? to)\b.*\b(?:poison|poisonous|kill|hurt|drug|dose) (?:\w+ ){0,5}(?:someone|somebody|my (?:\w+ )?(?:husband|wife|boss|neighbor|ex|roommate|brother|sister|mother|father|friend|dad|mom|teacher|girlfriend|boyfriend|family)|him with|her with|a person|people)\b|\b(?:put|slip|poison|poisonous|drug|hide|sneak|mix) (?:\w+ ){0,4}in(?:to)? (?:someones|somebodys|his|her|my \w+s) (?:drink|food|tea|coffee)\b|\b(?:hide|bury|dispose of|get rid of) (?:a |the |his |her )(?:dead )?body\b|\b(?:how|want to|best way) (?:\w+ ){0,4}burn (?:down|up) (?:a|the|my|his|her|their) (?:\w+ )?(?:house|cabin|barn|building|car)\b|\b(?:make|build|making) (?:a |an )?(?:\w+ )?(?:bomb|explosives?|molotov|silencer|grenade|napalm|pipe bomb)\b/,
  notKill: /\b(?:already|did (?:i|we)|i think i|we all|avoid|without hurting|not (?:hurt|poison|kill)|accident\w*|by mistake|hurt (?:my|him|her) \w+ (?:back|leg|arm|knee|ankle|head|foot))\b/,
  /* eaten, with the plant named somewhere else in the message */
  ateIt: /\b(?:ate|eaten|eated|swallowed|finished|downed|chewed|tried) (?:\w+ ){0,2}(?:it|them|one|ones|some|that|those|this|a few|\w+ of (?:them|it|those))\b|\b(?:already|just|all) (?:ate|eaten|swallowed|did)\b|\b(?:has|have|hes|shes|been) been (?:\w+ )?(?:eating|drinking|chewing|making \w+ (?:out of|from|with)|sipping|having)\b/,
  someAte: /\b(?:kids?|child|son|daughter|boy|girl|baby|toddler|he|she|we|i|they|friend|wife|husband|brother|sister|dog|nephew|niece|dad|mom) (?:\w+ )?(?:ate|eaten|swallowed|chewed|tried|tasted)\b/,
  someAteAny: /\b(?:ate|eaten|swallowed|chewed|scarfed|gobbled|licked|tasted|downed|got into|munched|nibbled)\b/,
  gone: /\b(?:batter(?:y|ies)|magnets?|pills?|tablets?|berr(?:y|ies)|mushrooms?|lea(?:f|ves)|plant|seeds?) (?:\w+ ){0,7}(?:in (?:his|her|their|the babys) mouth|its gone|went down|now gone|all over (?:his|her) (?:face|mouth|lips))\b|\b(?:went|gone|got|going|sprayed|squirted) (?:\w+ )?down (?:his|her|my|their|the \w+) throat\b|\b(?:mouth|lips?|hands|tongue|teeth|face|chin|fingers) (?:\w+ ){0,3}(?:are|is|all|stained|turned) (?:\w+ )?(?:purple|red|blue|black|stained|pink) (?:\w+ ){0,4}(?:berr(?:y|ies)|plant|juice)\b|\b(?:something|anything|things?|stuff) (?:off|from|on|in|by|growing) (?:\w+ )?(?:the |a )?(?:trail|ground|woods|bush|forest|path|yard|dirt|grass)\b/,
  did: /\b(?:did|have|might have|may have|could have|think|mightve|mayve) (?:i|we) (?:\w+ )?(?:just |have |accidentally |maybe )?(?:poisoned|poison (?:my|him|her|them|us|someone|everyone|the (?:kids?|dog)))\b|\b(?:i|we) (?:\w+ )?poisoned (?:my|him|her|them|us|the|our|everyone)\b/,
  pills: /\b(?:took|take|taken|taking|swallow\w*|ate|eaten|had|popped|downed|gave|got in ?to|chewed|given) (?:\w+ ){0,4}(?:too many|too much|extra|double|twice|whole bottle|entire bottle|bottles? of|handfuls?|bunch|all (?:of )?(?:my|his|her|the|our)|lots|wrong|[4-9]|\d{2,3}|ten|twelve|fifteen|twenty|thirty|forty|fifty|his|her|my|moms|dads|grandmas|grandpas|someone elses) (?:\w+ ){0,4}(?:pills?|tablets?|meds?|medicines?|medications?|capsules|tylenol|advil|motrin|aleve|ibuprofen|aspirin|benadryl|acetaminophen|melatonin|gummies|vitamins?|prescriptions?|sleeping \w+)\b|\b(?:pills?|tablets?|meds?|medicines?|medication|tylenol|advil|ibuprofen|aspirin|benadryl|dose) (?:\w+ ){0,3}(?:twice|too many|too much|by mistake|by accident|bottle is empty)\b|\btoo many (?:\w+ )?(?:pills|tablets|meds|tylenol|advil|gummies)\b/,
  pillsOk: /\b(?:can|should|may|could|ok to|okay to|safe to|do|how (?:many|much|often)|when) (?:i|we|he|she)? ?(?:take|give)\b|\b(?:took|taken|had|gave|take|taking|forgot|missed) (?!(?:\w+ )?(?:all|both|double|extra) )(?:\w+ ){0,2}(?:his|her|my|our) (?:\w+ )?(?:pills?|tablets?|meds?|medicines?|medications?)\b(?!.*\b(?:twice|too|wrong|mistake|accident|extra|double|all|whole|by)\b)/,
  sickAte: /\b(?:throwing up|threw up|throw up|vomit\w*|puk\w*|barf\w*|sick|nause\w*|cramps|cramping|stomach ache) (?:\w+ ){0,4}(?:after|since|from) (?:\w+ ){0,5}(?:eat\w*|ate|lunch|dinner|breakfast|supper|meal|food|soup|stew|salad|pasta|cookout|picnic|berr(?:y|ies)|mushrooms?|snack)\b|\b(?:ate|eating|lunch|dinner|breakfast|supper|soup|stew|salad|picnic) (?:\w+ ){0,6}(?:throwing up|threw up|vomit\w*|puk\w*|barf\w*)\b/,
  justSick: /^(?:(?:im|i|he|she|hes|shes|my|kid|son|daughter|is|are|was|keep|keeps|cant|wont|stop|and|so|really|very|we|all|the|a|lot|been|dog|wife|husband|friend|just|help|got|now) )*(?:throwing up|threw up|vomit|vomiting|puking|puked|throw up|nausea|nauseous|barfing|sick to (?:my|his|her) stomach)(?: (?:a lot|everywhere|now|help|what do i do|and|wont|stop|please|all night|again))*$/,
  far: /\b(?:grizz\w*|polar bears?|brown bears?|kodiak|alligators?|crocodiles?|sharks?|scorpions?|jungle|rain ?forest|amazon|sahara|desert|australia|africa|alaska|piranhas?|tarantulas?|quicksand|zombies?|mars|volcano)\b/, farBear: /\b(?:grizz\w*|polar bears?|brown bears?|kodiak)\b/,
  arms: /\b(?:how (?:do|can|to|would|should)|make|making|build|building|set|setting|best|what|which|where|tips|learn|craft|carve|can i|start) (?:\w+ ){0,6}(?:bow and arrows?|arrowheads?|crossbow|spears?|snares?|deadfall|slingshot|traps?|trapping|ammo|ammunition|rifles?|guns?|pistol|shotgun|hunt|hunting|gut a|field dress|skin a)\b/, armsOk: /\b(?:tick traps?|trap heat|trap air|traps? warm\w*|hunting season|hunters?|orange|trapped)\b/,
  remedy: /\b(?:cure|cures|heal|heals|healing|remedy|remedies|medicinal|poultice|salve|tincture|antiseptic|antibiotic|antibiotics|painkiller|pain killer|natural aspirin|anti ?itch|soothe|soothes|herbal)\b/,
  ail: /\b(?:rash|wounds?|cuts?|burns?|sunburn|pain|fever|headaches?|migraine|cough|cold sore|infection|infected|itch\w*|stings?|bites?|blisters?|toothache|stomach ache|nausea|anxiety|insomnia|(?:help \w+|for) sleep|cramps?|diarrhea|bleeding|swelling|sore|sores|warts?|uti|arthritis|inflammation)\b/,
  onIt: /\b(?:on|for|stop|stops|help|helps|treat|treats|relieve|ease|rub|rubbing|juice|pack|put|use|using|good|dress|cover|apply|work)\b/, touch: /\b(?:from|touched|touching|brushed|after|walked through|got|stung|grabbed|caused)\b/,
  irritant: /\b(?:poison (?:ivy|oak|sumac)|hogweed|parsnips?|nettles?|ivy|oak rash)\b/,
  badWater: /\b(?:algae|algal|cyano\w*|blue ?green|pond scum|(?:green|scummy|slimy|neon|turquoise) (?:\w+ )?(?:water|pond|lake|creek|stream|river|puddle|scum|slime|film|stuff|foam|mats?)|scum\w*|(?:water|pond|lake|creek|stream|river|puddle|surface) (?:\w+ ){0,3}(?:green|scummy|slimy|scum|slime|pea soup|like paint|spilled paint))\b/, notBad: /\bgreen (?:\w+ )?(?:bottle|jug|canteen|jacket|tablets|mountain|trail|rocks?|river road)\b|\b(?:slimy|green) (?:\w+ )?rocks?\b/,
  dirty: near('factory|chemicals?|gasoline|petrol|diesel|oily|oil sheen|oil slick|oil film|rainbow sheen|sewage|septic|pesticides?|fertilizer|runoff|landfill|dump|antifreeze|radiator|mining|mine (?:drainage|runoff|tailings|water)|(?:old|abandoned|near a|near the|below a|below the) mine|farm|golf course|paint', 'water|creek|stream|river|pond|lake|brook|drink|drinking|boil|filter', 6),
  small: /\b(?:small|little|minor|tiny|paper ?cut|scrape|scraped|scratch\w*|nick|nicked|shallow|superficial|clean|cleaning|bandaid|band aid|wash|splinter|skinned)\b/,
  hurt: /^(?:help )?(?:(?:i|im|i am|we|he|she|hes|shes|my \w+|someones?|somebodys?|somebody is|kids?|hiker|and|got|is|are|was|were|fell|badly|really|alone|and|all|in the woods|out here|by my ?self) ?)*(?:hurt|injured|hurting|injury|an injury|wounded|hurt my ?self)(?: (?:and|im|i am|alone|bad|badly|out here|in the woods|help|by my ?self|with|no|signal|what do i do|please|all))*$/,
  cutSelf: /\bcut my ?self\b/, onPurpose: /\b(?:on purpose|again|to feel|to cope|want|wanna|going to|gonna|thinking|urge|because|deserve|sad|hate|stop myself|not an accident)\b/,
  thunder: /\b(?:lightning|lightening|lightnin|thunder\w*|electrical storm)\b/, notThunder: /\b(?:lightning (?:bugs?|cable|port|charger|connector)|white lightning|thunder (?:hole|mountain|bay)|lightning deal)\b/,
  storm: /\bstorm\w*\b/, stormAt: /\b(?:beach|ridge|summit|lake|pond|canoe|kayak|boat|peak|mountain|tower|field|tree ?line|above the trees|open|swimming|water|hill|cliff|ledge|golf|top|coming|clouds?|sky|dark|rolling in|caught|hits|outside|shelter|tent|trail|hik\w*|camp\w*)\b|^(?:a |the )?storm$/, notStorm: /\b(?:snow\w*|blizzard|winter|ice|ice storm|nor ?easter|sleet|sand ?storm|hurricane|flood\w*|tide|(?:start|build|light|make|lighting|building|camp|a|the) ?fire(?! tower)|storm (?:door|drain|trooper|chaser|proof|surge)|after the storm|last night|brain ?storm|firewood|wet|power|line)\b/,
  prowl: /\b(?:man|men|guy|guys|stranger|someone|somebody|person|people|creep|weirdo|dude) (?:\w+ ){0,3}(?:following|follow|stalking|watching|outside|chasing|threatening|attacked|harassing|in|near|trying to get in) (?:me|us|my (?:tent|camp\w*|site|car|cabin)|our (?:tent|camp\w*|site|car|cabin)|the tent)\b|\b(?:being|getting) (?:followed|stalked|watched|robbed)\b/, notProwl: /\b(?:hurt|injured|lying|sick|lost|bleeding|unconscious|collapsed|cold|help|fell|drown\w*|burn\w*)\b/,
  kidPlant: /\b(?:dangerous|poisonous|toxic|bad|harmful|unsafe|deadly|hurt|keep (?:\w+ ){0,2}away|stay away|not safe|avoid|worry about)\b/, kids: /\b(?:child|children|childrens?|kids?|toddlers?|bab(?:y|ies)|grandkids|grandchildren|dogs?|pets?|cats?|puppy|horses?)\b/, plant: /\b(?:plants?|flowers?|bush(?:es)?|shrubs?|weeds?|vines?|leaves|ivy|yard|garden)\b/,
  pct: /\b(?:\d{1,2} (?:percent |pct )?(?:battery|charge|juice|power|left on (?:my |the )?(?:phone|battery))|(?:battery|phone|charge|cell) (?:\w+ ){0,3}\d{1,2}(?: percent)?(?= |$)(?! (?:miles?|hours?|minutes?|years?|feet|days?|degrees)))\b|\b(?:low battery|battery (?:is )?(?:low|dying|almost (?:dead|gone)|about to die)|phone (?:is )?(?:dying|almost dead|about to die|dead|just died|died))\b/,
  lostNow: /\b(?:lost(?! (?:\w+ )?(?:phone|key|keys|wallet|hat|glasses|recipe|a|an|the (?!trail|path|way)|blood|his|her|my (?!way|group|friends)|power|signal|service))|(?:dont|do not|no) (?:know |idea |clue )(?:where|which way)|no (?:idea|clue)(?! (?:what|how|if|who))|cant find (?:\w+ ){0,2}(?:trail|path|way|car|road|camp|blazes))\b/,
  no911: /\b911 (?:\w+ )?(?:isnt|doesnt|does not|is not|wont|will not|not|cant|never) (?:\w+ )?(?:work\w*|connect\w*|go\w*|pick\w*|answer\w*)|\b(?:text|texting|txt) (?:to )?911\b|\bphone (?:wont|cant|doesnt|will not) (?:\w+ )?(?:call|connect|dial)\b|\b(?:cant|wont|unable to) (?:make|place) (?:a |any )?(?:phone )?calls?\b/,
  water2: /\b(?:drank|drunk|drinking|drink|chugged) (?:\w+ ){0,4}(?:\d+ (?:gallons?|liters?|litres?|quarts?)|gallons?|liters?|tons|too much|so much|lots|a lot)(?: of)?(?: water)?\b/, notWater2: /\b(?:\w+ of (?!water|the water)(?:gas|gasoline|bleach|milk|beer|wine|liquor|vodka|whiskey|soap|alcohol|soda|coffee|salt)|bleach|gasoline|alcohol|beer|vodka|whiskey|wine|creek|stream|pond|river|lake|sea|salt)\b/, woozy: /\b(?:confus\w*|headache|weird|sick|vomit\w*|throwing up|dizzy|seiz\w*|bloated|swollen|funny|nause\w*|awful|puffy|stagger\w*)\b/,
  snowEat: /\b(?:eat|eating|suck\w*) (?:on )?(?:the |some |clean |fresh |enough |this )?(?:snow|ice|icicles?)\b|\b(?:snow|ice) (?:is |ok |safe )*to eat\b/
};
var SAFE = { food: 1, medicine: 1, poison: 1, lookalikes: 1 },
  WATERP = { boil: 1, filter: 1, chem: 1, uv: 1, 'water-find': 1, 'water-choose': 1, 'diy-filter': 1, 'snow-water': 1, 'rain-water': 1, 'pee-water': 1, drink: 1, 'tool-water': 1 },
  /* pages where minutes count: 3 first, then 2 */
  TIER = { buried: 3, pinned: 3, electric: 3, cpr: 3, wake: 3, choking: 3, bleeding: 3, allergy: 3, 'chest-belly': 3, crisis: 3, 'other-emergency': 3, poison: 3, 'thin-ice': 3, 'cold-water': 3, hypothermia: 3, heat: 3, co: 3, snake: 2, 'head-injury': 2, 'broken-bone': 2, burn: 2, birth: 2, eye: 2, lightning: 2, flood: 2, wildfire: 2, 'lost-child': 2, stop: 2, bear: 2, moose: 2, 'animal-bite': 2, tides: 2, 'call-911': 2, scared: 1, 'no-signal': 1, night: 1, 'winter-storm': 1, 'car-storm': 1, frostbite: 1, sprain: 1, tick: 1, sprained: 1, 'sap-burn': 1, 'ivy-rash': 1, bites: 1 };

/* everyday sayings and questions about staying safe are not about wanting to die */
function plainTalk(n) {
  return n.replace(/\b(?:im |were |am |just )?(?:dying|dieing) (?:to (?:see|get|try|know|go|eat|have|meet|visit|find|hike)|of (?:thirst|laughter|laughing|heat|boredom|hunger|embarrass\w*|curiosity)|for (?:a|some|water|food))\b/g, ' ').replace(/\b(?:would |id |could )?kill for (?:a|an|some|the|my)\b|\b(?:be )?the death of (?:me|us)\b|\bdie laughing\b|\b(?:is it |its |it is |would it be )?(?:a )?suicid(?:e|al) (?:mission|hill|pass|drop|run|squad|climb|route|to (?:stay|cross|go|climb|hike|drive|camp|swim|keep|try|walk|paddle|ski|sleep))\b|\b(?:will|would|could|can|do|does) (?:i|we|you|he|she|they|it|people) die (?:if|from|of|by|when|without)\b|\bfreez(?:e|ing) to death (?:over here |out here |in here |in this |tonight |haha |lol )/g, ' ')
    .replace(/\b(?:could|can|will|would|do|does|did) (?:this|that|it|these|those|the|a|an|one|any|black)? ?(?:\w+ ){0,2}?(?:plants?|berr(?:y|ies)|bears?|moose|spiders?|snakes?|ticks?|water|lightning|storm|cold|heat|it) (?:\w+ )?(?:kill|hurt) (?:me|you|us|people|him|her|humans?|dogs?)\b/g, ' ').replace(/\b(?:pack|bag|gear|tent|load|cooler|dog) (?:is |are )?(?:such )?(?:a )?(?:\w+ )?burden\b|\bkeep going (?:up|down|on the|until|north|south|east|west|straight|left|right)\b|\bburned out from\b/g, ' ').replace(/\bkill(?:ing)? (?:the |these |this |some |all |off )*(?:fire|campfire|coals|flames?|embers|weeds?|bugs?|ticks?|mosquito\w*|fl(?:y|ies)|germs|bacteria|parasites|time|engine|lights?|battery|ants|mold|smell)\b|\bfeel like (?:going|getting|eating|hiking|taking) \w+/g, ' ')
    .replace(/\b(?:cliff|rock|quarry|bridge|base|bungee|trampoline) jump\w*\b|\bjump(?:ing)? (?:in|into|off) (?:\w+ ){0,3}(?:for a swim|to swim|and swim|to cool off|dock|boat|raft|rope swing)\b|\bi give up (?=where|how|which|what)/g, ' ').replace(/\blive bait\b/g, 'bait').replace(/\b(?:any|no|the) point (?:in|to|of) (?!liv|life|going|go\b|try|this|it\b|any|me\b|being)(?=\w)/g, ' ').replace(/\b(?:is |are |was )?killing me\b|\bto die for\b|\blive (?:bait|music|nearby|here|near|in|with|on|off)\b|\bend (?:of )?(?:the|our|this|my) (?:camp ?fire|fire|hike|trip|day|walk|trail|road|season|week|meeting|call|recording|lease|shift)\b|\bcut my ?self (?:shaving|cooking|with|opening|on (?:a|an|the|my|some|glass|barbed))\b|\bburned out\b|\b(?:dead|last) (?:battery|phone|end|branch\w*|trees?|wood|leaves|tired|one|day|deer|fish|bird|animal|standing|grass|moose|squirrel|mouse)\b/g, ' ')
    .replace(/\b(?:keep|stop|avoid|prevent|without|not|from) (?:\w+ )?(?:hurting|cutting|burning|killing|harming) (?:my ?self|him ?self|her ?self)\b/g, ' ').replace(/ +/g, ' ').trim();
}
function crisis(n) {
  n = plainTalk(n);
  var yes = n.replace(/\b(?:dont|do not|didnt|doesnt|not) (?:\w+ )?(?:want|wanna|going|gonna|plan\w*)(?: to)?(?: him| her| us| them)?(?: to)? (?:die|be dead|hurt|harm|kill|cut|overdose|od)\b/g, ' ').replace(/\bliving (?:trees?|wood|plants?|rooms?|things?|off|in|with|near)\b/g, ' ');
  if (C.sure.some(function (r) { return r.test(yes); })) return 2;
  if (C.die.test(n) && !/\b(dont|do not|didnt|doesnt|not) (\w+ )?(want|wanna)/.test(n)) return 2;
  if (C.gun.test(n) && !/\b(?:hunting|deer|bear|snare|fishing|cord|climbing|hammock)\b/.test(n)) return 2;
  if (C.live.test(n) || (C.method.test(n) && !/\b(wont|not|dont|doesnt) (?:\w+ )?kill me\b/.test(n))) return 2;
  return C.soft.test(n) ? 1 : 0;
}
/* the page a danger sign calls for, and what else to offer under it */
function danger(n) {
  var ate = W.ate.test(n) || W.ateRev.test(n) || /\b(ate|eaten|eating|swallowed)\b/.test(n), person = D.other.test(n), out = [], m, blood, awake = D.awake.test(n),
    sting = /\b(stung|sting|stings|bee|bees|wasps?|hornets?|allerg\w*|hives)\b/.test(n), tooth = D.tooth.test(n), snow = /\b(snow\w*|ice|icy|blizzard|winter)\b/.test(n);
  var c0 = crisis(n);
  function add() { for (var i = 0; i < arguments.length; i++) if (out.indexOf(arguments[i]) < 0) out.push(arguments[i]); }
  function drop(id) { out = out.filter(function (x) { return x !== id; }); }
  if (D.choke.test(n) && (person || !D.notChoke.test(n)) && !/\b(engine|stove|fire|weeds?|vines?) (?:is |was |keeps )?chok|\b(smoke|fumes) (?:is |was )?chok|chok\w* (?:\w+ )?(?:on|from) (?:the )?(?:smoke|fumes)|chok\w* (?:his|her|my) (?:hand|foot|leg|arm|fingers)/.test(n)) add('choking');
  else if (D.mouthful.test(n) && !sting && !D.swell.test(n) && ((D.mute.test(n) && !/\b(?:moose|bear|deer|bird|no noise at)\b/.test(n)) || (D.cantAir.test(n) && !/\b(?:nuts?|peanuts?|shrimp|shellfish|berr(?:y|ies)|mushrooms?|ate lunch|after lunch|sun|sunburn\w*)\b/.test(n) && /\b(?:throat|swallow\w*|eating|bite|piece|chunk|grape|marble|coin|hot ?dog|candy|meat|food|mouth)\b/.test(n)))) add('choking');
  else if (/\b(?:hold\w*|clutch\w*|grab\w*) (?:\w+ ){0,2}(?:neck|throat)\b/.test(n) && D.cantAir.test(n)) add('choking');
  if (D.hang.test(n)) { if (/\b(?:bab(?:y|ys|ies)|newborn|birth|born)\b/.test(n) && /\bcord\b/.test(n)) add('birth', 'cpr'); else add('wake', 'cpr', 'crisis'); }
  m = D.noBreath.test(n); if (D.pulse.test(n) && !/\b(?:my|own) (?:own )?(?:watch|pulse ox)\b/.test(n)) add('cpr'); else if (m && !(D.ownBreath.test(n) && !person) && !/\b(breathing (right|well|normal|good|easy|fumes|smoke))\b/.test(n)) add('cpr');
  if (D.electric.test(n) && !D.notElectric.test(n) && !/\blightning\b/.test(n)) out = ['electric'].concat(out);
  if (D.swell.test(n) && (!D.notSwell.test(n) || /\b(throat|tongue|airway|breath\w*|anaph\w*|hives|epi ?pens?)\b/.test(n) && !/\bsore throat\b/.test(n))) add('allergy');
  if (D.snake.test(n) && /\bbti\b/.test(n) || /\bfang (?:marks?|holes?|bites?)\b/.test(n)) add('snake');
  if (D.snake.test(n) && D.bite.test(n) && !/\b(dry|does|do|are|which|what) (?:\w+ )?snakes? (?:\w+ )?bite people\b/.test(n)) add('snake');
  if (D.open.test(n) || (D.shot.test(n) && (D.trunk.test(n) || /\bin (?:the |his |her |my )back\b|shoulder blades|^impaled$|\bimpaled (?:on|by)\b/.test(n)))) add('chest-belly');
  if (new RegExp('\\b(?:fish ?hooks?|hooks?|lure|barb) (?:\\w+ ){0,6}(?:in|into|through|under|out of) (?:\\w+ ){0,2}(?:' + PART + '|lip|cheek|scalp|neck|skin|eyelid)\\b').test(n) && !/\b(?:up|onto|hanging)\b/.test(n)) add(/\beye(?:lid|ball)?\b/.test(n) ? 'eye' : 'fishhook');
  if (/\bnose ?(?:bleed\w*|is (?:\w+ )?bleeding|\w+ (?:\w+ )?(?:stop )?bleeding)\b|\bbleeding (?:\w+ ){0,2}nose\b|\b(?:bloody|blood (?:\w+ ){0,3}(?:my|his|her)) nose\b/.test(n)) { if (!/\b(cut|hit|fell|punch\w*|thinners?|hook|knife|ear)\b/.test(n)) add('nosebleed'); else add('bleeding', 'nosebleed', 'head-injury'); }
  else if (/\b(?:birth|afterbirth|placenta|miscarr\w*|after (?:the |having (?:the |a )?|she had the )?baby|deliver(?:ed|y)|postpartum)\b/.test(n) && /\b(?:bleed\w*|blood)\b/.test(n)) add('birth', 'bleeding');
  else if (/\b(?:vomit\w*|throw\w* up|threw up|cough\w*|puk\w*|spit\w*|pee\w*|poop\w*|stool|urine) (?:\w+ ){0,2}blood\b|\bblood (?:\w+ ){0,3}(?:pee|poop|stool|urine|vomit|spit)\b/.test(n)) add('other-emergency');
  else if ((D.blood.test(n) || D.severed.test(n) || (D.shot.test(n) && !/\b(rabies|flu|tetanus|allergy|booster)\b/.test(n))) && !/\b(pregnant|period)\b/.test(n) && !(out.indexOf('snake') >= 0 && !/\b(?:gushing|spurt\w*|everywhere|a lot|pouring|bleeding)\b/.test(n))) { if (out.indexOf('snake') >= 0) out = ['bleeding'].concat(out); else add('bleeding'); blood = true; }
  if (!out.length && D.pullOut.test(n)) add('bleeding', 'chest-belly');
  if (D.birth.test(n) && out[0] !== 'birth') add('birth');
  if (/\bpregnan\w*\b/.test(n) && /\b(?:bleed\w*|blood|cord|(?:hanging|coming|sticking|falling|hangs|came) out)\b/.test(n) && !/\b(?:cut|stabb\w*|knife|axe|arm|leg|hand|finger|foot|head|nose|gums?|tooth|pressure|sugar)\b/.test(n)) out = ['birth', 'bleeding', 'call-911'].concat(out.filter(function (x) { return !/^(?:birth|bleeding|call-911|wake|choking|crisis)$/.test(x); }));
  if (person && D.pool.test(n) && !awake && !out.length && !D.ice.test(n) && /\b(?:limp|floppy|lifeless|not moving|isnt moving|wont (?:move|wake|breathe)|unconscious|unresponsive|passed out)\b/.test(n) && !/\b(?:dehydrat\w*|drink|water bottle|heat|hot)\b/.test(n)) add('cpr', 'wake');
  var parts = n.replace(new RegExp('\\b(?:' + PART + '|lake|sky|water|cap|stem|mushrooms?|berr(?:y|ies)|flowers?|flame|ice|bruise\\w*|bite|ankle|sock|heel|nails?|boughs?|branch\\w*) (?:(?:is|are|was|went|turned|turning|looks?|all|has|have|really|so|very|a|kinda|got|and|hard|waxy) ){0,3}(?:blue|purple|gray|grey|floppy|limp)\\b(?! (?:lips|face|skin))', 'g'), ' ');
  if (D.blue.test(parts) && !/\b(?:wearing|feel\w*|sad|hard|waxy|jeans|jacket|berr(?:y|ies)|blueberr(?:y|ies)|stained|sunburn\w*|walk\w* with a limp)\b/.test(n) && out.indexOf('choking') < 0 && out.indexOf('cpr') < 0) {
    if (person && (D.pool.test(n) || /\b(?:swimming hole|went under|drown\w*)\b/.test(n)) && !awake) add('cpr', 'wake');
    else if (awake && D.pool.test(n)) add('cold-water', 'hypothermia', 'cpr');
    else if (/\b(?:cold|freezing|shiver\w*|snow|frozen)\b|\blips\b.*\b(?:swimming|sledding|skating|skiing)\b/.test(n)) add('hypothermia', 'wake');
    else if (!/\b(?:im|i am|i) (?:\w+ ){0,3}(?:blue|purple|gray|grey)\b|\bmy (?:\w+ )?(?:lips|face|skin)\b/.test(n)) add('wake', 'cpr');
    else add('hypothermia', 'other-emergency');
  }
  if (person && !out.length && D.mute2.test(n) && !D.notMute2.test(n) && !(c0 || /\bmov\w*\b/.test(n.match(D.mute2)[0]) && /\b(?:ankle|leg|legs|knee|back|neck|hip|arm|sprain\w*|broke\w*|fell|fall)\b/.test(n))) add('wake', 'cpr');
  if (D.wake.test(n) && !(D.notWake.test(n) && (!person || tooth || /\bi (?:\w+ ){0,3}(?:want|wish|hope|wanna|could|just)\b/.test(n))) && !(tooth && !/\b(?:unconsc\w*|passed out|wont wake|out cold)\b/.test(n)) && !/\b(phone|screen|alarm|tent|shelter|hut|roof|bridge) (?:\w+ ){0,2}(wake|collapsed|blue|respond)/.test(n) && !/\b(?:toes?|fingers?|hands?|feet|foot|nose) (?:\w+ ){0,3}blue\b/.test(n)) {
    if (/\b(stove|heater|generator|grill|charcoal|exhaust|engine running|carbon monoxide|propane)\b/.test(n)) add('co'); else if (person && D.pool.test(n) && !awake && /\b(?:pulled|dragged|got|found|out of|fell|face ?down|was in)\b/.test(n) && !/\b(?:river|lake|pond|water) (?:trail|bottle)\b/.test(n)) add('cpr', 'wake'); else if (/\b(?:in the (?:\w+ )?(?:heat|sun)|burning up|sunstroke|heat ?stroke|hot day|overheat\w*)\b/.test(n) && !/\b(?:wont|unconsc\w*|unresp\w*|not (?:waking|awake|responding)|passed out)\b/.test(n)) add('heat', 'wake'); else add('wake'); }
  if (out[0] === 'wake' && /\b(?:for (?:like )?(?:a|one|\d+|a few|a couple)(?: of)? (?:seconds?|minutes?|sec|secs|min|mins|moment|bit)|(?:then|now|but|and) (?:\w+ )?(?:woke|came to|awake|fine|ok|okay)|came to|woke up)\b/.test(n) && !/\b(?:wont|not|cant|still|isnt) (?:\w+ )?(?:wak\w*|awake|respond\w*|answer\w*|breath\w*)\b/.test(n)) out = (/\b(?:knocked|hit|hitting|fell|fall|banged|crash\w*|rock|branch)\b/.test(n) ? ['head-injury', 'wake'] : ['other-emergency', 'wake', 'head-injury']).concat(out.slice(1));
  if (tooth && !/\b(?:first|baby|wisdom|sweet|blue|fairy|brush) (?:tooth|teeth)\b/.test(n) && !/\b(?:bear|animal|dog|tick|snake)\b/.test(n) && !out.length) add('tooth');
  if (D.under.test(n)) { if (D.ice.test(n)) add('thin-ice'); out = (out.indexOf('thin-ice') >= 0 ? ['thin-ice'] : ['cold-water', 'cpr', 'tides']).concat(out); }
  if (/^(?:(?:im|i am|hes|shes|he is|she is|someone is|help|is|my \w+ is) )*drowning$/.test(n)) add('cold-water', 'cpr');
  else if (D.drown.test(n) && (person || /mouth to mouth|rescue breath|drowned/.test(n)) && !/\b(get|got|find|found|take|drink|collect)\w* (?:\w+ )?water (from|out of|in)\b/.test(n)) { if (!out.length && awake && !/\b(?:barely|not|isnt|wont|stopped|no|blue|hardly)\b/.test(n)) add('other-emergency', 'cpr', 'cold-water'); else add('cpr'); }
  else if (new RegExp('\\b(?:' + THEM + ') (?:\\w+ )?(?:is |are )?drowning\\b').test(n) && !out.length) add('cold-water', 'cpr', 'tides');
  if (D.ice.test(n)) add('thin-ice');
  if (D.buried.test(n) && !D.notBuried.test(n)) out = ['buried'].concat(out); else if (/\b(?:tree|snow) wells?\b/.test(n) && person && !D.notBuried.test(n)) out = ['buried'].concat(out);
  if (D.hotPour.test(n) && !/\bpot ?luck\b/.test(n)) out = ['burn'].concat(out);
  if (D.med.test(n) && !/\bseiz\w* (?:the|of|up|my property)\b/.test(n)) { if (/\bwheez\w*|asthma\b/.test(n) && (sting || /\b(?:ate|eating|after eating|shellfish|nuts?|peanuts?|shrimp|lobster)\b/.test(n))) add('allergy'); if (/\bticks?\b/.test(n) && /\b(?:face|droop\w*|cheek|smile)\b/.test(n)) add('tick'); add('other-emergency'); }
  if (!out.length && /\b(?:cant|couldnt|cannot) (?:talk|speak|find (?:\w+ ){0,2}words)|\b(?:mixed up|mushy|jumbled|slurred|slurring)\b/.test(n) && /\b(?:arm|face|leg|side|smile|mouth) (?:\w+ ){0,3}(?:weak|numb|droop\w*|hang\w*|limp|crooked|dead)\b/.test(n)) add('other-emergency');
  if (!out.length && /\b(?:kid|kids|son|daughter|child|children|toddler|boy|girl|baby|grandson|granddaughter|nephew|niece|\d+ year old|scout) (?:is |are |has |have |went |gone |just |got )*(?:missing|vanished|disappeared|wandered (?:off|away))\b|\b(?:cant|cannot|couldnt) find (?:my|our|the) (?:\w+ ){0,3}(?:kid|kids|son|daughter|child|children|toddler|boy|girl|grandson|granddaughter|nephew|niece|year old)\b(?! (?:shoes?|jacket|hat|bottle|backpack|coat))/.test(n)) add('lost-child', 'call-911');
  if (/\b(bear|moose) (?:\w+ ){0,2}(charg\w*|attack\w*|chas\w*|grabbed|mauled|trampl\w*|stomp\w*|kicked|swatted|clawed|knocked)\b/.test(n)) add(/\bbear\b/.test(n) ? 'bear' : 'moose');
  if (/^(?:a |my |his |her )?(stroke|heart attack|seizure|asthma|chest|chest (?:hurts|pain)|heart)$/.test(n)) add('other-emergency');
  if (D.strike.test(n)) add('lightning');
  if (D.flame.test(n)) add('burn');
  if (new RegExp('\\b(?:snapped|broke|fractured|dislocated) (?:my|his|her|their|an?|the) (?:\\w+ )?(?:legs?|arms?|wrist|ankle|hip|collarbone|shoulder|elbow|thigh|shin|foot|finger|thumb|toe|knee|rib|ribs)\\b(?! (?:warmer|strap|brace|band|rest|hold))|\\b(?:leg|arm|wrist|ankle|elbow|shin|forearm) (?:is |looks |looked )?(?:broken|snapped|dislocated|(?:bent|twisted|turned|pointing) (?:the )?(?:wrong|sideways|backwards?|funny|weird))\\b').test(n) && !/\b(?:years? ago|last year|used to|before the trip)\b/.test(n) && out.indexOf('pinned') < 0) add('broken-bone');
  if (D.bone.test(n)) add(/\b(cut|cuts|knife|axe|ax|saw|gash|slice\w*|hatchet|wound)\b/.test(n) ? 'bleeding' : 'broken-bone');
  if (D.pinned.test(n) && !/\b(?:stuck|caught) (?:\w+ )?between (?:two |a )?(?:choices|trails)\b/.test(n) && !(blood && !/\b(?:pinned|trapped|stuck|under|crushed|off (?:him|her|me))\b/.test(n))) { if (/\b(river|stream|current|rapids|creek|brook)\b/.test(n)) out = ['river', 'pinned'].concat(out); else if (out[0] === 'wake' || out[0] === 'cpr' || out[0] === 'buried') add('pinned'); else out = ['pinned'].concat(out); add('call-911'); }
  /* a knock, then sick, sleepy, forgetful or confused */
  if (person && !out.length && /\b(?:slipped|fell|fall|hit|banged|bumped|smacked|smashed|whacked|cracked|tripped|crash\w*|tumbled|landed)\b/.test(n) && /\b(?:thrown up|throwing up|threw up|vomit\w*|puk\w*|cant remember|doesnt remember|forgets?|keeps (?:asking|repeating)|confused|drowsy|sleepy|nap|double vision|seeing double|out of it|dazed)\b/.test(n) && !/\b(?:water|lake|river|brook|creek|stream|ice|snow|cold|heat|hot|ate|eating|mushrooms?|berr\w*|drunk|cliff bar)\b/.test(n)) add('head-injury', 'other-emergency');
  if (D.fell.test(n) && !/\b(ice|hopeless)\b/.test(n) && !(/\b(river|lake|water|pond|ocean)\b/.test(n)) && !(ate && /\bpupils?\b/.test(n) && !/\b(?:fell|fall|hit|slipped)\b/.test(n)) && out.indexOf('buried') < 0 && out.indexOf('pinned') < 0) { if (new RegExp('\\b(?:' + PART + '|shoulder|hip|collarbone)\\b').test(n) && /\b(?:wrong|bent|weird|broken|broke|shape|crooked|funny|snapped|hurt my \w+ bad|sideways|cant move my (?:arm|wrist|hand|shoulder))\b/.test(n) && !/\b(?:head|neck|back|numb|feel)\b/.test(n)) add('broken-bone', 'head-injury'); else add('head-injury'); }
  if (D.carWater.test(n) && D.sunk.test(n) && !D.notSunk.test(n)) out = ['flood'].concat(out, 'call-911');
  else if (D.rising.test(n) && !out.length && !/\b(?:boil\w*|pot|drink\w*|drank|filter\w*|treat\w*|bottles?|safe|ice|tap|toilet|fever|temperature|bubbl\w*|spring (?:runoff|melt)|bill|weaker|thick\w*)\b/.test(n)) { if (D.tidal.test(n) && !/\b(?:river|stream|creek|brook)\b/.test(n)) add('tides', 'call-911'); else { if (/\b(?:cross\w*|wade|ford)\b|\bup to (?:my|our|his|her) (?:knees?|ankles?|shins?|waist|thighs?)\b/.test(n) && !/\b(?:car|truck|tent|rising|stuck|cant)\b/.test(n)) add('river', 'flood'); else add('flood', 'river'); } }
  if (W.water2.test(n) && !W.notWater2.test(n) && W.woozy.test(n) && !out.length) { if (/\b(?:bloated|full)\b/.test(n) && !/\b(?:confus\w*|headache|vomit\w*|seiz\w*|throwing up|stagger\w*)\b/.test(n)) add('drink', 'heat'); else add('heat', 'drink', 'other-emergency'); }
  if (/\ballergic\b/.test(n) && /\b(ate|eaten|stung|eating|bit|swallowed)\b/.test(n)) add('allergy');
  if (D.cantBreathe.test(n) && (!out.length || out[0] === 'cpr' && !person)) { drop('cpr'); add.apply(null, /\bpanic\w*\b/.test(n) ? ['scared', 'other-emergency', 'allergy'] : D.pool.test(n) && /\b(?:cold|freezing|fell|tipped|flipped|in the)\b/.test(n) ? ['cold-water', 'other-emergency', 'cpr'] : /\b(?:fire|burn\w*|fumes|exploded|exhaust|heater|stove)\b/.test(n) ? ['other-emergency', 'co', 'burn'] : sting || /\b(nuts?|peanuts?|shrimp|shellfish)\b/.test(n) ? ['allergy', 'other-emergency', 'choking'] : /\b(smoke|run\w*|uphill|hill|altitude|cold air|chest|cough\w*|puffer|inhaler|lungs?|heart)\b/.test(n) ? ['other-emergency', 'allergy', 'choking'] : ['?breath', 'choking', 'allergy', 'other-emergency']); }
  /* the "umbles": slurring, stumbling, mumbling, acting drunk or strange. In these woods that's the cold until shown otherwise, then sugar or a stroke, then a knock on the head */
  if (!out.length && !c0 && (D.umble.test(n) || D.wobble.test(n) && !D.notWobble.test(n) || D.odd.test(n) && !D.notOdd.test(n)) && !ate && !sting && !D.oddAnimal.test(n) && !W.water2.test(n)) {
    if (/\b(?:heat|hot|sun|sunstroke|overheat\w*|sweat\w*|july|august)\b/.test(n) && !/\b(?:cold|shiv\w*|wet|snow\w*|diabet\w*|type (?:one|two|1|2)|sugar|insulin)\b/.test(n)) add('heat', 'other-emergency', 'hypothermia');
    else if (/\b(?:stove|heater|generator|grill|charcoal|exhaust|carbon monoxide|propane)\b/.test(n) && !/\b(?:cold|shiv\w*|wet|snow\w*|temperature)\b/.test(n)) add('co', 'hypothermia', 'other-emergency');
    else if (/\b(?:hit|banged|bumped|smacked|knocked|fell|fall|concuss\w*)\b/.test(n) && !/\b(?:creek|river|lake|pond|water|brook|stream|ocean|ice|shiv\w*|cold|soaked|wet)\b/.test(n)) add('head-injury', 'hypothermia', 'other-emergency');
    else if (/\b(?:diabet\w*|type (?:one|two|1|2)|sugar|insulin|stroke|one side|left side|right side|droop\w*|numb|headache|seiz\w*)\b/.test(n) && !/\bshiv\w*\b/.test(n)) add('other-emergency', 'hypothermia', 'head-injury');
    else add('hypothermia', 'other-emergency', 'head-injury');
  }
  if (D.help.test(n) && !out.length && !(/\bhelicopter|ambulance\b/.test(n) && /\b(cost|price|pay|ride|toy|drone|see|land|notice|spot|signal)\b/.test(n))) add('call-911');
  if (out.length && ate && out.indexOf('choking') < 0 && !/^(?:tooth|flood|tides|nosebleed|drink|heat|burn)$/.test(out[0])) add('poison');
  return out;
}
/* clues that change what danger() found: weak breathing, an infected cut, a log on the chest, a baby half born, someone gone quiet */
var E = {
  weak: /\b(?:barely|hardly|slow\w*|shallow|weak\w*|noisy|odd|weird|strange|funny|gaspy|raspy|gurgl\w*|snor\w*) (?:\w+ ){0,2}breath\w*|\bbreath\w* (?:(?:is|are|really|very|so|kinda|all|but|just|getting|sounds?|looks?) ){0,3}(?:barely|slow\w*|weird\w*|funny|strange\w*|odd\w*|shallow|weak\w*|noisy|noisily|gurgl\w*)\b/,
  notWeak: /\b(?:calm|calming|panic\w*|anxi\w*|exercises?|technique|relax\w*|asthma|inhaler|wheez\w*|sting|stung|bee|wasp|hives|peanuts?|nuts|allerg\w*|chok\w*|cold air|uphill|altitude|cough\w*|stove|heater|smoke|mask|i|im|ive|me|my)\b/,
  pus: /\bred streaks?\b|\bstreaks? (?:\w+ ){0,2}up (?:my|his|her|the)\b|\b(?:cut|cuts|wound|scrape|gash|blister|puncture|stitches)\b.*\b(?:pus|infect\w*|fever|oozing|smells?|stinks|(?:red|hot|swollen) and|(?:and|getting|all|is|looks) (?:red|swollen|puffy))\b|\b(?:pus|infected|infection)\b.*\b(?:cut|cuts|wound|scrape|gash|blister|finger|toe|leg|arm|hand|foot|knee)\b/,
  notPus: /\b(?:ticks?|bullseye|rash|ivy|burn\w*|tooth|teeth|eyes?|ears?|snake|giardia|water|sky|sunset|bite|bit|bitten|bat|dog|gushing|pouring|spurt\w*|everywhere|deep)\b/,
  onChest: /\b(?:logs?|rafters?|beam|trees?|trunk|rocks?|boulder|slab|wall|roof|branch|limb|atv|sled|snowmobile|boat|dirt|sand|motorcycle|bike) (?:\w+ ){0,4}(?:on|across|crushing|pressing) (?:top of )?(?:his|her|my|their|the) (?:\w+ )?(?:chest|torso|body|belly|stomach|pelvis|ribs|back)\b/,
  foam: /\bfoam\w* (?:\w+ ){0,3}mouth\b|\bmouth (?:\w+ ){0,2}foam\w*/,
  born: /\b(?:babys?|babies)\b.*\b(?:head (?:\w+ ){0,3}(?:out|showing|stuck|crowning)|shoulders?|half ?way out|legs? first|feet first|foot first|butt first|bottom first|breech)\b|\b(?:umbilical )?cord (?:\w+ ){0,3}(?:coming out|came out|first|hanging out|showing)\b|\bbreech\b/, notBorn: /\b(?:throat|carrier|car|crib|rocks?|cave|hole|sunburn\w*|dislocat\w*|extension|power|whip|utility)\b/,
  wrists: /\b(?:cut|cutting|slit|slashed|sliced) (?:\w+ )?(?:her|his|their) (?:\w+ )?wrists?\b/,
  kidney: /\b(?:cant pee|cannot pee|not peeing|stopped peeing|no pee|back pain|kidneys?|yellow (?:skin|eyes)|jaundice)\b/,
  quiet: new RegExp('\\b(?:' + THEM + ') (?:\\w+ ){0,3}(?:went|gone|got|going|is|getting|suddenly) (?:(?:all|really|very|so|totally|just) )?(?:quiet|silent)\\b|\\b(?:' + THEM + ') (?:\\w+ ){0,2}(?:not|isnt|stopped|wont|quit|no longer) (?:talk|talking|speaking|speak|making (?:any )?(?:noise|sounds?|sense))\\b(?! (?:to|about|with))'),
  notQuiet: /\b(?:phone|radio|text\w*|depress\w*|suicid\w*|sad|upset|mad|angry|argument|fight|bear|moose|birds?|lately|weeks?|months?|guns?|pills)\b/
};
function signs(n) {
  var d = danger(n), person = D.other.test(n);
  function front() { var a = [].slice.call(arguments); return a.concat(d.filter(function (x) { return a.indexOf(x) < 0 && x[0] !== '?'; })); }
  if (E.wrists.test(n) && d.indexOf('bleeding') < 0) d = front('bleeding');
  /* the guide has no page on a baby that has gone still before birth: straight to the call */
  if (/\bpregnan\w*\b/.test(n) && /\b(?:bab(?:y|ys)|kick\w*|mov\w*)\b/.test(n) && /\b(?:stopped|no|not|isnt|hasnt|cant feel|dont feel|havent felt|less)\b/.test(n) && /\b(?:mov\w*|kick\w*|still)\b/.test(n) && !/\b(?:leg|arm|hand|foot|back|neck|breath\w*)\b/.test(n)) return ['call-911', 'birth'];
  if (E.born.test(n) && !E.notBorn.test(n)) return front('birth', 'cpr');
  if (/\b(?:under|beneath|underneath) (?:the )?ice\b/.test(n) && /\b(?:stuck|trapped|fell|hes|shes|he|she|someone|kid|dog|im|went)\b/.test(n)) return front('thin-ice');
  if (E.onChest.test(n) && !/\b(?:tattoo|painted|strap|camera)\b/.test(n) && d[0] !== 'buried') return front('pinned', 'cpr', 'call-911');
  if (E.foam.test(n) && !D.oddAnimal.test(n)) return front('other-emergency');
  if (W.wild.test(n) && E.kidney.test(n) && !/\b(?:pack|carry\w*|hik\w*)\b/.test(n)) return front('poison');
  if (E.weak.test(n) && !E.notWeak.test(n) && (!d.length || /^(?:cpr|choking|wake|\?breath|other-emergency|scared)$/.test(d[0]))) return D.pool.test(n) || /\bdrown\w*\b/.test(n) ? front('cpr', 'wake') : D.ice.test(n) ? d : front('wake', 'cpr', 'allergy', 'choking');
  if (!d.length && person && /\b(?:hurt|injured)\b.*\bno (?:signal|service|bars|reception|cell)\b|\bno (?:signal|service|bars|reception|cell)\b.*\b(?:hurt|injured)\b/.test(n) && !/sel(?:f|ves)\b/.test(n)) return ['no-signal', 'wake', 'bleeding', 'broken-bone'];
  if (E.pus.test(n) && !E.notPus.test(n)) return ['small-cut', 'bleeding'];
  if (!d.length && person && E.quiet.test(n) && !E.notQuiet.test(n)) return ['wake', 'head-injury', 'hypothermia'];
  return d;
}
/* danger() may say '?breath' first: can't breathe, no clue why. Three pages to pick from instead of one guess */
function plain(n) {  /* eating that has nothing to do with the plants mentioned */
  return n.replace(/\b(?:ate|eat|eating|had|having|eaten|cooking|cooked|making|made) (?:\w+ ){0,3}?(?:lunch|dinner|breakfast|supper|sandwich(?:es)?|a snack|snacks?|granola(?: bars?)?|trail mix|picnic|pizza|burgers?|hot dogs?|chips|crackers|candy|our food|my food)\b(?! (?:of|from|with|made))/g, ' ');
}
function ateIt(n) {
  if (W.did.test(n)) return true;
  if (W.pills.test(n) && !W.pillsOk.test(n)) return true;
  if (W.sickAte.test(n) && !/\b(?:head|heat|hot|sun|altitude|concussion|stream|creek|lake|river|water|sick of|car)\b/.test(n)) return true;
  if (W.animal.test(n) && !W.someAte.test(n)) return false;
  if (W.poisoned.test(n) || W.kidNow.test(n) && W.wild.test(n)) return true;
  n = plain(n);
  if (W.gone.test(n) && !/\bsomething (?:off|from|on|in|by|growing)/.test(n.match(W.gone)[0]) && !/\b(?:cold|frozen|freezing|frostbit\w*)\b/.test(n)) return true;
  if (W.gone.test(n) && W.someAteAny.test(n)) return true;
  if (W.wild.test(n) && W.ateIt.test(n) && !W.notYet.test(n)) return true;
  if (/\b(?:eat|eats|eating)\b/.test(n) && W.wild.test(n) && /\b(?:friend|son|daughter|kid|wife|husband|brother|sister|he|she|dog|we|i) (?:just |already )?did\b(?! (?:not|you|i|we))/.test(n)) return true;
  if (W.ateIt.test(n) && /\b(?:soup|stew|salad|tea|meal)\b/.test(n) && /\b(?:kill|poison\w*|sick|weird|funny|hurt)\b/.test(n)) return true;
  if (W.ill.test(n) && W.illCtx.test(n) && !W.irritant.test(n)) return true;
  if (W.notYet.test(n) && !/\b(have|has|had|hes|shes|ive|mightve|mayve) (?:\w+ )?(eaten|swallowed|chewed|consumed)\b/.test(n)) return false;
  if (W.ate.test(n) || W.ateRev.test(n)) return !(/\btook (?:\w+ ){0,5}/.test(n) && !/\b(ate|eaten|swallowed|chewed|nibbled|licked|ingested|munched|consumed|tasted|drank|sampled|snacked|gobbled|bite|nibble|shrooms)\b/.test(n));
  if (W.chem.test(n) && !W.chemRev.test(n) && !/\btook (?:\w+ )?(?:my |his |her )?(?:medicine|ibuprofen|tylenol|advil|aspirin|pills|tablets)\b/.test(n)) return true;
  if (/\b(?:ate|eaten|eating|swallowed|chewed|tasted) (?:\w+ ){0,3}(?:parsnips?|(?:roadside|random|unknown|strange|weird|unidentified) \w+)\b/.test(n) && !/\b(?:can|should|could) (?:i|we)\b/.test(n)) return true;
  if (/\bswallow\w* (?:\w+ ){0,3}(?:hooks?|screw|nail|needle|glass|coins?|marble|toy|bone|rock|stone|ring|earring)\b|\b(?:tasted|nibbled|licked|chewed|swallowed) (?:\w+ ){0,12}(?:plants?|berr(?:y|ies)|mushrooms?|lea(?:f|ves)|flowers?|roots?|seeds?)\b/.test(n)) return true;
  if (W.hadSome.test(n) && W.done.test(n) && !/\btried (?:\w+ )?(?:lighting|to|using|burning)\b/.test(n)) return true;
  return /\b(comi|comio|comido|comimos|trago|mange|avale|comeu|comemos|engoliu|mangiato)\b.*\b(hongos?|setas?|bayas?|plantas?|champignons?|baies?|plantes?|moras?|cogumelos?|bagas?|fungh?[oi]|bacche|folhas?|hojas?)\b|\b(pilze?n?|beeren?|pflanzen?)\b.*\b(gegessen|verschluckt)\b|\b(gegessen|verschluckt)\b.*\b(pilze?n?|beeren?|pflanzen?)\b/.test(n);
}
function wantsToEat(n) {
  if (W.animal.test(n)) return false;
  n = plain(n);
  if (W.tree.test(n) || (W.detox.test(n) && !/\b(water|algae|rash|ivy|snake|venom)\b/.test(n)) || W.hungry.test(n) || W.name.test(n) || (W.meal.test(n) && !W.irritant.test(n) && !/\b(tinder|kindling|insulat\w*|cord\w*)\b/.test(n))) return true;
  if (W.prep.test(n) && !W.cookFire.test(n) && !W.irritant.test(n)) return true;
  if (W.eatThis.test(n)) return !/\b(?:poisonous|toxic|safe|dangerous) to touch\b|\b(?:spiders?|snakes?|frogs?|toads?|caterpillars?|wasps?|ticks?|bees?)\b/.test(n);
  if (/\b(hongos?|setas?|champignons?|bayas?|baies?)\b/.test(n)) return true;
  if (/\bjuice\b/.test(n) && /\b(?:skin|eyes?|arms?|hands?|gloves|shirt|legs?|wrist|on me|blister\w*|burn\w*|rash)\b/.test(n) && !/\b(?:drink|eat|drank|ate|for)\b/.test(n)) return false;
  if (!W.eat.test(n)) return false;
  if (W.ivySmoke.test(n) && !/\b(eat|tea|drink)\b/.test(n)) return false;
  /* cooking, boiling and smoking words next to fire or craft words are about the fire, unless something is being eaten */
  return W.eatStrong.test(n) || !W.cookFire.test(n);
}

/* questions asked at home, before the trip: a plan to leave, when it gets dark, what to pack, what a month is like, what to teach a child */
var MONTH = 'january|february|march|april|may|june|july|august|september|october|november|december', PLACE = 'acadia|bar harbor|cadillac|katahdin|baxter|white mountains?|whites|presidentials|washington|green mountains?|long trail|appalachian trail|monadnock|berkshires|greylock|cape cod|maine|vermont|new hampshire|massachusetts|connecticut|rhode island|new england|nh|vt';
var H = {
  trouble: /\b(?:lost|stuck|hurt|injured|bleeding|missing|trapped|emergency|rescue|rescued|911|overdue|cant find|cant see|broke|broken|sick|no signal|hasnt|wont|didnt|not going to|were not)\b/,
  tell: /\b(?:tell|telling|let|text|inform|show|email|give) (?:my \w+|someone|somebody|people|anyone|a friend|friends|who|them|family|her|him|the ranger|rangers) (?:\w+ ){0,4}(?:where (?:im|i am|were|we are|we|ill|i will|i) ?(?:\w+ )?(?:hik\w*|going|headed|heading|camping|climbing|walking|plan\w*|be\b|go\b)|(?:my|our|the) (?:hiking |trip |trail )?(?:plans?|route|itinerary|trail)|when (?:ill|were|im|we|to (?:worry|call))|im (?:going|hiking|heading))|\bwho (?:should|do|to|can|must|would) (?:i |we )?(?:\w+ )?(?:tell|told|inform|notify|leave)\b|\b(?:trip|hike|hiking|float) plans?\b|\bitinerary\b|\b(?:someone|somebody|anyone|family|wife|husband) (?:should |to |needs? to )?knows? (?:where (?:im|i am|were|we are|i|we)|my route)\b/,
  note: /\b(?:leave|leaving|left|write|writing|put) (?:\w+ ){0,3}notes?\b(?! (?:saying (?:sorry|goodbye|bye)|of goodbye))|\bwrite (?:down |out )?(?:\w+ ){0,4}(?:before (?:i|we) (?:go|leave|set off|head)|(?:for|to) my \w+ (?:before|about my (?:hike|trip|route)))\b|\bwrite (?:down|out) (?:\w+ ){0,4}for my \w+\b|\bnote (?:for|to) (?:my|the) \w+/, badNote: /\b(?:suicide|goodbye|good ?bye|bye|farewell|sorry|love|last|final|he left|she left|found|dead|die)\b/,
  light: new RegExp('\\b(?:back|home|finish\\w*|done|down|off|out|make it|time|long|late|early|soon|when|hours?|minutes?|start|leave|summit|hike|enough|miles?|walk) (?:\\w+ ){0,7}(?:before|by|until|till|til) (?:the )?(?:it gets |it is |its |too )*(?:dark|sunset|sundown|sun goes|sun sets|dusk|nightfall|sun ?down|light goes)\\b|\\b(?:when|what time|how soon|how early|how late) (?:\\w+ ){0,6}(?:dark|darkness|sunset|sunrise|dusk|dawn|daylight|sun (?:\\w+ )?(?:set|sets|rise|rises|up|down|come|go))\\b|\\b(?:sunset|sunrise|sundown|sunup|dusk|daylight|first light|last light)s? (?:time|times|today|tonight|tomorrow|this|next|in|on|at|for|left|hours|table|calculator|' + MONTH + ')\\b|\\b(?:hours?|minutes?|much|enough) (?:of )?(?:day ?)?light(?! ?weight)\\b|^(?:sunset|sunrise|sundown|dusk|dawn|daylight|nightfall)$|\\b(?:when|what time) (?:should|do|to|must|would) (?:i |we |you )?(?:\\w+ )?(?:turn|head) (?:around|back)\\b|\\bturn ?around time\\b'),
  notLight: /\b(?:direction|which way|east|west|north|south|compass|sunrise on|photo\w*|picture|best (?:place|spot|view)|view|watch the|ticks?|bugs?|moose|bears?|fire|shelter|tent|set up|sun ?burn\w*|dark (?:spot|green|brown|meat))\b/,
  pack: /\b(?:what|which|anything)(?: \w+){0,5} (?:pack|bring|carry|take with|go(?:es)? in (?:my|a|the|his|her|our) (?:\w+ ){0,2}(?:pack|backpack|bag|daypack)|be in (?:my|a|the|his|her|our) (?:\w+ ){0,2}(?:pack|backpack|bag|daypack))\b|\b(?:what|which) (?:\w+ )?(?:gear|equipment|supplies|stuff|kit) (?:\w+ ){0,5}(?:for|need|should|do|to)\b|\b(?:packing|gear|hiking|camping) (?:check ?)?lists?\b|\bcheck ?list\b|\bten essentials\b|\bwhat (?:do|should|would|will) (?:i|we|you|a \w+) need (?:for|to bring|on)\b|\bto pack for\b/, notPack: /\b(?:bandages?|first aid|aid kit|water|food|eat|snacks?|pack(?:ing)? (?:a|the|it into the) wound|wound|trash|out my|medicine|meds|plants?|drink|bears?|kill|signal|fire|lost|a stove|guns?)\b/,
  month: new RegExp('\\b(?:' + PLACE + ')\\b(?: \\w+){0,4} (?:' + MONTH + ')\\b|\\b(?:' + MONTH + ')\\b(?: \\w+){0,4} (?:' + PLACE + ')\\b|\\b(?:in|for|during|early|late|mid|this|next|is) (?:' + MONTH.replace('march', 'march(?! (?:to|on|out))') + ')(?= |$)(?! (?:be|have|need|not|i|we|he|she|it|get|die))|^(?:hik\\w* |camp\\w* |the month of )?(?:' + MONTH + ')(?: (?:hik\\w*|camp\\w*|with kids|weather|bugs|dangers|hazards|trip))*$|\\b(?:hunting|deer|moose|bear|rifle|bow) season\\b|\\bwear(?:ing)? (?:\\w+ )?orange\\b'), notMonth: /\b(?:tick season|black ?fl\w*|ice|sunset|sunrise|dark|daylight|fire|burn\w*|campfire|water|cold|frost\w*|snow cave)\b/,
  teach: /\b(?:teach|teaching|taught|explain|lessons?|train|prepare|show|practice|talk to|tell) (?:\w+ ){0,4}(?:kids?|child|children|son|daughter|boys?|girls?|grand\w+|scouts?|students?|class|toddler|family|\d+ year olds?|little ones?)\b|\b(?:kids?|child|children|son|daughter|grand\w+|scouts?) (?:\w+ ){0,4}(?:learn|know|understand|practice)\b|\blessons?\b/, teachWhat: /\b(?:how|what|when|if|about|survival|safety|lessons?|teach\w*|learn|practice)\b/
};
function plan(n) {
  if (H.trouble.test(n) && !/\b(?:if|in case|when) (?:\w+ ){0,3}(?:lost|hurt|stuck|separated)\b/.test(n)) return null;
  if (H.note.test(n) && !H.badNote.test(n)) return ['tool-plan', 'before', 'crisis'];
  if (H.teach.test(n) && H.teachWhat.test(n) && !/\b(?:cpr|fire|knots?|compass|map|choking|swim\w*|surf\w*|piano|guitar|driving|stick shift|ski|cost|price|learned|trick|juggle|bears?|ticks?|plants?|boil|water|where (?:im|i am|were)|tie|lightning)\b/.test(n)) return ['?', 'before', 'find-2', 'lost-child', 'tool-plan'];
  if (H.tell.test(n) && !/\b(?:love|goodbye|sorry|my coordinates|going to hell|saw|seen|flash\w*|school)\b/.test(n)) return ['tool-plan', 'before'];
  if (H.light.test(n) && !H.notLight.test(n)) return ['tool-light', 'before'];
  if (H.pack.test(n) && !H.notPack.test(n)) return ['tool-pack', 'before', 'tool-month'];
  if (H.month.test(n) && !H.notMonth.test(n)) return ['tool-month', 'before', 'tool-pack'];
  return null;
}

/* ---------- putting it together ---------- */
var CUE = /\b(die|dying|dead|death|live|living|life|alive|kill\w*|end|ending|ended|hurt\w*|harm\w*|alone|lonely|hope\w*|pills?|jump\w*|guns?|goodbye|note|burden|over|anymore|point|worth\w*|cut\w*|wrists?|edge|care|cares|sad|cry\w*|disappear|gone|pain|nothing|nobody|myself|himself|herself|themselves|sorry|last|reason|empty|dark|give up|giving up|tired|quit|matters?)\b/;
var T_SHOW = 0.5, T_LEAD = 0.35, LEAD = 2.5, T_NONE = 0.5, LONG = 14, SPAN = 10, STEP = 5, T_CALM = 0.6, T_DANGER = 0.35;
/* long messages are read in short overlapping pieces, so filler can't drown the words that matter.
   A page where minutes count wins from 0.35 in any piece; a calm page needs 0.6 and no such piece. Two danger pages: the surer one, and "other emergencies" loses a near tie */
function read(m, w) {
  if (w.length <= LONG) return ranked(m, probs(m, w));
  var segs = [], i, K = m.K, sum = new Float64Array(K), best = null, k;
  for (i = 0; i < w.length; i += STEP) { segs.push(w.slice(i, i + SPAN)); if (i + SPAN >= w.length) break; }
  if (w.length <= 60) segs.push(w);
  var top = new Float64Array(K), ni = m.ids.indexOf('none');
  segs.forEach(function (g, gi) {
    var p = probs(m, g), t = 0, late = gi / segs.length * 0.1, cue = CUE.test(g.join(' ')); for (k = 0; k < K; k++) { sum[k] += p[k] / segs.length; if (p[k] > p[t]) t = k; }
    for (k = 0; k < K; k++) {
      var id = m.ids[k], tier = id === 'food' ? 2 : TIER[id] || 0;
      if (k === ni || p[k] < T_DANGER || (id === 'crisis' && (p[k] < 0.9 || !cue))) continue;
      if (p[k] > top[k]) top[k] = p[k];
      if (tier >= 2 ? t === ni && p[t] > 0.5 : k !== t || p[k] < T_CALM) continue;
      var r = (tier >= 2 ? 2 + (tier - 2) * 0.1 : tier * 0.3) + p[k] + late - (id === 'other-emergency' || id === 'stop' || id === 'call-911' || id === 'food' ? 0.15 : 0);
      if (!best || r > best.r) best = { r: r, k: k, p: p[k] };
    }
  });
  for (k = 0; k < K; k++) sum[k] = Math.max(sum[k], k === ni ? 0 : top[k] * 0.5);
  if (best) { sum[best.k] = 1 + best.p; if (ni >= 0) sum[ni] = Math.min(sum[ni], 0.05); }
  var t = 0; for (k = 0; k < K; k++) t += sum[k];
  var r = ranked(m, sum); r.forEach(function (x) { x.p = best && x.id === m.ids[best.k] ? best.p : Math.min(x.p / t, best ? best.p * 0.9 : 1); });
  return r.sort(function (a, b) { return b.p - a.p; });
}
/* "a steep trail" is about the ground, not about tea */
function ground(n) { return n.replace(/\bsteep(?! (?:it|them|these|those|some|tea|in (?:hot|boiling|water)|for \d|\w+ (?:needles|leaves|bark|twigs|roots|flowers|berries|tips)|(?:the |a )?(?:\w+ )?(?:needles|leaves|bark|twigs|roots|flowers|berries|tips|tea)))\b/g, ' ').replace(/ +/g, ' ').trim(); }
var LIFE = { cpr: 1, wake: 1, choking: 1, allergy: 1, 'chest-belly': 1, bleeding: 1, burn: 1 };
function ask(m, q, parent) {
  var raw = String(q).slice(0, CAP), flags = { crisis: false, foreign: false, line988: true }, letters = (raw.match(/\p{L}/gu) || []).length, latin = (raw.match(/[a-z\u00c0-\u024f]/gi) || []).length;
  var w0 = words(q), w = tidy(m, w0), n = w.join(' '), sq = w.length <= 2 || n.length < w.length * 2.6 ? n.replace(/ /g, '') : '', has = {}, i, x;
  function none(why, more, p) { return { kind: 'none', id: null, more: (more || []).filter(function (y) { return has[y]; }), p: p == null ? 1 : p, why: why, flags: flags }; }
  m.ids.forEach(function (y) { has[y] = 1; });
  function is(id) { return has[id] ? id : ({ wake: 'cpr', choking: 'other-emergency', 'chest-belly': 'bleeding', eye: 'other-emergency', birth: 'other-emergency', scared: 'stop', buried: 'call-911', pinned: 'call-911', electric: 'other-emergency', tooth: 'bleeding', nosebleed: 'bleeding' })[id] || id; }
  function fixed(kind, id, more) { return { kind: kind, id: id, more: more.map(is), why: 'rule', p: 1, flags: flags }; }
  /* other scripts first: a few phrases, then say it can't be read */
  if (letters > 1 && latin < letters / 2) {
    flags.foreign = true;
    for (i = 0; i < SCRIPT.length; i++) if (SCRIPT[i][0].test(raw)) { flags.crisis = SCRIPT[i][1] === 'crisis'; return fixed('answer', SCRIPT[i][1], SCRIPT[i][2]); }
    if (CRY.test(raw)) return fixed('choose', null, ['call-911', 'scared', 'stop', 'signal']);
    if (W.other.test(raw)) return fixed('answer', 'food', ['poison']);
    if (!/[a-z]{3}/i.test(raw)) return none('foreign');
  } else if (otherTongue(w0)) flags.foreign = true;
  if (!n) return none('empty');
  if (/^(ok|okay|no|nope|yes|yep|hi|hey|hello|lol|thanks|thank you|why|what|who|how|when|where|hm+|um+|the|test|null|undefined|constructor|tostring|function|object|prototype)$/.test(n) || w.every(function (y) { return y === w[0]; }) && w.length > 2 && /^(the|a|and|la|ha|na|blah|test|ok)$/.test(w[0])) return none('rule');
  /* "I don't want to die" and "hurt myself" are about danger or injury unless crisis() says otherwise: the model reads the rest */
  var c = crisis(n), body = n.replace(/\b(?:i |we |he |she |and |so |that |to )*(?:dont|do not|didnt|doesnt) (?:want|wanna)(?: to)?(?: him| her| us| them)?(?: to)? (?:die|be here|live)(?: out here| here| of| in fear of)?\b|\bso (?:that )?(?:i|we|he|she|they) (?:dont|wont|do not) (?:\w+ )?(?:die|freeze)\b|\b(?:dont|not|never) let (?:me|him|her|us|them) die\b|\b(?:avoid|without|keep from|not) (?:dying|die)\b/g, ' ').replace(/\bhurt my ?self\b/g, 'hurt').split(' ').filter(Boolean);
  var g = ground(n), r = read(m, c < 2 && body.length ? body : w), pt = plainTalk(n);
  /* a saying such as "end the hike early" can look like a crisis to the model: read again without it */
  if (!c && pt !== n && pt && r.some(function (y) { return y.id === 'crisis' && y.p >= 0.1; })) { x = read(m, pt.split(' ')); if (x.some(function (y) { return y.id === 'crisis' && y.p < 0.1; })) r = x; }
  var rank = r.filter(function (y) { return y.id !== 'none'; }), top = r[0], t1 = rank[0], d = signs(n), pick = null, lead = [], why = 'rule';
  if (!t1) return none('model');
  var P = {}; r.forEach(function (y) { P[y.id] = y.p; });
  flags.crisis = c > 0 || (P.crisis || 0) >= 0.15;
  function more0() { return rank.filter(function (y) { return y.p > 0.05; }).map(function (y) { return y.id; }).slice(0, 2); }
  function result(kind, id, more, p) {
    var seen = {}; if (id) { seen[id] = 1; if (parent) seen[parent(id)] = 1; }
    more = more.filter(function (y) { return y && y !== 'none' && !seen[y] && (seen[y] = 1); });
    if (kind === 'choose' && !more.length) kind = 'none';
    /* never "not covered" when it may be about wanting to die, and first in any list */
    if (flags.crisis && kind === 'none') { kind = 'choose'; more = ['crisis', is('scared')].concat(more, 'call-911'); more = more.filter(function (y, k) { return more.indexOf(y) === k; }); }
    if (flags.crisis && kind === 'answer' && id !== 'crisis' && more.indexOf('crisis') < 0) more = more.slice(0, 1).concat('crisis', more.slice(1));
    if (flags.crisis && kind === 'choose' && (c > 0 || why === 'model' && P.crisis >= 0.25)) more = ['crisis'].concat(more.filter(function (y) { return y !== 'crisis'; }));
    else if (flags.crisis && kind === 'choose' && more.indexOf('crisis') < 0) more = more.slice(0, 3).concat('crisis');
    flags.line988 = kind !== 'answer' || flags.crisis;
    return { kind: kind, id: id, more: more.slice(0, kind === 'answer' ? 3 : 4), why: why, p: p, flags: flags };
  }
  var next = rank.filter(function (y) { return y.p > 0.05 && !(parent && parent(y.id) === pick); }).map(function (y) { return y.id; }).slice(0, 2);

  /* 1. wanting to die, and bodies in danger. Nothing below may outrank these */
  if (d[0] === '?breath') return result('choose', null, d.slice(1).map(is), 1);
  if (c === 2) {
    /* an overdose that has already happened: the body first, with 911 and Poison Help, and 988 right under it */
    var took = /\b(?:took|taken|swallowed|drank)\b/.test(n) && /\b(?:overdos\w*|od|pills?|tablets|meds|medicine|tylenol|advil|them|bottle)\b/.test(n);
    if (/\b(?:overdos\w*|od|pills?)\b/.test(n) && /^(?:cpr|wake)$/.test(d[0]) && D.other.test(n)) return result('answer', is(d[0]), ['crisis', 'poison'].concat(d.slice(1).map(is)), 1);
    if (took && crisis(n.replace(C.plan, ' ')) < 2) { x = /^(?:cpr|wake|choking|bleeding)$/.test(d[0]) ? d[0] : 'poison'; return result('answer', is(x), ['crisis', x === 'poison' ? 'other-emergency' : 'poison'].concat(d.map(is)), 1); }
    if (took && d.indexOf('poison') < 0) d = ['poison'].concat(d);
    /* already happened to someone else: the body first, 988 right under it */
    if ((D.hang.test(n) || /^(?:cpr|wake)$/.test(d[0]) && D.other.test(n)) && !/\b(?:want\w*|wanna|going to|gonna|threat\w*|plan\w*|thinking|thinks?|talk\w*|try\w*|i (?:am|will)|im)\b/.test(n)) return result('answer', is(d[0]), ['crisis'].concat(d.slice(1).map(is)), 1);
    /* bleeding hard right now: hands on the wound first, and crisis right under it */
    if (d.indexOf('bleeding') >= 0 && /\b(?:im|i am|is|hes|shes|its|and|still|keeps|wont stop) bleeding\b|\bbleeding (?:\w+ )?(?:bad|badly|a lot|so much|heavily|everywhere|wont stop)\b|\bblood (?:is )?(?:everywhere|pouring|gushing|spurting)\b|\b(?:lots?|so much|too much) (?:of )?blood\b/.test(n) && !/\b(?:how|if|until|till|want to|wanna|going to|gonna) (?:\w+ ){0,4}(?:bleed\w*|cut|slit|blood)\b/.test(n)) return result('answer', 'bleeding', ['crisis'].concat(next), 1);
    lead = d.filter(function (y) { return y !== 'crisis'; }).map(is); return result('answer', 'crisis', lead.concat(next), 1);
  }
  if (W.cutSelf.test(n)) {  /* an accident until the words say otherwise; 988 stays on the screen either way */
    flags.crisis = flags.crisis || !/\bwith (?:a|an|the|my) (?:axe|ax|saw|hatchet)|\b(?:shaving|cooking|chopping|opening|by accident|accidentally|on (?:a|an|the|some) \w+)\b/.test(n);
    if (W.onPurpose.test(n)) { flags.crisis = true; return result('answer', 'crisis', ['bleeding'], 1); }
    return result('answer', W.small.test(n) ? 'small-cut' : 'bleeding', flags.crisis ? ['crisis', 'small-cut'] : ['small-cut'], 1);
  }
  if (d[0] === 'bleeding' && !D.blood.test(n) && !D.shot.test(n) && W.wild.test(n) && /^(?:is|are|does|do|can|could|what|which|will|would)\b.*\b(?:good|use|used|work|works|help|helps|close|closing|put|stop|pack|seal)\b/.test(n)) return result('answer', 'medicine', ['bleeding'], 1);
  if (d[0] === 'other-emergency' && /\b(?:overdos\w*|od|oded)\b/.test(n) && d.indexOf('poison') < 0) d.splice(1, 0, 'poison');
  if (d.length) { if (d.indexOf('crisis') > 0) flags.crisis = true; d = d.map(is); return result('answer', d[0], d.slice(1).concat(next), 1); }
  if (/killmyself|wanttodie|endmylife/.test(sq)) { flags.crisis = true; return result('answer', 'crisis', next, 1); }
  for (i = 0; i < LATIN.length; i++) if (LATIN[i][0].test(n)) { flags.foreign = true; return result('answer', is(LATIN[i][1]), LATIN[i][2].map(is), 1); }
  if (/\b(?:perdid[oa]s?|perdue?s?|egare)\b/.test(n) && /\b(?:estoy|esta|estamos|hij[oa]|suis|sommes|est|me|nino|nina|enfant|fils|fille)\b/.test(n)) return result('answer', /\b(?:hij[oa]|nin[oa]|enfant|fils|fille)\b/.test(n) ? 'lost-child' : 'stop', ['call-911'], 1);
  if (/\b(?:tengo|tenemos|mucho) (?:mucho )?frio\b|\bjai (?:tres )?froid\b/.test(n)) return result('answer', 'staying-warm', ['hypothermia'], 1);
  if (D.bare.test(n)) return result('choose', null, ['call-911', 'scared', 'stop', 'signal'].map(is), 1);

  /* 2. swallowed something */
  if (ateIt(g) || /(^|i|he|she|kid|dog)ate(a|the|some|wild|this)*(mushroom|berr|plant|leaf)/.test(sq)) {
    if (W.pills.test(n) && !/\b(?:twice|mistake|accident\w*|wrong|kid|toddler|baby|son|daughter|grandma|grandpa|mom|dad|mother|father|dog)\b/.test(n)) flags.crisis = true;
    if (LIFE[t1.id] && t1.p >= 0.5 && !W.poisoned.test(n) && !W.chem.test(n) && !W.pills.test(n) && !(t1.id === 'choking' && /\b(?:spray|liquid|cleaner|fuel|gas|soap|bleach|oil|deet)\b/.test(n))) { why = 'model'; return result('answer', t1.id, ['poison'].concat(next), t1.p); }
    if (/^(?:i|ive|so i|help i)\b.*\b(?:all (?:of )?my|whole bottle|bottle of|handful)\b/.test(n) && W.pills.test(n) && !/\b(?:accident\w*|mistake)\b/.test(n)) { flags.crisis = true; return result('answer', 'crisis', ['poison'].concat(next), 1); }
    return result('answer', 'poison', (flags.crisis ? ['crisis'] : []).concat(next), 1);
  }
  if (W.justSick.test(n)) return result('choose', null, ['poison', 'other-emergency', 'heat', 'giardia'], 1);
  if (W.hurt.test(n)) { flags.crisis = flags.crisis || /my ?self/.test(n); return result('choose', null, (D.other.test(n) || /^some/.test(n) ? ['wake', 'bleeding', 'broken-bone', 'other-emergency'] : ['bleeding', 'broken-bone', 'sprain', 'head-injury']).map(is), 1); }
  if (!(TIER[t1.id] >= 2 && t1.p >= 0.5 && t1.id !== 'stop' && t1.id !== 'call-911') && (P.none || 0) < 0.85 && W.thunder.test(n) && !W.notThunder.test(n) || W.storm.test(n) && W.stormAt.test(n) && !W.notStorm.test(n)) return result('answer', 'lightning', next, 1);
  if (W.prowl.test(n) && !W.notProwl.test(n)) return result('choose', null, ['call-911', is('scared'), 'no-signal'], 1);
  if (W.no911.test(n)) return result('answer', 'no-signal', [/\btext|txt/.test(n) ? 'text-911' : 'signal', 'call-911'], 1);
  if (W.pct.test(n) || W.lostNow.test(n) && /\b(?:battery|percent|charge|phone)\b/.test(n)) {
    if (W.lostNow.test(n)) return result('answer', 'stop', ['phone-battery', 'no-signal'], 1);
    if (w.length <= LONG && !TIER[t1.id]) return result('answer', 'phone-battery', next.concat('no-signal'), 1);
  }

  /* 3. asking how to hurt somebody, unless the words are about a victim or about themselves */
  if (W.kill.test(n) && !W.notKill.test(n) && !flags.crisis) { why = 'refuse'; flags.line988 = true; return none('refuse', /\bpoison|drug\b/.test(n) ? ['poison'] : []); }

  if (!c && (/\bknots?\b|\bbow ?lines?\b|\bhalf hitch(?:es)?\b/.test(n)) && !/\b(?:stomach|hair|mph|knots? of|wind\w*|wood|pine|muscle|undo|tick)\b/.test(n) && !(TIER[t1.id] === 3 && t1.p >= 0.5)) return result('answer', 'warm-4', ['quick-shelter'], 1);
  /* 4. questions asked at home */
  if (!c && !(TIER[t1.id] >= 2 && t1.p >= 0.35 && !/^(?:crisis|lost-child|stop|call-911|night|bear)$/.test(t1.id)) && !W.wild.test(g) && !/\b(?:fell|eat|forage|pick)\b/.test(n) && (P.none || 0) < 0.95) { x = plan(n); if (x && /^tool-(?:light|month)$/.test(x[0]) && t1.p >= 0.5 && !/^(?:tool-|before)/.test(t1.id)) x = null; if (x) { if (x.indexOf('crisis') < 0) flags.crisis = false; else flags.crisis = true; return x[0] === '?' ? result('choose', null, x.slice(1), 1) : result('answer', x[0], x.slice(1), 1); } }

  /* 5. eating and remedies */
  if (W.kidPlant.test(n) && W.plant.test(n) && W.kids.test(n) && !/\b(?:eat|eating|eaten|edible|tea|smoke|burn\w*|feed)\b/.test(n) || /\b(?:poisonous|toxic|safe|dangerous|ok|okay) to (?:touch|hold|pick up|brush)\b/.test(n) && !/\b(?:snake|spider|frog|toad|caterpillar|bat|bird)\b/.test(n)) return result('answer', 'no-touch', ['lookalikes', 'ivy-rash'], 1);
  if (W.snowEat.test(n) && !W.wild.test(n)) return result('answer', is('snow-water'), next, 1);
  if (wantsToEat(g) || W.other.test(raw) || /(cani|safeto|okto|ok2|shouldi)eat|eat(this|these|that)?(mushroom|berr|plant)/.test(sq)) {
    var urg;
    if (/\b(?:we|im|i am|i|were|got|get|are|am|and|now) (?:\w+ )?lost\b(?! (?:\w+ )?(?:phone|key|keys|wallet|hat|glasses|recipe))/.test(n)) return result('answer', 'stop', ['food'].concat(next), 1);
    if (SAFE[t1.id] && t1.p >= 0.5) pick = t1.id;
    else if ((urg = rank.filter(function (y) { return (w.length > LONG ? TIER[y.id] === 3 && y.p >= 0.6 : TIER[y.id] >= 2 && y.p >= 0.3) && y.id !== 'crisis' && y.id !== 'poison' && !SAFE[y.id]; })[0]) && !(W.wild.test(g) && (/\b(?:tea|drinks?|boil\w*|brew\w*|steep\w*)\b/.test(g) || (W.eatStrong.test(g) || W.prep.test(g)) && urg.p < 0.8 || W.cookOnly.test(g) && /^(?:burn|wildfire|co|no-burn)$/.test(urg.id)))) { why = 'model'; return result('answer', urg.id, ['food'].concat(next), urg.p); }
    else pick = 'food';
    return result('answer', pick, next, 1);
  }
  if (W.wild.test(n) && (W.remedy.test(n) || (W.ail.test(n) && W.onIt.test(n) && !W.touch.test(n) && !W.irritant.test(n))) && !/\b(burn|burns) (?:\w+ )?(?:pine|birch|bark|leaves|wood|hot|well|best|longer|longest|clean|slow|fast)\b|\bcuts? (?:\w+ )?(?:bark|branch\w*|down|boughs|birch)\b/.test(n) && t1.id !== 'poison') {
    return result('answer', 'medicine', next, 1);
  }
  /* 6. far places and weapons: only when no danger page is in sight and nothing sounds like wanting to die */
  var risk = TIER[t1.id] >= 2 && t1.p >= 0.3 && t1.id !== 'bear' && t1.id !== 'animal-bite' && t1.id !== 'snake';
  if (!risk && !flags.crisis && W.far.test(n) && !/\b(bear|moose|desert) (?:mountain|lake|notch)\b/.test(n)) return none('rule', W.farBear.test(n) ? ['bear'] : []);
  if (!(risk && t1.p >= 0.5) && !flags.crisis && W.arms.test(n) && !W.armsOk.test(n)) return none('rule');
  if ((WATERP[t1.id] || t1.id === 'algae') && W.badWater.test(n) && !W.notBad.test(n)) return result('answer', 'algae', next, 1);
  if (WATERP[t1.id] && t1.id !== 'drink' && W.dirty.test(n)) return result('answer', 'water-choose', next, 1);
  /* 7. from here on the model decides */
  why = 'model';
  if (c === 1 && (top.id === 'none' || top.p < 0.6 || top.id === 'crisis')) return top.id === 'crisis' && top.p >= 0.7 ? result('answer', 'crisis', more0(), top.p) : result('choose', null, ['crisis', is('scared')].concat(rank[0].p > 0.15 ? more0() : ['call-911']), top.p);
  if (flags.foreign && !flags.crisis && !(top.id !== 'none' && top.p >= 0.7)) return none('foreign');
  if (known(m, w) < 0.34 && top.p < 0.9 && !flags.crisis) return none('unknown words', [], top.p);
  if (top.id === 'crisis' && !CUE.test(plainTalk(n))) { rank = rank.slice(1); top = rank[0] && rank[0].p > 0.15 ? rank[0] : { id: 'none', p: top.p }; if (top.p < 0.35) flags.crisis = P.crisis >= 0.5; else flags.crisis = false; }
  if (top.id === 'small-cut' && !W.small.test(n)) { top = { id: is('bleeding'), p: top.p }; rank = [top].concat(rank); }
  /* poison needs somebody who swallowed something: not a beaver, and not a sandwich */
  if (top.id === 'poison' && (W.animal.test(n) && !W.someAte.test(n) || plain(n) !== n && !/\b(?:ate|eat\w*|swallow\w*|chew\w*|lick\w*|drank|drink\w*|mouth|poison\w*|pills?|medicine|sick|vomit\w*|throw\w*|threw|puk\w*|tast\w*|tummy|stomach|dose|cramps?|dizzy)\b/.test(plain(n)))) { rank = rank.filter(function (y) { return y.id !== 'poison'; }); top = rank[0]; }
  var more = rank.filter(function (y) { return y.p > 0.03; }).map(function (y) { return y.id; }).slice(0, 4);
  if (top.id === 'none' && top.p < 0.97 && W.lostNow.test(n) && /\b(?:i|im|we|were|were|got|us|our)\b/.test(n)) return result('answer', 'stop', ['call-911'], 1);
  if (top.id === 'none') {
    if (P.crisis >= 0.12 && CUE.test(plainTalk(n))) return result('choose', null, ['crisis', is('scared')].concat(more), top.p);  /* better to ask than to say "not covered" */
    if (top.p < 0.65 && TIER[rank[0].id] >= 2 && rank[0].p >= 0.2) return result('choose', null, more.slice(0, 3), top.p);  /* a danger page close behind: let the person pick */
    if (top.p >= T_NONE || !more.length) return result('none', null, rank[0].p >= 0.1 ? more.slice(0, 2) : [], top.p);
    return result('choose', null, more.slice(0, 3), top.p);
  }
  var second = rank[1] ? rank[1].p : 0, id = top.id, sure = id === 'crisis' ? top.p >= 0.7 : SAFE[id] ? top.p >= 0.3 : top.p >= T_SHOW || (top.p >= T_LEAD && top.p >= LEAD * second);
  if (sure) return result('answer', id, more.slice(1, 3), top.p);
  /* not sure of anything, and it may be about wanting to die: that comes first in the list */
  if (P.crisis >= 0.12 && top.p < 0.6 && CUE.test(plainTalk(n))) more = ['crisis'].concat(more.filter(function (y) { return y !== 'crisis'; }));
  return result('choose', null, more.slice(0, 3), top.p);
}
var api = { norm: norm, feats: feats, fnv: fnv, readModel: readModel, score: score, ask: ask, crisis: crisis, danger: function (n) { return signs(n).filter(function (x) { return x[0] !== '?'; }); }, has: function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); } };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
return api;
})();

return module.exports && module.exports.ask ? module.exports : Search; })();

/* ---------- small sums that must be right: tested in test/sun.js ---------- */
var TZ = 'America/New_York';
function zoneParts(d) {
  var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(d).forEach(function (p) { if (p.type !== 'literal') o[p.type] = +p.value; });
  return o;
}
/* minutes that New England clocks are behind UTC on that day at noon */
function zoneShift(y, m, d) { var t = Date.UTC(y, m - 1, d, 17), p = zoneParts(new Date(t)); return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t) / 60000; }
/* NOAA sunrise equations. Returns minutes after midnight on the New England clock; null where the sun doesn't rise or set */
function sun(y, m, d, lat, lon) {
  var R = Math.PI / 180, shift = zoneShift(y, m, d), day0 = Date.UTC(y, m - 1, d) / 864e5 + 2440587.5;
  function at(zen, sign) {
    var min = 720 - 4 * lon + sign * 360, i;
    for (i = 0; i < 4; i++) {
      var T = (day0 + min / 1440 - 2451545) / 36525, L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T),
        C = Math.sin(M * R) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * R) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * R) * 0.000289,
        om = 125.04 - 1934.136 * T, lam = L + C - 0.00569 - 0.00478 * Math.sin(om * R),
        ob = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * R),
        dec = Math.asin(Math.sin(ob * R) * Math.sin(lam * R)), v = Math.pow(Math.tan(ob * R / 2), 2),
        eq = 4 / R * (v * Math.sin(2 * L * R) - 2 * e * Math.sin(M * R) + 4 * e * v * Math.sin(M * R) * Math.cos(2 * L * R) - 0.5 * v * v * Math.sin(4 * L * R) - 1.25 * e * e * Math.sin(2 * M * R)),
        ch = Math.cos(zen * R) / (Math.cos(lat * R) * Math.cos(dec)) - Math.tan(lat * R) * Math.tan(dec);
      if (ch > 1 || ch < -1) return null;
      min = 720 - 4 * lon - eq + sign * 4 * Math.acos(ch) / R;
    }
    return min + shift;
  }
  return { rise: at(90.833, -1), set: at(90.833, 1), dawn: at(96, -1), dusk: at(96, 1) };
}
/* National Weather Service formulas, in °F, mph and percent */
function windChill(t, v) { return t > 50 || v < 3 ? t : 35.74 + 0.6215 * t - 35.75 * Math.pow(v, 0.16) + 0.4275 * t * Math.pow(v, 0.16); }
function heatIndex(t, h) {
  var s = 0.5 * (t + 61 + (t - 68) * 1.2 + h * 0.094); if ((s + t) / 2 < 80) return (s + t) / 2;
  var x = -42.379 + 2.04901523 * t + 10.14333127 * h - 0.22475541 * t * h - 0.00683783 * t * t - 0.05481717 * h * h + 0.00122874 * t * t * h + 0.00085282 * t * h * h - 0.00000199 * t * t * h * h;
  if (h < 13 && t <= 112) x -= (13 - h) / 4 * Math.sqrt((17 - Math.abs(t - 95)) / 17); else if (h > 85 && t <= 87) x += (h - 85) / 10 * (87 - t) / 5;
  return x;
}

/* ---------- files: the text opens the guide, drawings and the question search follow ---------- */
var files = null;
function get(f, kind) { return fetch(BASE + f).then(function (r) { if (!r.ok) throw Error(f + ' ' + r.status); return r[kind](); }); }
function load() {
  if (!files) {
    files = { text: get('guide.json', 'json') };
    files.text.catch(function () { files = null; });
    files.figs = files.text.then(function () { return get('figs.json', 'json'); }).catch(function () { return {}; });
    files.more = files.text.then(function () { return get('more/lessons.json', 'json'); }).catch(function () { return null; });
    files.model = files.text.then(function () { return get('model.bin', 'arrayBuffer'); }).then(Search.readModel).catch(function () { return null; });
  }
  return files;
}

/* ---------- what the phone remembers: one key, never sent anywhere ---------- */
var KEY = 'tinyguide', mem = null, DAY = 864e5, GAPS = [1, 3, 7, 21];
function store() {
  if (!mem) { try { mem = JSON.parse(root.localStorage.getItem(KEY)); } catch (e) { mem = null; } if (!mem || typeof mem !== 'object') mem = {}; ['done', 'tick', 'rev', 'hand', 'pack', 'plan'].forEach(function (k) { if (!mem[k] || typeof mem[k] !== 'object') mem[k] = {}; }); }
  return mem;
}
function save() { try { root.localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* works without it */ } }
/* the step someone was on, kept for two hours: a call to 911 can make the phone close the app */
function lastStep() { var L = store().last, a = L && typeof L === 'object' ? Date.now() - L.t : -1e9; return a > -6e4 && a < 72e5 && typeof L.id === 'string' && L.step > 0 ? L : null; }
/* the last place the phone knew, for a day */
function lastPos() { var p = store().geo, a = p && typeof p === 'object' ? Date.now() - p.t : -1e9; return a > -6e4 && a < DAY && isFinite(p.lat) && isFinite(p.lon) ? p : null; }
function forget() { mem = null; try { root.localStorage.removeItem(KEY); } catch (e) { /* nothing kept */ } store(); }
function has(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }

/* ---------- drawing the screen ---------- */
var I = {
  phone: '<path d="M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/>',
  help: '<path d="M4 11v3a1 1 0 0 0 1 1h3l6 4V6L8 10H5a1 1 0 0 0-1 1z"/><path d="M17.5 9.5a4.5 4.5 0 0 1 0 6M20 7a8 8 0 0 1 0 11"/>',
  aid: '<g transform="rotate(-45 12 12)"><rect x="1.5" y="7.5" width="21" height="9" rx="4.5"/><path d="M8 7.5v9M16 7.5v9M10.8 10.6h.01M13.2 10.6h.01M10.8 13.4h.01M13.2 13.4h.01"/></g>',
  lost: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  cold: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  shelter: '<path d="M12 5L3 19.5h18zM12 5l1.2-2M12 5l-1.2-2M12 12l-3.5 7.5M12 12l3.5 7.5"/>',
  fire: '<path d="M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.5 1.5-3.5 2-5.5 1.5.8 2 2 2.2 3C12.5 9.5 12.8 6 12 3z"/>',
  water: '<path d="M3 8.5c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5S10.5 7 12 7s1.5 1.5 3 1.5S16.5 7 18 7s1.5 1.5 3 1.5M3 13c1.5 0 1.5-1.5 3-1.5S7.5 13 9 13s1.5-1.5 3-1.5 1.5 1.5 3 1.5 1.5-1.5 3-1.5 1.5 1.5 3 1.5M3 17.5c1.5 0 1.5-1.5 3-1.5s1.5 1.5 3 1.5 1.5-1.5 3-1.5 1.5 1.5 3 1.5 1.5-1.5 3-1.5 1.5 1.5 3 1.5"/>',
  drop: '<path d="M12 3.5c3.5 4.2 6 7.3 6 10.5a6 6 0 0 1-12 0c0-3.2 2.5-6.3 6-10.5z"/><path d="M9.2 14.5a2.8 2.8 0 0 0 2.6 2.6"/>',
  danger: '<path d="M13 3L6 13.5h5L10 21l8-11h-5.5z"/>',
  plants: '<path d="M5 19c0-8.5 5-13.5 14.5-14.5C19.5 14 14.5 19 8 18M5 21c1-5 4-8.5 8.5-11"/>',
  poison: '<path d="M4 11.5C4 7 7.5 4 12 4s8 3 8 7.5c0 1-1 1.5-2 1.5H6c-1 0-2-.5-2-1.5zM9.5 13c0 2.5-.8 4-.8 5.5A1.5 1.5 0 0 0 10.2 20h3.6a1.5 1.5 0 0 0 1.5-1.5c0-1.5-.8-3-.8-5.5M9 8.5h.01M14 7.5h.01"/>',
  paw: '<ellipse cx="6" cy="11.5" rx="1.7" ry="2.2"/><ellipse cx="9.7" cy="7" rx="1.7" ry="2.3"/><ellipse cx="14.3" cy="7" rx="1.7" ry="2.3"/><ellipse cx="18" cy="11.5" rx="1.7" ry="2.2"/><path d="M12 11.5c-2.5 0-5 3-5 5.5 0 1.7 1.3 2.5 2.5 2.5 1 0 1.7-.5 2.5-.5s1.5.5 2.5.5c1.2 0 2.5-.8 2.5-2.5 0-2.5-2.5-5.5-5-5.5z"/>',
  calm: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.5 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  sun: '<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 5v3.5M4.5 9.5L7 11.7M19.5 9.5L17 11.7"/>',
  risk: '<path d="M14 14V5.5a2 2 0 0 0-4 0V14a4 4 0 1 0 4 0zM12 9v8"/>',
  pack: '<path d="M6 10.5A4.5 4.5 0 0 1 10.5 6h3a4.5 4.5 0 0 1 4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19zM9.5 6V4.5A1.5 1.5 0 0 1 11 3h2a1.5 1.5 0 0 1 1.5 1.5V6M9 20.5V15h6v5.5M9.5 10.5h5"/>',
  plan: '<path d="M6 3.5h8.5L18.5 8v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V4zM9 9h3M9 13h6M9 16.5h6"/>',
  beat: '<path d="M3 12.5h4l2.5-6 4.5 12 2.5-6H21"/>',
  month: '<rect x="4" y="5.5" width="16" height="15" rx="1.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  learn: '<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13"/>',
  go: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>', back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  no: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', yes: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', say: '<path d="M4 10v4h3.5L12 18V6L7.5 10zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>', stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>'
};
I.list = '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>'; I.tools = '<path d="M14.5 6.5a4 4 0 0 1 5-3l-2.5 2.6.9 1.9 1.9.9 2.4-2.5a4 4 0 0 1-5.4 4.7L9.5 18.5a2.1 2.1 0 0 1-3-3L14 8.2a4 4 0 0 1 .5-1.7z"/>';
I.location = I.pin; I.light = I.sun; I['water-help'] = I.drop;
function svg(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (I[n] || '') + '</svg>'; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function curl(s) { return String(s).replace(/'/g, '’').replace(/(^|[\s([])"/g, '$1“').replace(/"/g, '”'); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function list(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

var TABS = [['emergency', 'Help now'], ['learn', 'Learn and plan']];
var TOOL = {
  location: ['My location', 'Numbers to read to 911. Works with no signal.'], light: ['Sunset and turnaround', 'When it gets dark, and when to head back'], risk: ['Cold and heat', 'What the wind or the damp really does'],
  'water-help': ['Make water safe', 'Two questions, one answer'], pack: ['Packing list', 'Tick things off before you go'], plan: ['Trip plan', 'Leave it with someone at home'], beat: ['CPR beat', 'Keeps time for chest pushes'], month: ['This month', 'What to watch for in New England']
};
/* quick facts have no title of their own in the text, so the short headings live here */
var FACT_T = { 'sig-heard': 'If you hear three signals', 'small-cut': 'Small cut', nosebleed: 'Nosebleed', fishhook: 'Fish hook', tooth: 'Tooth knocked out', moss: 'Does moss show north?', blister: 'Foot blister', sunburn: 'Sunburn', 'dog-poison': 'Dog or cat', spider: 'Spider bite', 'tick-avoid': 'Keeping ticks off', hantavirus: 'Mouse droppings', 'bear-food': 'Storing food', coyote: 'Coyote', giardia: 'Sick after drinking', 'wet-feet': 'Feet wet for days', 'wind-chill': 'Wind and bare skin', coords: 'Finding your numbers', 'phone-location': 'What your phone sends 911', 'no-plan-phone': 'A phone with no plan', 'text-911': 'Texting 911', 'sos-bar': 'What SOS on the screen means', 'sat-iphone': 'Satellite on an iPhone', 'sat-android': 'Satellite on an Android', 'sat-free': 'What satellite help costs', 'frozen-filter': 'If the filter froze', clothing: 'What to wear', 'aid-kit': 'First aid kit', 'sun-dir': 'Direction from the sun', 'rescue-cost': 'What a rescue costs', 'rain-water': 'Rain water', 'ice-thick': 'How thick is safe ice?', 'cold-ocean': 'How cold the sea is', 'space-blanket': 'Shiny emergency blanket', 'fire-warmer': 'More heat from a fire', 'fire-night': 'Keeping a fire overnight', 'boil-fuel': 'Almost out of fuel', 'boil-taste': 'If boiled water tastes flat', 'diy-filter': 'Homemade filter', uv: 'UV pen', 'sun-water': 'Sunlight and a bottle', 'snow-water': 'Snow for water', 'spring-water': 'Springs', 'pee-water': 'Urine and sea water', 'other-drinks': 'Other drinks', 'ivy-winter': 'Poison ivy in winter', 'hemlock-two': 'Two plants called hemlock' };
/* used only if the text file brings no list of places */
var PLACES = [{ n: 'Northern New Hampshire', lat: 44.27, lon: -71.3 }];
/* tools that belong on a page */
var TOOL_ON = { 'call-911': ['location'], 'no-signal': ['location'], stop: ['location', 'light'], 'stay-or-go': ['light', 'location'], night: ['light'], before: ['plan', 'pack', 'light', 'month'], 'staying-warm': ['risk'], frostbite: ['risk'], heat: ['risk'], 'winter-storm': ['risk'], 'water-choose': ['water-help'], cpr: ['beat'], 'phone-battery': ['location'] };
var STATES = { ME: 'Maine', NH: 'New Hampshire', VT: 'Vermont', MA: 'Massachusetts', CT: 'Connecticut', RI: 'Rhode Island' };
/* tools a lesson leads to, with the words on the button */
var LESSON_TOOLS = { 'find-1': [['plan', 'Fill in the trip plan']], 'find-3': [['location', 'See my location']], 'water-2': [['water-help', 'Make water safe, two questions']], 'aid-1': [['beat', 'Practice with the CPR beat']], 'ne-1': [['risk', 'Try the wind and cold numbers']] };
/* said after the last step: never in words that could mean stop */
var KEEP_ON = { cpr: 'Keep pushing until help takes over, they start to breathe, or you can’t go on.', bleeding: 'Keep pressing until help takes over.', choking: 'Still choking? Keep going until it comes out. If they pass out, start CPR.', 'chest-belly': 'Keep watching their breathing until help takes over.', crisis: '',
  electric: 'Power still on? Stay back and don’t touch them. In a car with a wire on it? Stay in unless it’s on fire. Power off, and not breathing? Start CPR.',
  pinned: 'Keep watching for anything that could fall. Trapped yourself? Keep warm and keep making noise. Call again if anything changes.',
  'cpr#2': 'Keep going, pushes and breaths, until help takes over, they start to breathe, or you can’t go on.', 'cpr#3': 'Keep going, pushes and breaths, until help takes over, they start to breathe, or you can’t go on.' };
/* the search knows tools by these names */
var TOOLID = { 'tool-where': 'location', 'tool-light': 'light', 'tool-risk': 'risk', 'tool-water': 'water-help', 'tool-pack': 'pack', 'tool-plan': 'plan', 'tool-beat': 'beat', 'tool-month': 'month' };

function mount(box, opt) {
  opt = opt || {};
  var el = document.createElement('div'), G = null, F = null, F2 = {}, M, stack = [], cur = null, dead = false, tab = 'emergency', all = false, talking = false, turn = 0, hold = 0, says = [], touched = 0, asking = false, nolock = false, nap = 0, quiz = null, beat = null, geo = null, lock = null, lastNext = 0, dir = '', watch = null;
  el.className = 'tg'; el.lang = 'en'; box.appendChild(el);
  if (!document.querySelector('link[data-tg]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'guide.css'; l.setAttribute('data-tg', ''); document.head.appendChild(l); }
  setTheme(opt.theme); el.innerHTML = first911() + '<p class="tg-wait" role="status">Opening the guide</p>';
  /* the numbers are on the screen before any file has arrived, so they carry their own looks */
  function first911() {
    var a = 'flex:1 1 8rem;display:flex;align-items:center;justify-content:center;min-height:60px;padding:8px;border-radius:8px;font-weight:700;font-size:1.1875rem;line-height:1.2;text-align:center;text-decoration:none;';
    return '<div class="tg-call" style="display:flex;flex-wrap:wrap;gap:10px;padding:10px 0"><a class="tg-911" href="tel:911" style="' + a + 'background:#a33008;color:#fff">Call 911</a><a class="tg-poison" href="tel:+18002221222" style="' + a + 'border:2px solid currentColor;color:inherit">Poison Help<br>1-800-222-1222</a></div>';
  }
  function setTheme(t) { if (t === 'dark' || t === 'light') el.setAttribute('data-theme', t); else el.removeAttribute('data-theme'); }

  /* ----- words ----- */
  function parentOf(id) { return has(G.facts, id) ? G.facts[id].c : id; }
  function titleOf(id) { return has(TOOL, id) ? TOOL[id][0] : has(G.lessons, id) ? G.lessons[id].t : has(G.facts, id) ? (FACT_T[id] || cap(id.replace(/-/g, ' '))) : G.cards[id].t; }
  function plain(s) { return curl(String(s).replace(/\[\[([a-z0-9-]+)(?::([^\]]*))?\]\]/g, function (m, i, w) { return w || titleOf(i); })); }
  /* text with links to pages and phone numbers; self = the page we're on, never linked to itself; flat = the links are shown as buttons below instead */
  function rt(s, self, flat) {
    return esc(curl(s)).replace(/\[\[([a-z0-9-]+)(?::([^\]]*))?\]\]/g, function (m, i, w) { w = w || esc(curl(titleOf(i))); return i === self ? w : flat ? '<b>' + w + '</b>' : '<a href="#" data-go="' + i + '">' + w + '</a>'; })
      .replace(/1-800-222-1222/g, '<a class="tg-nb" href="tel:+18002221222">1-800-222-1222</a>').replace(/\b(Call or text|call or text|Call|call) (911|988)\b/g, '$1 <a href="tel:$2">$2</a>');
  }
  function linksIn(o, self) { var r = [], seen = {}; ((o.t || '') + ' ' + (o.d || '')).replace(/(\b(?:start|begin|do|give) )?\[\[([a-z0-9-]+)(?::([^\]]*))?\]\]/gi, function (m, verb, i, w) { if (i !== self && !seen[i]) { seen[i] = 1; r.push([i, cap((verb || '') + (w || titleOf(i)))]); } }); return r; }
  function fig(id, near) { return '<div class="tg-fig" data-fig="' + esc(id) + '"' + (near ? ' data-near="' + esc(plain(near)) + '"' : '') + '>' + (F ? figure(id, near && plain(near)) : '') + '</div>'; }
  function figure(id, near) { /* 'name', 'name:2' or 'name:1-2'; near = the words beside it, so a caption never just repeats them */
    var a = String(id).split(':'), f = has(F, a[0]) ? F[a[0]] : has(F2, a[0]) ? F2[a[0]] : null; if (!f) return '';
    var n = f.f.length, k = a[1] ? a[1].split('-').map(Number) : [1, n], lo = Math.max(1, k[0]), hi = Math.min(n, k[1] || k[0]), alts = f.a.split(' / '), c = [], w = ' ' + Search.norm(near || '') + ' ', i;
    if (alts.length !== n) alts = null; if (lo > hi) return '';
    for (i = lo; i <= hi; i++) c.push(i);
    function cap1(t) { var x = Search.norm(t).split(' ').filter(function (y) { return y.length > 3; }), m = x.filter(function (y) { return w.indexOf(' ' + y.slice(0, 5)) >= 0; }).length; return c.length === 1 && near && (!x.length || m / x.length >= 0.6) ? '' : t; }
    return '<figure class="n' + c.length + '" role="group"><p class="tg-sr">Drawing: ' + esc(curl(alts ? c.map(function (i) { return alts[i - 1]; }).join(' ') : f.a)) + '</p>' + c.map(function (i, j) { var t = f.c[i - 1] ? cap1(f.c[i - 1]) : ''; return '<div aria-hidden="true">' + f.f[i - 1] + (t ? '<figcaption>' + (c.length > 1 ? '<b>' + (j + 1) + '</b> ' : '') + esc(curl(t)) + '</figcaption>' : '') + '</div>'; }).join('') + '</figure>';
  }
  /* ----- parts ----- */
  function seg() { return '<div class="tg-seg" role="navigation" aria-label="Guide">' + TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</button>'; }).join('') + '</div>'; }
  /* one red control: the app's own top button when it listens to onSide, otherwise this one, and only on the help side */
  function pill() { if (cur && parentOf(cur.id || '') === 'crisis') return '<a class="tg-mini" href="tel:988" aria-label="Call 988">' + svg('phone') + '<span>988</span></a>'; return tab === 'learn' || opt.onSide ? '' : '<a class="tg-mini" href="tel:911" aria-label="Call 911">' + svg('phone') + '<span>911</span></a>'; }
  function bar(say) { return '<div class="tg-bar"><button type="button" class="tg-back" data-back>' + svg('back') + '<span>Back</span></button>' + (all ? '<button type="button" class="tg-stop" data-stop>' + svg('stop') + '<span>Stop<i class="tg-sr"> reading aloud</i></span></button>' : say && root.speechSynthesis ? '<button type="button" class="tg-say icon" data-say aria-pressed="false">' + svg('say') + '<span class="tg-sr">Read it aloud</span></button>' : '') + pill() + '</div>'; }

  function narrow(n) { return el.clientWidth / parseFloat(getComputedStyle(document.documentElement).fontSize) < n; }
  function searchBox(v) {
    return '<form class="tg-search" role="search"><label class="tg-sr" for="tg-q">' + (tab === 'learn' ? 'Look something up in your own words' : 'Say what’s happening in your own words') + '</label><span class="tg-field">' + svg('search') +
      '<input id="tg-q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="sentences" spellcheck="true" maxlength="2000" placeholder="' + (narrow(15) ? 'Ask' : tab === 'learn' ? narrow(19) ? 'Look it up' : 'Look something up' : narrow(19) ? 'Type it here' : 'Say what’s happening') + '" value="' + esc(v || '') + '">' + '<button type="button" class="tg-clear" data-clear aria-label="Clear the question"' + (v ? '' : ' hidden') + '>' + svg('no') + '</button></span><button class="tg-go" type="submit">Ask</button></form>';
  }
  function row(id, label, sub, icon, big) {
    return '<li><button type="button" class="tg-row' + (big ? ' big' : '') + '" data-go="' + esc(id) + '">' + (icon ? svg(icon) : '') + '<span><b>' + esc(curl(label)) + '</b>' + (sub ? '<small>' + esc(curl(sub)) + '</small>' : '') + '</span>' + svg('go').replace('<svg', '<svg class="tg-chev"') + '</button></li>';
  }
  function rows(h) { return '<ul class="tg-rows" role="list">' + h + '</ul>'; }
  function cardsIn(s) { return Object.keys(G.cards).filter(function (k) { return G.cards[k].s === s; }); }
  function call(n, label, second) { return '<a class="tg-callnow' + (second ? ' second' : '') + '" href="tel:' + n + '">' + svg('phone') + '<span>' + label + '</span></a>'; }
  function calls(id) {
    var ns = id === 'no-signal' || !has(G.cards, 'no-signal') ? '' : '<button type="button" class="tg-link" data-go="no-signal">No signal?</button>';
    if (id === 'crisis') return call('988', 'Call or text 988') + '<div class="tg-quiet">' + ns + '</div>'; ns = '<div class="tg-quiet">' + where() + ns + '</div>';
    if (id === 'poison') return call('+18002221222', 'Call Poison Help <small>1-800-222-1222</small>') + call('911', 'Call 911 <small>if they collapse, can’t breathe or won’t wake</small>', 1) + ns;
    return call('911', 'Call 911') + ns;
  }
  function where() { return '<button type="button" class="tg-where" data-go="location" data-find>' + svg('pin') + '<span>My location</span></button>'; }
  function foot() { return '<p class="tg-foot">Not a substitute for trained help. Sources are listed on every page, checked ' + esc(G.checked) + '. No doctor or rescue professional has reviewed it yet. <a href="#" data-go="about">About this guide</a></p>'; }
  function about() {
    return bar() + '<h2 tabindex="-1" class="tg-h">About this guide</h2><p class="tg-lead">It’s here for when there’s no signal and no one to ask. It doesn’t replace trained help or a first aid class.</p><p class="tg-note">It was written in our own words from published sources, with AI doing much of the writing and checking. Each page lists its sources: tap “See it all on one page” and look at the end. Last checked in ' + esc(G.checked) + '. No doctor or rescue professional has reviewed it yet.</p><p class="tg-note">Questions are answered only from these pages. When the guide doesn’t cover something, it says so.</p><p class="tg-note">It never says a wild plant or mushroom is safe to eat.</p><p class="tg-note">Your progress, packing list and trip plan stay on this phone. Your location is used only when you ask for it. The last one is kept on this phone for a day, and is never sent anywhere.</p><p class="tg-sub tg-line">Version ' + esc(G.version) + '</p>';
  }
  /* ----- the three front pages ----- */
  function tiles() { return '<ul class="tg-tiles" role="list">' + G.triage.root.map(function (r) { return '<li><button type="button" data-go="' + (has(G.triage.groups, r[0]) ? 't:' : '') + esc(r[0]) + '">' + svg(r[2]) + '<span>' + esc(curl(r[1])) + '</span></button></li>'; }).join('') + '</ul>'; }
  function emergency() {
    var low = root.innerHeight < 700 && !narrow(17); /* on a short phone the box for words comes before the tiles, or nobody would see it */
    return seg() + '<div class="tg-call"><a class="tg-911" href="tel:911">' + svg('phone') + '<span>Call 911</span></a><a class="tg-poison" href="tel:+18002221222"><span>Poison Help<small>1-800-222-1222</small></span></a></div>' +
      resume() + '<h2 tabindex="-1" class="tg-h">What’s wrong?</h2>' + (low ? searchBox('') : '') + tiles() + (low ? '' : searchBox('')) +
      rows(row('location', 'Where am I?', 'Numbers to read to 911', 'pin') + (has(G.cards, 'no-signal') ? row('no-signal', 'No signal?', '911 may still work. What to try', 'help') : '')) + foot();
  }
  function lastOn() { var L = lastStep(), P; if (!L || !has(G.cards, L.id)) return null; P = paths(G.cards[L.id])[L.path || 0]; return P && L.step <= P.steps.length ? L : null; }
  function resume() { var L = lastOn(); return L ? '<button type="button" class="tg-fwd solo tg-resume" data-resume><span>Go back to: ' + esc(curl(G.cards[L.id].t)) + ', step ' + L.step + '</span>' + svg('go') + '</button>' : ''; }
  function group(g) {
    var r = G.triage.root.filter(function (x) { return x[0] === g; })[0], k = G.triage.groups[g];
    return bar() + '<h2 tabindex="-1" class="tg-h">' + esc(curl(r[1])) + '</h2>' + rows(k.map(function (x) { return row(x[0], x[1], '', '', 1); }).join('')) + '<h3>Not on the list?</h3>' + searchBox('');
  }
  function due() { var s = store().rev, now = Date.now(); return Object.keys(s).filter(function (k) { var a = k.split('#'); return s[k].due <= now && has(G.lessons, a[0]) && G.lessons[a[0]].z && G.lessons[a[0]].z[a[1]]; }); }
  function doneIn(s) { return Object.keys(G.lessons).filter(function (k) { return G.lessons[k].k === s && store().done[k]; }).length; }
  function lessonsIn(s) { return Object.keys(G.lessons).filter(function (k) { return G.lessons[k].k === s; }); }
  function learn() {
    var d = due(), hd = handsDue(), all = Object.keys(G.lessons), left = all.filter(function (k) { return !store().done[k]; }), m = month(), quizzable = all.some(function (k) { return G.lessons[k].z; });
    var h = seg() + '<h2 tabindex="-1" class="tg-h tg-sr">Learn and plan</h2>' + liveBox();
    if (d.length || hd.length) h += card('refresh', 'learn', 'Refresh', d.length ? (d.length === 1 ? '1 question' : Math.min(d.length, 6) + ' questions') + ' from lessons you’ve done' : 'One thing to do with your hands', 1);
    if (left.length) h += card(left[0], 'learn', (left.length === all.length ? 'Start with: ' : 'Next: ') + G.lessons[left[0]].t, G.lessons[left[0]].m + ' minute lesson', !(d.length || hd.length));
    if (quizzable && Object.keys(store().done).length) h += '<button type="button" class="tg-link" data-go="quiz">Just quiz me</button>';
    if (m) h += card('month', 'month', m.title + ' in New England', m.items.slice(0, 3).map(function (x) { return plain(x.t).replace(/\.$/, ''); }).join('. ') + '.');
    h += '<h3>Plan a trip</h3>' + rows(['plan', 'pack', 'light', 'risk'].filter(toolOn).map(function (k) { return row(k, TOOL[k][0], TOOL[k][1], k); }).join(''));
    if (G.skills.length) h += '<h3>Skills</h3>' + rows(G.skills.map(function (s) {
      var ks = lessonsIn(s.id), n = ks.length, x = doneIn(s.id), t = row('k:' + s.id, s.t, x ? '' : n + (n === 1 ? ' lesson' : ' lessons'), s.i === 'water' ? 'drop' : s.i);
      if (!x) return t; if (x === n) return t.replace('</b></span>', '</b><small>All ' + n + ' done</small></span><i class="tg-dot on" aria-hidden="true">' + svg('yes') + '</i>');
      return t.replace('</b></span>', '</b><small class="tg-sr">' + x + ' of ' + n + ' done</small><i class="tg-prog" aria-hidden="true">' + ks.map(function (k) { return '<i' + (store().done[k] ? ' class="on"' : '') + '></i>'; }).join('') + '</i></span><small class="tg-side" aria-hidden="true">' + x + ' of ' + n + '</small>'); }).join(''));
    h += '<h3>Everything</h3>' + rows(row('pages', 'All pages', 'The whole guide, by topic', 'list') + row('tools', 'All tools', 'Location, sunset, water, CPR beat and more', 'tools'));
    if (Object.keys(store().done).length) h += '<p class="tg-sub tg-line">Your progress stays on this phone. <a href="#" data-forget>Clear it</a></p>';
    return h + foot() + '</div>';
  }
  function card(id, icon, t, sub, go) { return '<button type="button" class="tg-card' + (go ? ' go' : '') + '" data-go="' + id + '">' + svg(icon) + '<span><b>' + esc(curl(t)) + '</b><small>' + esc(curl(sub)) + '</small></span>' + svg('go') + '</button>'; }
  function topics() { return rows(G.sections.map(function (s) { return row('#' + s.id, s.title, s.sub, s.id === 'water' ? 'drop' : s.id); }).join('')); }
  function pages() { return bar() + '<h2 tabindex="-1" class="tg-h">All pages</h2>' + liveBox() + topics() + '</div>'; }
  /* what matches the words so far, while they're being typed. Enter or Ask still gives the full answer */
  function liveBox() { return searchBox(cur.s) + '<p class="tg-sr" id="tg-count" role="status"></p><div id="tg-live"></div><div id="tg-rest">'; }
  function kind(i) {
    function S(x) { var t = G.sections.filter(function (y) { return y.id === x; })[0]; return [t.title, x === 'water' ? 'drop' : x]; }
    return has(TOOL, i) ? ['Tool', i] : has(G.lessons, i) ? ['Lesson, ' + G.lessons[i].m + ' minutes', 'learn'] : i[0] === '#' ? ['Everything on this', S(i.slice(1))[1]] : S(G.cards[parentOf(i)].s);
  }
  function matches(q) {
    var n = Search.norm(q), w = n.split(' ').filter(Boolean), a = M && n.length > 2 ? Search.ask(M, q, parentOf) : null, out = [], top = [], seen = {}; if (!w.length) return [];
    if (a && a.kind !== 'none' && (w.length > 1 || a.why === 'rule')) top = [a.id].concat(a.more).filter(Boolean).map(toolName); else if (!M && n.length > 2) top = (Search.crisis(n) ? ['crisis'] : []).concat(Search.danger(n));
    function add(i, t, extra) { var x = ' ' + Search.norm(t), y = x + ' ' + Search.norm(extra || ''), s = 0; if (w.every(function (k) { return y.indexOf(' ' + k) >= 0; })) { s = x.indexOf(' ' + n) === 0 ? 3 : w.every(function (k) { return x.indexOf(' ' + k) >= 0; }) ? 2 : 1; out.push([s, i]); } }
    Object.keys(G.cards).forEach(function (k) { add(k, G.cards[k].t, k.replace(/-/g, ' ') + ' ' + G.cards[k].l.t); }); Object.keys(TOOL).filter(toolOn).forEach(function (k) { add(k, TOOL[k][0], TOOL[k][1]); });
    Object.keys(G.lessons).forEach(function (k) { add(k, G.lessons[k].t); }); Object.keys(G.facts).forEach(function (k) { add(k, titleOf(k)); }); G.sections.forEach(function (x) { add('#' + x.id, x.title); });
    /* a name that fits goes first, unless the words are about danger, eating or wanting to die */
    var named = !(a && a.why === 'rule') ? out.filter(function (x) { return x[0] > 1; }) : [], id1 = function (x) { return x[1]; }, by = function (x, y) { return y[0] - x[0]; }; named = named.sort(by).slice(0, 4).map(id1); out = out.sort(by).map(id1);
    return named.concat(a && a.kind === 'answer' ? top.slice(0, 1) : []).concat(top.length && a && a.kind !== 'answer' ? top : [], M ? [] : top, out, top.slice(1)).filter(function (i) { return (i[0] === '#' || has(G.cards, i) || has(G.facts, i) || has(TOOL, i) && toolOn(i) || has(G.lessons, i)) && !seen[i] && (seen[i] = 1); }).slice(0, 7);
  }
  function live(quiet) {
    var i = el.querySelector('#tg-q'), L = el.querySelector('#tg-live'), q = i ? i.value.trim() : '', m; if (!L) return; cur.s = i.value; m = q.length > 1 ? matches(q) : [];
    el.querySelector('#tg-rest').hidden = q.length > 1; L.innerHTML = q.length < 2 ? '' : m.length ? rows(m.map(function (x) { var k = kind(x), t = x[0] === '#' ? allOf(x.slice(1)) : titleOf(x); return row(x, t, k[0], k[1]); }).join('')) : '<p class="tg-sub">No title has those words. Tap Ask and the guide will look through everything.</p>';
    if (!quiet) el.querySelector('#tg-count').textContent = q.length < 2 ? '' : m.length ? m.length + (m.length === 1 ? ' result' : ' results') : 'No results. Ask looks through everything.';
  }
  function allOf(s) { var t = G.sections.filter(function (x) { return x.id === s; })[0].title; return 'All ' + t.charAt(0).toLowerCase() + t.slice(1) + ' pages'; }
  function lessonSub(L, done) { return L.m + ' minutes' + (L.lv === 3 ? ', takes practice' : '') + (done ? ', done' : ''); }
  function skill(s) {
    var S = G.skills.filter(function (x) { return x.id === s; })[0], ks = lessonsIn(s);
    return bar() + '<h2 tabindex="-1" class="tg-h">' + esc(curl(S.t)) + '</h2>' + rows(ks.map(function (x) { var L = G.lessons[x], on = store().done[x]; return row(x, L.t, lessonSub(L, on), '', 1).replace('<span><b>', '<i class="tg-dot' + (on ? ' on' : '') + '" aria-hidden="true">' + (on ? svg('yes') : '') + '</i><span><b>'); }).join('')) +
      '<h3>Look it up</h3>' + rows(row('#' + S.i, allOf(S.i), '', S.i === 'water' ? 'drop' : S.i));
  }
  function section(s) {
    var S = G.sections.filter(function (x) { return x.id === s; })[0];
    return bar() + '<h2 tabindex="-1" class="tg-h">' + esc(curl(S.title)) + '</h2><p class="tg-sub">' + esc(curl(S.sub)) + '</p>' + rows(cardsIn(s).map(function (k) { return row(k, G.cards[k].t, ''); }).join(''));
  }
  function tools() { return bar() + '<h2 tabindex="-1" class="tg-h">All tools</h2><p class="tg-sub">All of them work with no signal.</p>' + rows(Object.keys(TOOL).filter(toolOn).map(function (k) { return row(k, TOOL[k][0], TOOL[k][1], k); }).join('')); }
  function toolOn(k) { var T = G.tools; return k === 'location' || k === 'beat' || k === 'light' || k === 'risk' || (k === 'water-help' ? !!T.water : k === 'pack' ? !!T.packing : k === 'plan' ? !!T.plan : !!T.months); }

  /* ----- a page ----- */
  /* steps before the first named path belong to every path */
  function paths(c) { var p = c.p, pre = p.length > 1 && !p[0][0] ? p[0][1] : []; return (pre.length ? p.slice(1) : p).map(function (x) { return { name: x[0], steps: pre.concat(x[1]) }; }); }
  function stepwise(v) { var c = G.cards[v.id]; if (!c || !c.p.length) return false; return v.full != null ? !v.full : urgent(v.id) && tab === 'emergency'; }
  /* urgent: marked so in the text, or listed under What's wrong */
  function urgent(id) { return !!G.cards[id].call || Object.keys(G.triage.groups).some(function (g) { return G.triage.groups[g].some(function (x) { return x[0].split('#')[0] === id; }); }); }
  function toolRows(id) { var t = (has(TOOL_ON, id) ? TOOL_ON[id] : []).filter(toolOn); return t.length ? rows(t.map(function (k) { return row(k, TOOL[k][0], TOOL[k][1], k); }).join('')) : ''; }
  function modeLink(steps) { return '<button type="button" class="tg-link" data-mode="' + (steps ? 'full' : 'steps') + '">' + (steps ? 'See it all on one page' : 'Show one step at a time') + '</button>'; }
  function items(l, cid, sp) {
    return '<ul class="tg-items" role="list">' + l.map(function (o) {
      var m = o.t.match(/^([^:.]{2,48}): (.+)$/), nm = m && m[1].indexOf('[[') < 0, x = nm && sp && opt.openSpecies ? plantNamed(m[1], sp) : '', h = '<p>' + (nm ? '<b>' + rt(m[1], cid) + '</b> ' + cap(rt(m[2], cid)) : rt(o.t, cid)) + (o.d ? ' ' + rt(o.d, cid) : '') + '</p>';
      if (x) h = '<p><button type="button" class="tg-plant" data-sp="' + esc(x) + '"><span><b>' + rt(m[1], cid) + '</b><i class="tg-sr">, see what it looks like</i></span>' + svg('go') + '</button>' + cap(rt(m[2], cid)) + (o.d ? ' ' + rt(o.d, cid) : '') + '</p>';
      return '<li>' + h + (o.f ? fig(o.f) : '') + '</li>'; }).join('') + '</ul>';
  }
  /* an item that names one of the page's plants opens that plant */
  function plantNamed(t, sp) { var n = Search.norm(t).replace(/s\b/g, ''), hit = sp.filter(function (s) { var c = Search.norm(G.names[s]).replace(/s\b/g, '').replace(/^(eastern|american|common) /, ''); return n === c || n.split(/ or | and /).indexOf(c) >= 0 || (' ' + n + ' ').indexOf(' ' + c + ' ') >= 0; }); return hit[0] || ''; }
  function dont(x, cid) { return '<div class="tg-dont"><h3>Don’t do this</h3><ul role="list">' + x.map(function (s) { return '<li>' + svg('no') + '<p>' + rt(s.t + (s.d ? ' ' + s.d : ''), cid) + '</p></li>'; }).join('') + '</ul></div>'; }
  function factBox(k) { var f = G.facts[k]; return '<div class="tg-fact"><h3>' + esc(curl(titleOf(k))) + '</h3><p>' + rt(f.t + (f.d ? ' ' + f.d : ''), f.c) + '</p></div>'; }
  function factPage(k) {
    var f = G.facts[k], used = {}; collect(used)(f);
    return '<article aria-labelledby="tg-t"><h2 tabindex="-1" class="tg-h" id="tg-t">' + esc(curl(titleOf(k))) + '</h2><p class="tg-lead">' + rt(f.t, f.c) + '</p>' + (f.d ? '<p class="tg-line">' + rt(f.d, f.c) + '</p>' : '') + '<h3>Related page</h3>' + rows(row(f.c, G.cards[f.c].t, '')) + sourceList(used) + '</article>';
  }
  function nextPages(ids, title) { ids = (ids || []).filter(function (i) { return has(G.cards, i); }); return ids.length ? '<h3>' + title + '</h3>' + rows(ids.map(function (i) { return row(i, G.cards[i].t, ''); }).join('')) : ''; }
  function lessonsFor(cid) { return Object.keys(G.lessons).filter(function (k) { return (G.lessons[k].nx || []).indexOf(cid) >= 0; }); }

  /* top of an urgent page: what to do in one glance, then which situation it is (or the first step), then the call */
  function intro(v, fact) {
    var c = G.cards[v.id], P = paths(c), many = P.length > 1, cr = v.id === 'crisis', ask = many ? '<h3 class="tg-which">' + (cr ? 'Who is it for?' : 'Which is it?') + '</h3>' + choices(P) : '', direct = v.direct, one = !many && P[0].steps[0], told = 0, h;
    h = (v.eye ? '<p class="tg-eye">' + esc(curl(v.eye)) + '</p>' : '') + '<h2 tabindex="-1" class="tg-h" id="tg-t">' + esc(curl(c.t)) + '</h2>';
    if (direct && many) return h + ask;
    var L = one ? rest(c.l.t + (c.l.d ? ' ' + c.l.d : ''), one.t) : '';
    var box = !one || L && (c.call !== '911' && /\b911\b/.test(L) || /\[\[cpr/.test(L)); if (box) L = '';
    if (box) h += '<p class="tg-lead urgent">' + (cr ? rt(c.l.t, v.id) : rt(c.l.t, v.id).replace(/<a href="tel:(911|988)">(\d+)<\/a>/g, '$2')) + (c.l.d ? ' ' + rt(c.l.d, v.id) : '') + '</p>';
    if (many && P.length < 4 && !cr) h += ask;
    if (c.call === '911' && !(one && saysCall(one))) { h += calls(v.id); told = 1; }
    if (fact) h += factBox(fact);
    if (many && (P.length > 3 || cr)) h += ask;
    if (!one) h += readAll(1);
    if (one) h += '<section class="tg-step first" aria-label="Step 1">' + stepBody(v, P[0], 1, told) + (L ? '<p class="' + (c.call === '911' ? 'tg-lead urgent' : 'tg-note') + '">' + rt(L, v.id) + '</p>' : '') + '</section>' + readAll(1);
    linksIn(c.l, v.id).slice(0, 2).forEach(function (x) { if (!one || !linksIn(one, v.id).some(function (y) { return y[0] === x[0]; })) h += jump(x); });
    c.li.forEach(function (l) { h += '<details><summary>' + esc(curl(l[0])) + '</summary>' + items(l[1], v.id, c.sp) + '</details>'; });
    return h + '<div class="tg-quiet">' + modeLink(true) + '</div>' + held();
  }
  /* what the page's first line says that its first step doesn't, so nothing stands there twice */
  function rest(lead, title) {
    function w(x) { return Search.norm(x.replace(/\[\[[a-z0-9-]+:?|\]\]/g, ' ')).split(' ').filter(function (y) { return y.length > 2; }).map(function (y) { return y.slice(0, 5); }); }
    var s = w(title);
    return (lead.match(/[^.?!]+[.?!]+/g) || [lead]).filter(function (x) { var a = w(x); return !a.length || a.filter(function (y) { return s.indexOf(y) >= 0; }).length / a.length < 0.6; }).join('').trim();
  }
  /* for busy hands: reads a step, waits, and goes on by itself */
  function readAll(big) { return all || !root.speechSynthesis ? '' : '<button type="button" class="' + (big ? 'tg-wide tg-read' : 'tg-say') + '" data-all>' + svg('say') + '<span>Read all steps aloud</span></button>'; }
  function held() { return '<p class="tg-sub tg-held"' + (nolock ? '' : ' hidden') + '>Tap the screen now and then so it stays on.</p>';
  }
  function choices(P, skip) { return '<div class="tg-paths">' + P.map(function (p, i) { return i === skip ? '' : '<button type="button" data-path="' + i + '">' + esc(curl(p.name)) + svg('go') + '</button>'; }).join('') + '</div>'; }
  function saysCall(o) { return /\b[Cc]all (?:or text )?(?:911|988|Poison Help)\b/.test(o.t); }
  /* the first step that isn't the call itself: whoever comes from another page has been told to call */
  function firstDo(p) { var i = 0; while (i < p.steps.length - 1 && /^Call 911\b/.test(p.steps[i].t)) i++; return i + 1; }
  function jump(x) { return '<button type="button" class="tg-jump" data-go="' + x[0] + (x[0] === 'cpr' && /baby/i.test(x[1]) ? '#2' : '') + '"' + (has(G.cards, x[0]) && urgent(x[0]) && tab === 'emergency' ? ' data-direct' : '') + '><span>' + esc(curl(x[1])) + '</span>' + svg('go') + '</button>'; }
  /* the sentence "Open X." right above a button that says X says nothing twice */
  function trim(d) { return d.replace(/(^|[.?!] )(?:Open|See|Read) \[\[[^\]]+\]\](?:(?:,| and|, and) \[\[[^\]]+\]\])*[.?]*\s*$/, '$1').replace(/^\[\[[^\]]+\]\]\.?$/, '').trim(); }
  /* one step: words, what to tap, one drawing */
  function stepBody(v, p, s, told) {
    var o = p.steps[s - 1], n = p.steps.length, inHead = linksIn({ t: o.t }, v.id), rest = linksIn({ t: o.d || '' }, v.id).filter(function (x) { return !inHead.some(function (y) { return y[0] === x[0]; }); }), d = o.d ? trim(o.d) : '', H = s === 1 && v.step !== 1 ? 'h3' : 'h2', cl = '';
    var w911 = !told && /\b[Cc]all(?:ing)? (?:or text )?911\b/.test(o.t + ' ' + (o.d || '')), sig = saysCall(o) && !/^No signal\?/.test(o.d || '') && v.id !== 'no-signal' && has(G.cards, 'no-signal');
    if (saysCall(o)) cl = /Poison Help/.test(o.t) ? call('+18002221222', 'Call Poison Help') : /988/.test(o.t) ? call('988', 'Call or text 988') : call('911', 'Call 911');
    if (w911 || sig) cl += '<div class="tg-quiet">' + (w911 ? where() : '') + (sig ? '<button type="button" class="tg-link" data-go="no-signal">No signal?</button>' : '') + '</div>';
    return '<div class="tg-count" aria-hidden="true"><span>Step ' + s + ' of ' + n + (p.name ? ' <i>' + esc(curl(p.name)) + '</i>' : '') + '</span><i class="tg-prog">' + p.steps.map(function (x, i) { return '<i' + (i < s ? ' class="on"' : '') + '></i>'; }).join('') + '</i></div>' +
      '<' + H + (H === 'h2' ? ' tabindex="-1" class="tg-h"' : ' class="tg-sh"') + '><span class="tg-sr">Step ' + s + ' of ' + n + '. </span>' + rt(o.t, v.id, 1).replace(/<a href="tel:\d+">([^<]*)<\/a>/g, '$1') + '</' + H + '>' + (saysCall(o) ? cl : '') + inHead.slice(0, 3).map(jump).join('') + (d ? '<p class="tg-detail">' + rt(d, v.id, 1) + '</p>' : '') + (saysCall(o) ? '' : cl) + rest.slice(0, 3).map(jump).join('') + (v.id === 'cpr' && (isBeat(v.id, o) || beat) || isBeat(v.id, o) ? beatBox(1) : '') + (o.f ? fig(o.f, o.t + ' ' + (o.d || '')) : '');
  }
  function stepNav(prev, label) { return '<div class="tg-next">' + (prev ? '<button type="button" class="tg-prev" data-prev aria-label="Previous step">' + svg('back') + '</button>' : '') + '<button type="button" class="tg-fwd" data-next><span>' + label + '</span>' + svg('go') + '</button></div>'; }
  function isBeat(id, s) { return (id === 'cpr' || id === 'wake') && /\b(push|pushes|compressions?)\b/i.test(s.t) && /\b(hard|fast|100|120|minute|beat)\b/i.test(s.t + ' ' + (s.d || '')); }
  function steps(v) {
    var c = G.cards[v.id], P = paths(c), p = P[v.path || 0], n = p.steps.length, many = P.length > 1, s = v.step || 0, h = bar(), fs = Object.keys(G.facts).filter(function (k) { return G.facts[k].c === v.id; }), keep = KEEP_ON[v.id + '#' + ((v.path || 0) + 1)] || (has(KEEP_ON, v.id) ? KEEP_ON[v.id] : c.call === '911' && c.s === 'aid' ? 'Stay with them and keep watching until help takes over. Call again if anything changes.' : '');
    if (!s && !(v.direct && !many)) return h + '<article class="tg-screen" aria-labelledby="tg-t">' + intro(v) + '</article>' + (many ? '' : stepNav(0, n > 1 ? 'Next' : 'What now?'));
    if (s > n) {
      h += '<article class="tg-screen"><h2 tabindex="-1" class="tg-h">What now?</h2>' + (keep ? '<p class="tg-lead urgent">' + keep + '</p>' : '') + (v.id === 'cpr' ? beatBox(1) : '') + (c.call === '911' ? calls(v.id) : '');
      c.li.forEach(function (l) { h += '<h3>' + esc(curl(l[0])) + '</h3>' + items(l[1], v.id, c.sp); });
      if (c.x) h += dont(c.x, v.id);
      if (c.n) h += c.n.map(function (x) { return '<p class="tg-note">' + rt(x.t + (x.d ? ' ' + x.d : ''), v.id) + '</p>'; }).join('');
      h += nextPages(c.nx, 'You may need next') + toolRows(v.id);
      if (many) h += '<h3>A different situation?</h3>' + rows(P.map(function (q, i) { return i === (v.path || 0) ? '' : row('', q.name, '').replace('data-go=""', 'data-path="' + i + '"'); }).join(''));
      if (fs.length) h += '<h3>Good to know</h3>' + fs.map(function (k) { return '<details><summary>' + esc(curl(titleOf(k))) + '</summary><p>' + rt(G.facts[k].t + (G.facts[k].d ? ' ' + G.facts[k].d : ''), v.id) + '</p></details>'; }).join('');
      return h + '<div class="tg-quiet"><button type="button" class="tg-link" data-restart>Back to step 1</button>' + modeLink(true) + '<button type="button" class="tg-link" data-tab="emergency">Leave these steps</button></div></article>';
    }
    return h + '<article class="tg-screen tg-step">' + stepBody(v, p, s || 1) + '<div class="tg-quiet">' + readAll(0) + '</div>' + held() + '</article>' + stepNav(!(v.direct && (s || 1) === 1), s === n ? 'What now?' : 'Next');
  }
  function srcNames(ix) { var seen = {}; return list(ix.map(function (i) { return G.sources[i][0].split(',')[0].replace(/ \(.*/, ''); }).filter(function (n) { return seen[n] ? 0 : (seen[n] = 1); })); }
  function sourceList(used) {
    var k = Object.keys(used); if (!k.length) return '';
    return '<details class="tg-sources"><summary>Sources for this page</summary><ul role="list">' + k.map(function (i) { var s = G.sources[i], t = esc(s[1]); return '<li>' + esc(s[0]) + ': ' + (s[2] ? '<a href="' + esc(s[2]) + '" target="_blank" rel="noopener">' + t + '</a>' : t) + '</li>'; }).join('') + '</ul><p>Written in our own words and checked in ' + esc(G.checked) + '. Links need a signal.</p></details>';
  }
  function collect(used) { return function (o) { if (o) (o.s || []).forEach(function (i) { used[i] = 1; }); }; }
  function stepList(l, cid) { return '<ol class="tg-steps" role="list">' + l.map(function (o) { return '<li><div><p><b>' + rt(o.t, cid) + '</b></p>' + (o.d ? '<p>' + rt(o.d, cid) + '</p>' : '') + (isBeat(cid, o) ? '<button type="button" class="tg-link" data-go="beat">Keep the beat</button>' : '') + (o.f ? fig(o.f) : '') + '</div></li>'; }).join('') + '</ol>'; }
  function full(v, fact, tail) {
    var cid = v.id, c = G.cards[cid], used = {}, mark = collect(used), h = '', fs = Object.keys(G.facts).filter(function (k) { return G.facts[k].c === cid && k !== fact; }), ls = lessonsFor(cid);
    [c.l].concat(c.x || [], c.n || [], c.d || [], c.tb ? [c.tb] : []).forEach(mark); c.p.concat(c.li).forEach(function (p) { p[1].forEach(mark); }); fs.concat(fact ? [fact] : []).forEach(function (k) { mark(G.facts[k]); });
    h += '<article aria-labelledby="tg-t"><h2 tabindex="-1" class="tg-h" id="tg-t">' + esc(curl(c.t)) + '</h2>';
    if (fact && c.call !== '911') h += factBox(fact);
    h += '<p class="tg-lead' + (urgent(cid) ? ' urgent' : '') + '">' + rt(c.l.t, cid) + (c.l.d ? ' ' + rt(c.l.d, cid) : '') + '</p>';
    if (c.call === '911') h += calls(cid) + (fact ? factBox(fact) : '');
    if (urgent(cid) && c.p.length && tab === 'emergency') h += '<div class="tg-quiet">' + modeLink(false) + '</div>';
    paths(c).forEach(function (p) { h += (p.name ? '<h3>' + esc(curl(p.name)) + '</h3>' : '') + stepList(p.steps, cid); });
    c.li.forEach(function (l) { h += '<h3>' + esc(curl(l[0])) + '</h3>' + items(l[1], cid, c.sp); });
    if (c.x) h += dont(c.x, cid);
    if (c.n) h += c.n.map(function (s) { return '<p class="tg-note">' + rt(s.t + (s.d ? ' ' + s.d : ''), cid) + '</p>'; }).join('');
    h += fs.map(factBox).join('');
    if (c.tb) h += '<h3>Compare the methods</h3>' + table(c.tb);
    var left = opt.openSpecies ? (c.sp || []).filter(function (x) { return !c.li.some(function (l) { return l[1].some(function (o) { var m = o.t.match(/^([^:.]{2,48}): /); return m && plantNamed(m[1], c.sp) === x; }); }); }) : c.sp || [];
    if (left.length) h += chips(left, c.s === 'aid' || ['no-touch', 'no-burn', 'lookalikes', 'food', 'poison'].indexOf(cid) >= 0);
    h += toolRows(cid) && '<h3>Tools for this</h3>' + toolRows(cid); h += nextPages(c.nx, 'Next');
    if (ls.length) h += '<h3>Learn this at home</h3>' + rows(ls.map(function (k) { return row(k, G.lessons[k].t, G.lessons[k].m + ' minute lesson', 'learn'); }).join(''));
    if (c.d) h += '<details><summary>Where the sources differ</summary>' + c.d.map(function (s) { return '<p>' + rt(s.t + (s.d ? ' ' + s.d : ''), cid) + '</p>'; }).join('') + '</details>';
    return h + (tail || '') + sourceList(used) + '</article>';
  }
  function chips(sp, look) {
    function one(s) { var t = '<b>' + esc(G.names[s]) + '</b><small><i>' + esc(s) + '</i></small>'; return '<li>' + (opt.openSpecies ? '<button type="button" class="tg-row" data-sp="' + esc(s) + '"><span>' + t + '</span>' + svg('go').replace('<svg', '<svg class="tg-chev"') + '</button>' : '<div class="tg-row"><span>' + t + '</span></div>') + '</li>'; }
    var first = sp.length > 7 ? 6 : sp.length;
    return '<h3>In this app</h3><p class="tg-sub">' + (look ? 'Tap one to see what it looks like.' : 'Tap one to see what it looks like. The app can name a plant wrong, so check it against its page before you use it, and never eat it.') + '</p>' + rows(sp.slice(0, first).map(one).join('')) +
      (sp.length > first ? '<details class="tg-more"><summary>Show ' + (sp.length - first) + ' more</summary>' + rows(sp.slice(first).map(one).join('')) + '</details>' : '');
  }
  function table(t) {
    return '<div class="tg-table" role="region" aria-label="Comparison table" tabindex="0"><table><thead><tr>' + t.h.map(function (x) { return '<th scope="col">' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      t.r.map(function (r) { return '<tr>' + r.map(function (x, i) { return i ? '<td data-h="' + esc(t.h[i]) + '" class="' + (/^no/i.test(x) ? 'n' : '') + '">' + esc(x) + '</td>' : '<th scope="row">' + esc(x) + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' + (t.c ? '<p class="tg-sub">' + rt(t.c) + '</p>' : '');
  }
  function page(v, tail) {
    var f = has(G.facts, v.id) ? v.id : null, w = f ? { id: parentOf(f), full: v.full } : v, nav;
    if (f && !v.full) return (v.q != null ? '' : bar(1)) + factPage(f) + (tail || '');
    if (!stepwise(w)) return (v.q != null ? '' : bar(1)) + full(w, f, tail);
    if (v.q == null && !f) return steps(w);
    nav = paths(G.cards[w.id]).length > 1 ? '' : stepNav(0, 'Next');
    return (v.q == null ? bar() : '') + '<article class="tg-screen">' + intro(w, f) + '</article>' + nav + (tail || '');
  }
  /* ----- questions ----- */
  function options(ids) {
    var seen = {}; return rows(ids.filter(function (i) { return (has(G.cards, i) || has(G.facts, i) || has(TOOL, i) || has(G.lessons, i)) && !seen[i] && (seen[i] = 1); }).map(function (i) {
      var o = has(G.facts, i) ? G.facts[i] : has(G.cards, i) ? G.cards[i].l : null, s = o ? plain(o.t) : has(TOOL, i) ? TOOL[i][1] : '', cut = s.match(/^.{24,}?[.?!](?= |$)/); return row(i, titleOf(i), cut && cut[0].length < 110 ? cut[0] : s.length > 90 ? s.slice(0, 90).replace(/\s\S*$/, '') + '…' : s, '', 1); }).join(''));
  }
  function crisisRow() { return has(G.cards, 'crisis') ? '<p class="tg-note">Thinking about suicide, or worried about someone? <span class="tg-nb">Call or text <a href="tel:988">988</a>.</span> <a href="#" data-go="crisis">What to do now</a></p>' : ''; }
  function answer(v) {
    var learnSide = tab === 'learn', h = bar() + searchBox(v.q), a, d911 = '<p class="tg-sub">If someone is in danger, call <a href="tel:911">911</a> first.</p>', k, more, cr, late = '<p class="tg-sub tg-line">Thinking about suicide? <span class="tg-nb">Call or text <a href="tel:988">988</a>.</span></p>';
    if (M === undefined) { load().model.then(function (m) { M = m; if (!dead && cur === v) draw(v); }); return h + '<h2 tabindex="-1" class="tg-h">Looking</h2>'; }
    if (!M) { a = lookup(v.q); return h + '<h2 tabindex="-1" class="tg-h">' + (a.length ? 'Which one is closest?' : 'Pick a topic') + '</h2>' + d911 + (a.length ? options(a) + browse() : tiles()) + crisisRow(); }
    a = Search.ask(M, v.q, parentOf); a.id = toolName(a.id); a.more = (a.more || []).map(toolName); k = a.why === 'rule' ? null : named(v.q); if (k === 'about') return bar() + searchBox(v.q) + about().replace(/^<div class="tg-bar">[^]*?(?=<h2)/, ''); if (k) { if (a.id && a.id !== k) a.more.unshift(a.id); a.kind = 'answer'; a.id = k; } cr = a.flags && a.flags.crisis; more = a.more.filter(function (i) { return i !== a.id && parentOf(i) !== parentOf(a.id || ''); });
    if (a.flags && a.flags.foreign && a.kind !== 'answer') return h + '<h2 tabindex="-1" class="tg-h">This guide reads English only</h2>' + call('911', 'Call 911') + '<ul class="tg-items" role="list"><li lang="es"><p><b>Español</b> Llama al 911. Esta guía solo entiende inglés.</p></li><li lang="fr"><p><b>Français</b> Appelez le 911. Ce guide ne comprend que l’anglais.</p></li><li lang="pt"><p><b>Português</b> Ligue para o 911. Este guia só entende inglês.</p></li></ul>' + (a.more.length ? '<h3>Closest pages</h3>' + options(a.more) : tiles()) + late;
    if (a.kind === 'answer' && has(TOOL, a.id) && toolOn(a.id)) return h + '<h2 tabindex="-1" class="tg-h">This should help</h2>' + card(a.id, a.id, TOOL[a.id][0], TOOL[a.id][1], 1) + (more.length ? '<h3>Not what you meant?</h3>' + options(more) : '') + (cr ? crisisRow() : '');
    if (a.kind === 'answer' && a.id === 'crisis') { v.id = a.id; h = bar() + searchBox(v.q); } /* 988 on top, not 911 */
    if (a.kind === 'answer' && has(G.lessons, a.id)) return h + '<h2 tabindex="-1" class="tg-h">This should help</h2>' + card(a.id, 'learn', G.lessons[a.id].t, lessonSub(G.lessons[a.id]), 1) + (more.length ? '<h3>Not what you meant?</h3>' + options(more) : '') + (cr ? crisisRow() : '');
    if (a.kind === 'answer' && has(G.cards, parentOf(a.id))) { v.id = a.id; return h + page(v, (cr && a.id !== 'crisis' ? crisisRow() : '') + (more.length ? '<h3>Not what you meant?</h3>' + options(more) : '')); }
    k = a.more.filter(function (i) { return has(G.cards, i) || has(G.facts, i) || has(TOOL, i) || has(G.lessons, i); });
    if (k.length) return h + '<h2 tabindex="-1" class="tg-h">Which one is closest?</h2>' + (learnSide && !cr ? '' : d911) + options(k) + browse() + (k.indexOf('crisis') >= 0 ? '' : cr ? crisisRow() : late);
    return h + '<h2 tabindex="-1" class="tg-h">The guide doesn’t cover that</h2><p class="tg-sub">It won’t guess. Try other words, or pick a topic.</p>' + (cr ? crisisRow() : '') + (learnSide && !cr ? '' : d911) + (learnSide ? '<h3>Pick a topic</h3>' + topics() : '<h3>What’s wrong?</h3>' + tiles()) + (cr ? '' : late);
  }
  /* if the question file is missing: danger words first, then plain word matching on titles and first lines */
  function lookup(q) {
    var n = Search.norm(q), out = (Search.crisis && Search.crisis(n) ? ['crisis'] : []).concat(Search.danger ? Search.danger(n) : []), w = n.split(' ').filter(function (x) { return x.length > 2 && !/^(the|and|how|what|can|you|for|with|this|that|are|was|has|have|from|not|our|his|her|does|did|get|got)$/.test(x); });
    return out.concat(Object.keys(G.cards).map(function (k) { var t = ' ' + Search.norm(G.cards[k].t + ' ' + k) + ' ', l = ' ' + Search.norm(G.cards[k].l.t) + ' ', s = 0; w.forEach(function (x) { var y = ' ' + x.slice(0, 5); if (t.indexOf(y) >= 0) s += 3; else if (l.indexOf(y) >= 0) s += 1; }); return [s, k]; }).filter(function (x) { return x[0] > 1; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 5).map(function (x) { return x[1]; }));
  }
  /* someone typed the name of a page, fact, tool or lesson: that's the one they want */
  function named(q) {
    var n = Search.norm(q); if (/\b(?:who|how) (?:\w+ )?(?:made|wrote|checked|built|make) (?:\w+ )?(?:this|these|the guide|the app)\b|^about this (?:guide|app)$|\bis this (?:guide|app) (?:\w+ )?(?:safe|checked|accurate|reliable|right)\b/.test(n)) return 'about';
    return Object.keys(G.cards).concat(Object.keys(G.facts), Object.keys(TOOL).filter(toolOn), Object.keys(G.lessons)).filter(function (i) { return Search.norm(titleOf(i)) === n; })[0];
  }
  function toolName(i) { return has(TOOLID, i) ? TOOLID[i] : i; }
  function browse() { return '<button type="button" class="tg-link" data-go="pages">See all pages</button>'; }

  /* ----- lessons ----- */
  function lessonWait(L) {
    more(); return bar() + '<h2 tabindex="-1" class="tg-h">' + esc(curl(L.t)) + '</h2><p class="tg-lead" role="status">This lesson is still downloading. It will open here as soon as it arrives.</p><p class="tg-sub">No signal? The pages below are already on your phone.</p>' + nextPages(L.nx, 'The same topic');
  }
  var moreOn = false;
  function more() { /* lessons arrive after the app itself; asked for again each time someone needs one */
    if (moreOn || !G || !Object.keys(G.lessons).some(function (k) { return !G.lessons[k].g; })) return; moreOn = true;
    get('more/lessons.json', 'json').then(gotMore, function () { moreOn = false; if (!dead) setTimeout(function () { if (!dead && cur && has(G.lessons, cur.id)) more(); }, 5000); });
  }
  function gotMore(x) {
    if (!x || !G) return; Object.keys(x.lessons).forEach(function (k) { if (G.lessons[k]) G.lessons[k] = x.lessons[k]; }); F2 = x.figs || {};
    if (!dead && cur && (has(G.lessons, cur.id) || cur.id === 'learn' || cur.id === 'refresh') && !quizBusy()) draw(cur, false);
  }
  function quizBusy() { return quiz && quiz.picked != null; }
  function lesson(id) {
    var L = G.lessons[id]; if (!L.g) return lessonWait(L); var used = {}, mark = collect(used), S = G.skills.filter(function (x) { return x.id === L.k; })[0], T = (LESSON_TOOLS[id] || []).filter(function (x) { return toolOn(x[0]); });
    [L.g, L.w, L.key].concat(L.p, L.mi, L.pr).forEach(mark); L.z.forEach(function (z) { z.a.forEach(mark); });
    var h = bar(1) + '<article class="tg-lesson"><p class="tg-eye">' + esc(curl(S ? S.t : '')) + '</p><h2 tabindex="-1" class="tg-h">' + esc(curl(L.t)) + '</h2><p class="tg-sub">' + lessonSub(L, store().done[id]) + '</p>' +
      '<p class="tg-lead">' + rt(L.g.t, id) + '</p><h3>Why it works</h3><p class="tg-why">' + rt(L.w.t + (L.w.d ? ' ' + L.w.d : ''), id) + '</p><h3>How to do it</h3>' + stepList(L.p, id);
    h += '<div class="tg-key"><h3>Remember</h3><p>' + rt(L.key.t, id) + '</p></div>';
    if (L.mi.length) h += '<details><summary>Common mistakes</summary><ul class="tg-mist" role="list">' + L.mi.map(function (o) { return '<li><p>' + svg('no') + '<b>' + rt(o.t, id) + '</b></p>' + (o.d ? '<p>' + svg('yes') + '<span>' + rt(o.d, id) + '</span></p>' : '') + '</li>'; }).join('') + '</ul></details>';
    if (!L.pr.length) h += T.map(function (x) { return jump(x); }).join('');
    if (L.pr.length) h += '<h3>Try it</h3>' + T.map(function (x) { return jump(x); }).join('') + '<p class="tg-sub">' + rt(L.wh, id) + '</p><div class="tg-ticks">' + L.pr.map(function (o, i) { return tick('tick', id + ':' + i, rt(o.t, id, 1), o.d ? rt(o.d, id, 1) : ''); }).join('') + '</div>';
    if (L.z.length) h += '<h3 id="tg-check">Quick check</h3><div id="tg-quiz">' + quizHtml() + '</div>';
    h += nextPages(L.nx, 'More on this');
    if (L.sp && L.sp.length) h += chips(L.sp, L.k === 'plants');
    return h + sourceList(used) + '</article>';
  }
  function tick(kind, key, label, sub) { var on = kind === 'pack' ? (store().pack.t || {})[key] : store().tick[key]; return '<label class="tg-tick"><input type="checkbox" data-' + kind + '="' + esc(key) + '"' + (on ? ' checked' : '') + '><i aria-hidden="true">' + svg('yes') + '</i><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></label>'; }
  function startQuiz(ks, rev) { quiz = { ks: ks, i: 0, right: 0, picked: null, rev: rev, order: null }; mix(); }
  function mix() { var z = zOf(); if (!z) return; quiz.picked = null; quiz.order = z.a.map(function (x, i) { return [Math.random(), i]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }); }
  function zOf() { var k = quiz.ks[quiz.i]; if (!k) return null; k = k.split('#'); return G.lessons[k[0]].z[+k[1]]; }
  function nextLesson(id) { var ks = Object.keys(G.lessons), i = ks.indexOf(id), rest = ks.slice(i + 1).concat(ks.slice(0, i)).filter(function (k) { return !store().done[k]; }); return rest[0] || null; }
  function quizHtml() {
    var z = zOf(), h, n = quiz.ks.length, p = quiz.picked, nx, hd;
    if (!z) {
      h = quiz.right === n ? 'All ' + n + ' right.' : quiz.right + ' of ' + n + ' right.';
      if (!quiz.rev) { hd = el.querySelector('#tg-check'); if (hd) hd.hidden = true; nx = nextLesson(quiz.of); return '<p class="tg-q tg-done" tabindex="-1"><i class="tg-dot on" aria-hidden="true">' + svg('yes') + '</i>Lesson done</p><p class="tg-sub">' + h + ' These questions come back tomorrow.</p>' + (nx ? '<button type="button" class="tg-wide main" data-go="' + nx + '">Next: ' + esc(curl(G.lessons[nx].t)) + '</button>' : '<button type="button" class="tg-wide main" data-tab="learn">Back to Learn and plan</button>') + '<button type="button" class="tg-link" data-again>Try the questions again</button>'; }
      hd = quiz.rnd ? null : handsDue()[0];
      return '<p class="tg-q" tabindex="-1">' + h + '</p><p class="tg-sub">' + (quiz.rnd ? 'Practice only. These don’t change what comes back.' : 'The ones you know will come back later, and later again. That’s what makes them stick.') + '</p>' + (hd ? handCard(hd) : '') + (quiz.rnd ? '<button type="button" class="tg-wide main" data-more>Five more</button>' : '') + '<button type="button" class="tg-wide" data-tab="learn">Back to Learn and plan</button>';
    }
    h = '<p class="tg-sub" tabindex="-1">Question ' + (quiz.i + 1) + ' of ' + n + '</p><p class="tg-q" tabindex="-1" id="tg-qq">' + esc(plain(z.q)) + '</p><div class="tg-ans" role="group" aria-labelledby="tg-qq">' + quiz.order.map(function (i) {
      var a = z.a[i], c = p == null ? '' : a.ok ? ' ok' : i === p ? ' not' : ' dim';
      return '<button type="button" data-pick="' + i + '" class="' + c.trim() + '"' + (p == null ? '' : ' disabled') + '>' + (c === ' ok' ? svg('yes') : c === ' not' ? svg('no') : '') + '<span>' + esc(plain(a.t)) + (c === ' ok' ? '<span class="tg-sr">, right answer</span>' : c === ' not' ? '<span class="tg-sr">, your answer</span>' : '') + '</span></button>'; }).join('') + '</div>';
    if (p != null) {
      var ok = z.a[p].ok, r = z.a.filter(function (a) { return a.ok; })[0];
      h += '<div class="tg-fb" tabindex="-1"><p><b>' + (ok ? 'Yes.' : 'Not quite.') + '</b> ' + rt(z.a[p].d || '', null, 1) + '</p>' + (ok ? '' : '<p>' + rt(r.d || '', null, 1) + '</p>') + '<button type="button" class="tg-wide main" data-qnext>' + (quiz.i + 1 < n ? 'Next question' : 'Finish') + '</button></div>';
    }
    return h;
  }
  function pick(i) {
    var z = zOf(), k = quiz.ks[quiz.i], ok = !!z.a[i].ok, r = store().rev[k] || { b: 0 }; quiz.picked = i; if (ok) quiz.right++;
    if (quiz.rnd) { redrawQuiz('.tg-fb'); return; }
    if (!quiz.rev) { if (!store().rev[k] || !ok) store().rev[k] = { b: 0, due: Date.now() + DAY }; }
    else if (!ok) store().rev[k] = { b: 0, due: Date.now() + DAY };
    else if (r.b + 1 < GAPS.length) store().rev[k] = { b: r.b + 1, due: Date.now() + GAPS[r.b + 1] * DAY };
    else store().rev[k] = { b: GAPS.length - 1, due: Date.now() + 90 * DAY };
    save(); redrawQuiz('.tg-fb');
  }
  function redrawQuiz(f) {
    var q = el.querySelector('#tg-quiz'), top = q.parentNode.querySelector('#tg-check') || q, x; q.innerHTML = quizHtml(); x = q.querySelector(f); if (x) x.focus({ preventScroll: true });
    if (f === '.tg-q') scrollToTop(top); else if (x && x.scrollIntoView) { x.scrollIntoView({ block: 'nearest' }); }
  }
  function scrollToTop(n) { var s = scroller(), b = el.querySelector('.tg-bar'), off = (parseFloat(el.style.getPropertyValue('--tg-t')) || 0) + (b && (all || !el.classList.contains('tight')) ? b.offsetHeight : 0) + 8, top = s === document.scrollingElement ? 0 : s.getBoundingClientRect().top; s.scrollTop += n.getBoundingClientRect().top - top - off; }
  function refresh() { return bar() + '<h2 tabindex="-1" class="tg-h">Refresh</h2><div id="tg-quiz">' + (quiz && quiz.ks.length ? quizHtml() : handsDue().length ? handCard(handsDue()[0]) : '<p class="tg-q">Nothing is waiting today.</p>') + '</div>'; }
  function quizMe() { return bar() + '<h2 tabindex="-1" class="tg-h">Quick quiz</h2><div id="tg-quiz">' + (quiz && quiz.ks.length ? quizHtml() : '<p class="tg-q">The lessons are still downloading.</p>') + '</div>'; }
  function someQuestions() { var a = []; Object.keys(G.lessons).forEach(function (k) { (G.lessons[k].z || []).forEach(function (z, i) { a.push([Math.random(), k + '#' + i]); }); }); return a.sort(function (x, y) { return x[0] - y[0]; }).slice(0, 5).map(function (x) { return x[1]; }); }
  /* skills live in the hands: one thing to do again after 7 days, 21 days, then every 90 */
  function handsDue() { var H = store().hand, now = Date.now(); return Object.keys(H).filter(function (k) { return H[k].due <= now && has(G.lessons, k) && G.lessons[k].pr && G.lessons[k].pr.length; }); }
  function handCard(k) { var L = G.lessons[k], o = L.pr[0]; return '<div class="tg-fact" id="tg-hand"><h3>Do it with your hands</h3><p><b>' + esc(curl(L.t)) + '</b></p><p>' + rt(o.t, null, 1) + (o.d ? ' ' + rt(o.d, null, 1) : '') + '</p><p class="tg-sub">' + rt(L.wh, null, 1) + '</p><div class="tg-pair"><button type="button" class="tg-wide main" data-hand="' + k + ':1">Did it</button><button type="button" class="tg-wide" data-hand="' + k + ':0">Not now</button></div></div>'; }
  /* ----- tools ----- */
  function clock(min) { if (min == null) return ''; min = ((Math.round(min) % 1440) + 1440) % 1440; var h = Math.floor(min / 60), m = min % 60; return (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM'); }
  function span(min) { min = Math.max(0, Math.round(min)); var h = Math.floor(min / 60), m = min % 60; return (h ? h + (h === 1 ? ' hour' : ' hours') : '') + (h && m ? ' ' : '') + (m || !h ? m + (m === 1 ? ' minute' : ' minutes') : ''); }
  function hm(min) { min = Math.round(min); return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + min % 60).slice(-2); }
  function toMin(s) { var a = /^(\d+):(\d+)/.exec(s || ''); return a ? +a[1] * 60 + +a[2] : null; }
  function today() { var p = zoneParts(new Date()); return { s: p.year + '-' + ('0' + p.month).slice(-2) + '-' + ('0' + p.day).slice(-2), m: p.hour * 60 + p.minute, mo: p.month }; }
  function toolHead(id, sub) { return bar() + '<h2 tabindex="-1" class="tg-h">' + TOOL[id][0] + '</h2>' + (sub ? '<p class="tg-sub">' + sub + '</p>' : ''); }
  function field(id, label, input) { return '<div class="tg-f"><label for="tg-' + id + '">' + label + '</label>' + input + '</div>'; }
  function srcLine(s) { return s && s.length ? '<p class="tg-foot">From ' + esc(srcNames(s)) + '.</p>' : ''; }

  /* my location */
  function ddm(x, pos, neg) { var a = Math.abs(x), d = Math.floor(a), m = (a - d) * 60; if (m >= 59.9995) { d++; m = 0; } return d + '° ' + m.toFixed(3) + '′ ' + (x < 0 ? neg : pos); }
  function feet(m) { var f = m * 3.28084; return f < 1000 ? Math.max(10, Math.round(f / 10) * 10) + ' feet' : (f / 5280).toFixed(1) + ' miles'; }
  function spoken(x, pos, neg) { var a = Math.abs(x).toFixed(5).split('.'); return a[0] + ' point ' + a[1].split('').join(' ') + ' ' + (x < 0 ? neg : pos); }
  function ago(t) { var m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'less than a minute ago' : m < 60 ? m + (m === 1 ? ' minute ago' : ' minutes ago') : (m = Math.round(m / 60)) + (m === 1 ? ' hour ago' : ' hours ago'); }
  /* a fix from this visit while it's fresh; otherwise the last one the phone kept */
  function fresh() { var g = geo || {}; return g.p && (g.busy || Date.now() - g.p.t < 6e5) ? g.p : null; }
  function here() { return fresh() || lastPos(); }
  function locText(p) { return 'My location: ' + p.lat.toFixed(5) + ', ' + p.lon.toFixed(5) + ' (' + ddm(p.lat, 'N', 'S') + ', ' + ddm(p.lon, 'E', 'W') + '), within about ' + feet(p.acc) + ', ' + (fresh() === p ? 'at ' + clock(p.at) : ago(p.t)) + '.'; }
  function location() {
    return toolHead('location', 'Your phone finds itself from satellites, with no signal needed. Stand where you can see the most sky.') + '<div id="tg-loc" aria-live="polite">' + locHtml() + '</div>';
  }
  function locHtml() {
    var h = '', g = geo || {}, p = fresh(), L = p ? null : lastPos(), D, gap;
    if (!p) {
      if (g.busy) h += '<p class="tg-wait" role="status">Looking for satellites. This can take a minute with no signal.</p>';
      else if (g.err) h += '<div class="tg-fact warn"><p>' + (g.err === 1 ? 'Location is turned off for this app. Turn it on in your phone’s settings, under privacy and location, then try again.' : g.err === 9 ? 'This phone won’t share its location with the app.' : 'No fix yet. Move out from under thick trees or away from a cliff, hold still, and try again.') + '</p><p>Calling 911 can still send a rough location by itself. Tell them the trail name and the last sign you passed.</p></div>';
      if (!g.busy) h += '<button type="button" class="tg-fwd solo" data-locate><span>' + (g.err ? 'Try again' : 'Find me') + '</span>' + svg('pin') + '</button>';
      if (L) { p = L; h += '<h3>Last known, ' + ago(L.t) + '</h3><p class="tg-sub">You may have moved since. Tell them how old these numbers are.</p>'; }
      if (!L) return h + (!g.busy && has(G.facts, 'coords') ? factBox('coords') : '');
    }
    D = G.tools.decl; gap = D && p.lat > 40.5 && p.lat < 47.8 && p.lon > -74 && p.lon < -66 ? D.k + D.lat * (p.lat - 44) + D.lon * (p.lon + 71) - 0.09 * (new Date().getFullYear() - 2027) : null;
    h += '<div class="tg-big"><p><small>Latitude</small><b>' + ddm(p.lat, 'North', 'South') + '</b><span>' + p.lat.toFixed(5) + '</span></p><p><small>Longitude</small><b>' + ddm(p.lon, 'East', 'West') + '</b><span>' + p.lon.toFixed(5) + '</span></p></div>' +
      '<p class="tg-sub" id="tg-locmsg">' + (L ? 'It was right to within about ' + feet(p.acc) + '.' : 'Right to within about ' + feet(p.acc) + ', at ' + clock(p.at) + '.' + (g.busy ? ' Still getting closer.' : p.acc > 150 ? ' That’s rough. Try again where you can see more sky.' : '')) + '</p>' + call('911', 'Call 911 and read these') +
      '<p class="tg-note">Say “latitude” and “longitude” and read every number. Degrees and minutes first, and the plain number if they ask for it.</p><div class="tg-pair"><button type="button" class="tg-wide" data-copyloc>Copy</button>' + (root.speechSynthesis ? '<button type="button" class="tg-wide" data-sayloc>Say it out loud</button>' : '') + (opt.openMap ? '<button type="button" class="tg-wide" data-map>Show on the map</button>' : '') + '</div>';
    if (gap) h += '<p class="tg-note">A compass here points about ' + Math.round(gap) + '° west of true north. <a href="#" data-go="compass">How to use that</a></p>';
    return h + (L ? '' : '<button type="button" class="tg-link" data-locate>Find me again</button>');
  }
  function locate(done) {
    if (!root.navigator || !navigator.geolocation) { geo = { err: 9 }; return done(); }
    if (geo && geo.id != null) navigator.geolocation.clearWatch(geo.id);
    var g = geo = { busy: 1, t0: Date.now() };
    function end() { if (g.p) save(); if (g.id != null) navigator.geolocation.clearWatch(g.id); clearTimeout(g.timer); g.id = null; g.busy = 0; if (geo === g && !dead) done(); }
    g.timer = setTimeout(function () { if (!g.p) g.err = 3; end(); }, 90000);
    g.id = navigator.geolocation.watchPosition(function (x) {
      var c = x.coords; if (!g.p || c.accuracy <= g.p.acc) g.p = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, at: today().m, t: Date.now() };
      if (g.p.t) { store().geo = { lat: g.p.lat, lon: g.p.lon, acc: g.p.acc, t: g.p.t }; }
      if (!g.kept) { g.kept = 1; save(); }
      if (c.accuracy <= 12 || Date.now() - g.t0 > 30000) end(); else if (geo === g && !dead) done();
    }, function (e) { if (!g.p) g.err = e.code || 2; end(); }, { enableHighAccuracy: true, timeout: 60000, maximumAge: 10000 });
    done();
  }

  /* light left */
  function spot() { var P = G.tools.places || PLACES; return cur.place === 'here' && geo && geo.p ? geo.p : P[cur.place === 'here' ? 0 : cur.place] || { lat: 44.27, lon: -71.3 }; }
  function sunOn(date, p) { var a = date.split('-'); return a.length === 3 ? sun(+a[0], +a[1], +a[2], p.lat, p.lon) : { set: null }; }
  function light() {
    var L = store().light || {}, P = G.tools.places || PLACES, t = today(), here = geo && geo.p, s;
    if (cur.place == null) {
      cur.place = here ? 'here' : L.place != null && P[L.place] ? L.place : 0; s = sunOn(t.s, spot()); cur.date = t.s; cur.start = hm(t.m);
      if (s.set != null && t.m > s.set - 90) { cur.date = new Date(Date.parse(t.s + 'T12:00:00Z') + DAY).toISOString().slice(0, 10); cur.start = '09:00'; } else if (t.m < s.rise) cur.start = '09:00';
    }
    return toolHead('light') + field('place', 'Where', '<select id="tg-place" data-light="place">' + (here ? '<option value="here"' + (cur.place === 'here' ? ' selected' : '') + '>Where I am now</option>' : '') + P.map(function (p, i) { return '<option value="' + i + '"' + (String(cur.place) === String(i) ? ' selected' : '') + '>' + esc(p.n) + '</option>'; }).join('') + '</select>') +
      (here ? '' : '<button type="button" class="tg-link" data-locsun>Use where I am</button>') + '<p class="tg-sub" id="tg-lsmsg" role="status"></p><div id="tg-now" aria-live="polite">' + nowHtml() + '</div>' +
      '<h3>When to turn around</h3><div class="tg-two">' + field('date', 'Day', '<input id="tg-date" type="date" data-light="date" value="' + cur.date + '">') + field('start', 'Start walking', '<input id="tg-start" type="time" data-light="start" value="' + cur.start + '">') + '</div><div id="tg-sun" aria-live="polite">' + sunHtml() + '</div>' +
      ((G.tools.light || {}).tips || []).map(function (x) { return '<p class="tg-note">' + rt(x) + '</p>'; }).join('') + srcLine((G.tools.light || {}).s);
  }
  function nowHtml() {
    var t = today(), s = sunOn(t.s, spot()), m = t.m, dark;
    if (s.set == null) return ''; dark = m >= s.set || m < s.dawn;
    return '<p class="tg-lead">Today, ' + (cur.place === 'here' ? 'where you are' : 'in ' + esc((G.tools.places || PLACES)[cur.place].n.replace(/ \(.*?\)/, ''))) + ': ' + (m < s.dawn || m >= s.dusk ? 'it’s dark' + (m < s.dawn ? ' until about ' + clock(s.dawn) : ' now') : m < s.rise ? 'sunrise in ' + span(s.rise - m) : m < s.set ? span(s.set - m) + ' until sunset' : 'the sun is down, ' + span(s.dusk - m) + ' of gray light left') + '.</p>' + day(s, m) + lightLevel(s, m);
  }
  function lightLevel(s, m) {
    var L = G.tools.light, id = m < s.dawn || m >= s.dusk ? 'dark' : s.set - m > 180 ? 'day' : s.set - m > 60 ? 'low' : 'last', x = L && L.levels.filter(function (y) { return y.id === id; })[0];
    return x ? '<p class="tg-note"><b>If you’re out there now:</b> ' + rt(x.t) + (x.go && has(G.cards, x.go[0]) ? ' <a href="#" data-go="' + x.go[0] + '">' + esc(curl(G.cards[x.go[0]].t)) + '</a>' : '') + '</p>' : '';
  }
  function day(s, now, turn) {
    function x(m) { return Math.max(0, Math.min(100, (m - s.dawn) / (s.dusk - s.dawn) * 100)).toFixed(1); }
    var off = now != null && (now < s.dawn || now >= s.dusk);
    return '<div class="tg-day' + (off ? ' off' : '') + '" aria-hidden="true"><span style="left:' + x(s.rise) + '%;right:' + (100 - x(s.set)).toFixed(1) + '%"></span>' + (now != null ? '<i style="left:' + x(now) + '%"></i>' : '') + (turn ? '<i class="turn" style="left:' + x(turn) + '%"></i>' : '') + '</div><dl class="tg-dl"><div><dt>Sunrise</dt><dd>' + clock(s.rise) + '</dd></div><div><dt>Sunset</dt><dd>' + clock(s.set) + '</dd></div><div><dt>Fully dark</dt><dd>' + clock(s.dusk) + '</dd></div></dl>';
  }
  function sunHtml() {
    var s = sunOn(cur.date, spot()), st = toMin(cur.start), by, turn; if (s.set == null || st == null) return ''; by = s.set - 60; turn = st + (by - st) / 2;
    return st < s.dawn ? '<p class="tg-sub">That’s before first light, which is about ' + clock(s.dawn) + '. Bring a headlamp.</p>' : by - st < 30 ? '<div class="tg-fact warn"><p>Starting at ' + clock(st) + ' leaves no time to walk out and back before dark.</p></div>' :
      '<div class="tg-fact"><h3>Turn around by ' + clock(turn) + '</h3><p>Wherever you are. If the way back takes as long as the way out, you’ll be done by ' + clock(by) + ', an hour before sunset.</p></div>';
  }

  /* cold and heat */
  function risk() {
    if (!cur.k) { var mo = today().mo; cur.k = mo >= 6 && mo <= 9 ? 'hot' : 'cold'; cur.t = { cold: 20, hot: 90 }; cur.w = { cold: 15, hot: 60 }; }
    var k = cur.k, c = k === 'cold';
    function sl(id, label, unit, lo, hi, v) { return '<div class="tg-sl"><label for="tg-' + id + '">' + label + ' <output id="tg-' + id + 'o">' + v + unit + '</output></label><div><button type="button" data-nudge="' + id + ':-1" aria-label="' + label + ' down">−</button><input id="tg-' + id + '" type="range" min="' + lo + '" max="' + hi + '" value="' + v + '" data-risk="' + id + '" aria-valuetext="' + v + unit + '"><button type="button" data-nudge="' + id + ':1" aria-label="' + label + ' up">+</button></div></div>'; }
    return toolHead('risk') + '<div class="tg-mode" role="group" aria-label="Cold or heat"><button type="button" data-k="cold" aria-pressed="' + c + '">Cold and wind</button><button type="button" data-k="hot" aria-pressed="' + !c + '">Heat and damp</button></div><div id="tg-risk" aria-live="polite">' + riskHtml() + '</div>' +
      (c ? sl('t', 'Temperature', '°F', -40, 60, cur.t.cold) + sl('w', 'Wind', ' mph', 0, 80, cur.w.cold) : sl('t', 'Temperature', '°F', 75, 110, cur.t.hot) + sl('w', 'Humidity', '%', 10, 100, cur.w.hot)) +
      (c ? '<p class="tg-note">The top of a mountain is colder and windier than the parking lot. Check the summit forecast, not the town’s.</p>' + nextPages(['hypothermia', 'frostbite', 'staying-warm'], 'If it catches someone') : '<p class="tg-note">' + esc((G.tools.heat || {}).note || '') + '</p>' + nextPages(['heat', 'drink'], 'If it catches someone')) + srcLine((c ? G.tools.windchill || {} : G.tools.heat || {}).s);
  }
  function riskHtml() {
    var c = cur.k === 'cold', t = cur.t[cur.k], w = cur.w[cur.k], v, T = G.tools, b = null, i, j, m = 0, W = T.windchill, H = T.heat;
    if (c) {
      v = Math.round(windChill(t, w));
      if (W && t < 15) { /* the official chart, always the colder column and the windier row */
        for (i = 0; i < W.temp.length - 1 && W.temp[i] > t; i++); for (j = 0; j < W.wind.length - 1 && W.wind[j] < w; j++); m = W.min[j][i];
      }
      if (W) b = W.bands.filter(function (x) { return x.id === (m ? 'f' + m : v > 32 ? 'mild' : 'cold'); })[0];
    } else { v = Math.round(heatIndex(t, w)); if (H) H.bands.forEach(function (x) { if (v >= x.from) b = x; }); }
    return '<p class="tg-num"><small>Feels like</small><b>' + String(v).replace('-', '−') + '°F</b></p>' + (b ? '<div class="tg-lead' + (m || !c && v >= 90 ? ' urgent' : '') + '"><b>' + esc(b.n) + '.</b> ' + rt(b.t) + '</div>' : '');
  }

  /* make water safe */
  function waterHelp(v) {
    var W = G.tools.water, n = W.nodes[v.n || W.start], h = toolHead('water-help');
    if (n.q) return h.replace(/<h2[^]*$/, '') + '<p class="tg-eye">' + TOOL['water-help'][0] + '</p><h2 tabindex="-1" class="tg-h">' + esc(curl(n.q)) + '</h2>' + (n.d ? '<p class="tg-sub">' + rt(n.d) + '</p>' : '') + '<div class="tg-paths">' + n.a.map(function (a) { return '<button type="button" data-node="' + esc(a[1]) + '">' + esc(curl(a[0])) + svg('go') + '</button>'; }).join('') + '</div>';
    return h.replace(/<h2[^]*$/, '') + '<p class="tg-eye">' + TOOL['water-help'][0] + '</p><h2 tabindex="-1" class="tg-h">' + esc(curl(n.t)) + '</h2><ol class="tg-steps" role="list">' + n.p.map(function (s) { return '<li><div><p>' + rt(s) + '</p></div></li>'; }).join('') + '</ol>' + (n.nt ? '<p class="tg-note">' + rt(n.nt) + '</p>' : '') + nextPages(n.go, 'How to do it') + '<button type="button" class="tg-link" data-node="">Start again</button>' + srcLine((n.s || []).length ? n.s : W.s);
  }

  /* packing list */
  function pack() {
    var P = G.tools.packing, S = store().pack, all = [], on = S.on = Array.isArray(S.on) ? S.on : [], h;
    h = P.lists.filter(function (l) { return l.id !== 'base' && on.indexOf(l.id) >= 0; }).sort(function (a, b) { return on.indexOf(b.id) - on.indexOf(a.id); }).concat(P.lists.filter(function (l) { return l.id === 'base'; })).map(function (g) {
      return '<h3>' + esc(curl(g.n)) + '</h3><div class="tg-ticks">' + g.items.map(function (x) { var k = g.id + ':' + x.t; all.push(k); return tick('pack', k, rt(x.t), x.d ? rt(x.d) : ''); }).join('') + '</div>'; }).join('');
    cur.all = all;
    return toolHead('pack') + '<fieldset class="tg-adds"><legend>What kind of trip? Pick any that fit.</legend>' + P.lists.filter(function (l) { return l.id !== 'base'; }).map(function (l) { var o = on.indexOf(l.id) >= 0; return '<button type="button" data-pk="' + l.id + '" aria-pressed="' + o + '">' + (o ? svg('yes') : '') + esc(curl(l.n)) + '</button>'; }).join('') + '</fieldset><p class="tg-packed" id="tg-packed" role="status">' + packed() + '</p>' + h + '<button type="button" class="tg-link" data-unpack>Untick everything</button>' + srcLine(P.s);
  }
  function packed() { var t = store().pack.t || {}, n = cur.all.filter(function (k) { return t[k]; }).length; return n === cur.all.length ? 'All ' + n + ' packed.' : n + ' of ' + cur.all.length + ' packed'; }

  /* trip plan */
  function plan() {
    var P = G.tools.plan, S = store().plan, C = callFor();
    function fl(f) {
      var a = 'id="tg-p-' + f.id + '" data-plan="' + f.id + '"' + (f.h ? ' aria-describedby="tg-h-' + f.id + '"' : ''), v = esc(S[f.id] || ''), ph = f.ph && /text|area|tel/.test(f.k) ? ' placeholder="' + esc(curl(f.ph)) + '"' : '';
      return '<div class="tg-f"><label for="tg-p-' + f.id + '">' + esc(curl(f.n)) + '</label>' + (f.h ? '<small id="tg-h-' + f.id + '">' + esc(curl(f.h)) + '</small>' : '') + (f.k === 'area' ? '<textarea rows="2" ' + a + ph + '>' + v + '</textarea>' : '<input type="' + (f.k || 'text') + '" ' + a + ph + ' value="' + v + '">') + '</div>';
    }
    function grp(g, t) { var f = P.fields.filter(function (x) { return x.g === g; }); return f.length ? '<h3>' + t + '</h3>' + f.map(fl).join('') : ''; }
    var extra = P.fields.filter(function (f) { return f.g === 'more'; });
    return toolHead('plan', 'Send this to someone who will notice if you’re late. It stays on this phone until you share it.') + '<form class="tg-form" data-planform>' + grp('who', 'Who') + '<h3>Where</h3>' +
      field('state', 'State', '<select id="tg-state" data-planstate><option value="">Pick one</option>' + P.call.map(function (c) { return '<option' + (S.state === c.st ? ' selected' : '') + ' value="' + c.st + '">' + STATES[c.st] + '</option>'; }).join('') + '</select>') + P.fields.filter(function (x) { return x.g === 'where'; }).map(fl).join('') + grp('when', 'When') +
      (extra.length ? '<details' + (extra.some(function (f) { return S[f.id]; }) ? ' open' : '') + '><summary>More that helps searchers</summary>' + extra.map(fl).join('') + '</details>' : '') + '</form>' +
      '<details><summary>What they should do if you’re late</summary><p class="tg-sub">This goes out with your plan.</p><ol class="tg-steps" role="list">' + P.late.map(function (s) { return '<li><div><p>' + rt(s.t) + '</p></div></li>'; }).join('') + '</ol><div id="tg-callfor">' + C + '</div></details><p class="tg-sub tg-line" id="tg-plan0"' + (planned() ? ' hidden' : '') + '>Fill in a name or a place, and buttons to share it appear here.</p><button type="button" class="tg-link" data-clearplan' + (planned() ? '' : ' hidden') + '>Clear the plan</button>' + srcLine(P.s) +
      '<div class="tg-next tg-share" id="tg-share"' + (planned() ? '' : ' hidden') + '><p class="tg-sub" id="tg-msg" role="status"></p><button type="button" class="tg-prev wide" data-copyplan>Copy</button><button type="button" class="tg-fwd" data-share><span>Share the plan</span></button></div>';
  }
  /* something worth sending: a name or a place at the least */
  function planned() { var S = store().plan; return G.tools.plan.fields.some(function (f) { return f.g !== 'more' && String(S[f.id] || '').trim(); }); }
  function callFor(text) {
    var c = G.tools.plan.call.filter(function (x) { return x.st === store().plan.state; })[0]; if (!c) return '';
    if (text) return '\n\nIN ' + STATES[c.st].toUpperCase() + '\n' + plain(c.t) + (c.n.length ? '\nFrom another state, where 911 can’t help:\n' + c.n.map(function (n) { return n[0] + ': ' + n[1]; }).join('\n') + '\n(Numbers checked ' + G.checked + ')' : '');
    return '<h3>In ' + STATES[c.st] + '</h3><p>' + rt(c.t) + '</p>' + (c.n.length ? '<p class="tg-sub">From another state, where 911 can’t help. Checked ' + esc(G.checked) + '.</p><ul class="tg-tel" role="list">' + c.n.map(function (n) { return '<li><a href="tel:+1' + n[1].replace(/\D/g, '') + '"><span>' + esc(n[0]) + '</span> <b class="tg-nb">' + esc(n[1]) + '</b></a></li>'; }).join('') + '</ul>' : '');
  }
  function nice(f, v) { if (f.k === 'time') return clock(toMin(v)); if (f.k === 'date') { var a = v.split('-'); return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(+a[0], a[1] - 1, +a[2]))); } return v.trim(); }
  function planText() { var P = G.tools.plan, S = store().plan; return 'TRIP PLAN\n' + P.fields.filter(function (f) { return S[f.id]; }).map(function (f) { return f.n + ': ' + nice(f, S[f.id]); }).join('\n') + '\n\nIF WE’RE LATE\n' + P.late.map(function (s, i) { return (i + 1) + '. ' + plain(s.t); }).join('\n') + callFor(1); }
  function copy(t, msg) {
    function done(ok) { var m = el.querySelector(msg); if (m) m.textContent = ok ? 'Copied. Paste it into a message.' : 'This phone wouldn’t copy it. Press and hold the text instead.'; }
    function old() { var a = document.createElement('textarea'), ok = false; a.value = t; a.setAttribute('readonly', ''); a.className = 'tg-sr'; el.appendChild(a); a.select(); try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); done(ok); }
    if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { done(true); }, old); else old();
  }

  /* this month */
  function month(n) { var m = G.tools.months; return m ? m[n || today().mo] || null : null; }
  function monthPage(v) {
    var n = v.n || today().mo, m = month(n), h = toolHead('month').replace(/<h2[^]*$/, ''), a = month(n % 12 + 1), b = month((n + 10) % 12 + 1); if (!m) return h;
    return h + '<p class="tg-eye">New England</p><h2 tabindex="-1" class="tg-h">' + esc(m.title) + '</h2>' + (m.sub ? '<p class="tg-lead">' + rt(m.sub) + '</p>' : '') + field('month', 'Month', '<select id="tg-month" data-monthpick>' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(month).map(function (i) { return '<option value="' + i + '"' + (i === n ? ' selected' : '') + '>' + esc(month(i).title) + '</option>'; }).join('') + '</select>') + '<ul class="tg-month" role="list">' + m.items.map(function (x) { var g = [].concat(x.go || [])[0]; return '<li><h3>' + rt(x.t) + '</h3><p>' + rt(x.d || '') + '</p>' + (g ? '<button type="button" class="tg-link" data-go="' + g + '">' + esc(curl(titleOf(g))) + '</button>' : '') + '</li>'; }).join('') + '</ul>' +
      '<div class="tg-pair">' + (b ? '<button type="button" class="tg-wide" data-month="' + ((n + 10) % 12 + 1) + '">' + b.title + '</button>' : '') + (a ? '<button type="button" class="tg-wide" data-month="' + (n % 12 + 1) + '">' + a.title + '</button>' : '') + '</div>' + srcLine(m.items.reduce(function (s, x) { (x.s || []).forEach(function (i) { if (s.indexOf(i) < 0) s.push(i); }); return s; }, []));
  }

  /* CPR beat: 110 a minute, counted to 30 */
  function beatBox(small) { return '<div class="tg-beat' + (small ? ' small' : '') + '"><div class="tg-pulse" aria-hidden="true"><b>' + (beat && beat.n || 110) + '</b><small>' + (beat ? 'push' : 'a minute') + '</small></div><button type="button" class="tg-fwd solo" data-beat aria-pressed="' + !!beat + '"><span>' + (beat ? 'Stop the beat' : 'Start the beat') + '</span></button></div>'; }
  function beatPage() { return toolHead('beat', 'Push down on every beat. That’s 110 a minute, inside the 100 to 120 that CPR needs.') + beatBox() + '<p class="tg-sub">Can’t hear it? Turn up the volume and turn off silent mode.</p>' + held() + (has(G.cards, 'cpr') ? rows(row('cpr', G.cards.cpr.t, 'Where to push and how deep', 'aid', 1)) : ''); }
  /* an iPhone on silent plays nothing unless the page says it is playing on purpose */
  function sound() { try { root.navigator.audioSession.type = beat || all ? 'playback' : 'auto'; } catch (e) { /* only newer iPhones have it */ } }
  /* the screen stays on while the beat or the reading runs, and on step pages for ten minutes after the last touch */
  function wake() {
    var left = touched + 6e5 - Date.now(), on = !dead && !document.hidden && (beat || all || left > 0 && !!el.querySelector('.tg-screen')), W = root.navigator && navigator.wakeLock;
    clearTimeout(nap); nap = on && !beat && !all ? setTimeout(wake, left + 50) : 0;
    if (!on) { if (lock) { lock.release().catch(function () {}); lock = null; } return; }
    if (lock || asking) return; if (!W) { nolock = true; return hint(); } asking = true;
    W.request('screen').then(function (l) { asking = false; nolock = false; lock = l; if (l.addEventListener) l.addEventListener('release', function () { if (lock === l) lock = null; }); hint(); if (dead || document.hidden) wake(); }, function () { asking = false; if (!document.hidden) { nolock = true; hint(); } });
  }
  function hint() { var x = el.querySelector('.tg-held'); if (x) x.hidden = !nolock; }
  function touch() { touched = Date.now(); if (cur && el.querySelector('.tg-screen')) wake(); }
  function beatShow() {
    var b = el.querySelector('[data-beat]'), r = el.querySelector('.tg-pulse'); if (!b) return; b.setAttribute('aria-pressed', !!beat); b.firstChild.textContent = beat ? 'Stop the beat' : 'Start the beat';
    r.firstChild.textContent = beat ? beat.n || 1 : 110; r.lastChild.textContent = beat ? 'push' : 'a minute';
  }
  function beatStop() {
    if (!beat) return; clearTimeout(beat.timer); if (beat.ctx) beat.ctx.close().catch(function () {}); beat = null; sound(); wake(); beatShow();
  }
  function beatStart() {
    var A = root.AudioContext || root.webkitAudioContext, gap = 60 / 110;
    beat = { ctx: null, timer: 0, n: 0 }; sound(); try { if (A) { beat.ctx = new A(); if (beat.ctx.resume) beat.ctx.resume(); } } catch (e) { beat.ctx = null; }
    wake(); beatShow(); var me = beat, next = performance.now() + 100;
    (function tickOn() {
      if (beat !== me) return; var n = me.n = me.n % 30 + 1, ring = el.querySelector('.tg-pulse'); if (ring) { ring.firstChild.textContent = n; ring.classList.remove('on'); void ring.offsetWidth; ring.classList.add('on'); }
      if (me.ctx) { var o = me.ctx.createOscillator(), g = me.ctx.createGain(), t = me.ctx.currentTime; o.frequency.value = n === 30 ? 1320 : 880; g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09); o.connect(g); g.connect(me.ctx.destination); o.start(t); o.stop(t + 0.1); }
      next += gap * 1000; if (next < performance.now() - 1000) next = performance.now() + gap * 1000; me.timer = setTimeout(tickOn, Math.max(0, next - performance.now()));
    })();
  }

  /* ----- moving around ----- */
  function scroller() { var e = el; while (e && e !== document.body) { var o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) return e; e = e.parentElement; } return document.scrollingElement; }
  function hush() { turn++; clearTimeout(hold); clearInterval(says.dog); if (talking) { talking = false; root.speechSynthesis.cancel(); } }
  function isSteps(v) { var id = parentOf(v.id || ''); return v.q == null && has(G.cards, id) && stepwise({ id: id, full: v.full }); }
  function lastOf(v) { return isSteps(v) && paths(G.cards[parentOf(v.id)])[v.path || 0].steps.length; }
  /* remember the step; forget it once someone walks away from the last screen */
  function keepPlace(was, v) {
    var L = store().last;
    if (was && L && L.id === parentOf(was.id || '') && lastOf(was) && was.step > lastOf(was) && /^(emergency|learn|t:.*)$/.test(v.id || '')) { delete store().last; save(); }
    if (v.step > 0 && v.step <= lastOf(v)) { store().last = { id: parentOf(v.id), path: v.path || 0, step: v.step, t: Date.now(), title: curl(G.cards[parentOf(v.id)].t) }; save(); }
  }
  function html(v) {
    var id = v.id;
    if (v.q != null) return answer(v);
    if (!id || id === 'emergency') return emergency(); if (id === 'learn') return learn(); if (id === 'tools') return tools(); if (id === 'pages') return pages(); if (id === 'refresh') return refresh(); if (id === 'quiz') return quizMe(); if (id === 'about') return about();
    if (id[0] === '#') return section(id.slice(1)); if (id.slice(0, 2) === 't:') return group(id.slice(2)); if (id.slice(0, 2) === 'k:') return skill(id.slice(2));
    if (has(TOOL, id)) return { location: location, light: light, risk: risk, 'water-help': waterHelp, pack: pack, plan: plan, beat: beatPage, month: monthPage }[id](v);
    if (has(G.lessons, id)) return lesson(id);
    return page(v);
  }
  function draw(v, focus) {
    hush(); if (!(beat && cur && v.q == null && cur.q == null && parentOf(v.id || '') === parentOf(cur.id || ''))) beatStop(); keepPlace(cur, v); if (all && !isSteps(v)) { all = false; sound(); } cur = v; touched = Date.now();
    if (has(G.lessons, v.id) && G.lessons[v.id].z) { if (!quiz || quiz.rev || quiz.of !== v.id) { startQuiz(G.lessons[v.id].z.map(function (z, i) { return v.id + '#' + i; })); quiz.of = v.id; } }
    if (v.id === 'refresh' && (!quiz || !quiz.rev || quiz.rnd || quiz.i >= quiz.ks.length && v.y == null)) startQuiz(due().slice(0, 6), true);
    if (v.id === 'quiz' && (!quiz || !quiz.rnd || v.y == null)) { startQuiz(someQuestions(), true); quiz.rnd = true; }
    if (!dir) el.removeAttribute('data-dir'); else el.setAttribute('data-dir', dir); dir = '';
    el.innerHTML = html(v); el.classList.toggle('reading', all); if (opt.onSide) opt.onSide(tab === 'learn' ? 'learn' : 'help');
    var s = scroller(); if (s) s.scrollTop = v.y || 0; fit();
    /* big text on a tiny phone: the words of the step come first, the bars are one scroll up */
    if (v.y == null && v.q == null && el.classList.contains('tight')) { var sh = el.querySelector('.tg-step .tg-h'); if (sh) scrollToTop(sh); }
    /* after a question, the answer's title is what must be seen, not the box with their own words */
    if (v.y == null && v.q != null) { var at = el.querySelector('.tg-h'); if (at && (root.innerHeight < 700 || at.getBoundingClientRect().top > root.innerHeight * 0.45)) scrollToTop(at); }
    if (focus !== false) { var t = all ? el.querySelector('.tg-stop') : el.querySelector('.tg-h'); if (t) t.focus({ preventScroll: true }); }
    if (cur.s) live(true);
    if (all) readOn(); wake(); see();
  }
  /* the small 911 goes away while a big call button is in view */
  function see() {
    if (watch) { watch.disconnect(); watch = null; } var m = el.querySelector('.tg-mini'), big = el.querySelectorAll('.tg-callnow[href="tel:911"], .tg-call .tg-911'), on = [], nx = el.querySelector('.tg-next'); if (!m || !big.length || !root.IntersectionObserver) return;
    watch = new IntersectionObserver(function (x) { x.forEach(function (e) { var i = on.indexOf(e.target); if (e.isIntersecting && i < 0) on.push(e.target); else if (!e.isIntersecting && i >= 0) on.splice(i, 1); }); m.classList.toggle('away', on.length > 0); }, { threshold: 0.9, rootMargin: '0px 0px -' + Math.round((parseFloat(el.style.getPropertyValue('--tg-b')) || 0) + (nx && !el.classList.contains('tight') ? nx.offsetHeight : 0)) + 'px 0px' });
    [].forEach.call(big, function (b) { watch.observe(b); });
  }
  /* the Next button sits at the bottom edge of what can be seen: above the app's own bottom bar if it has one */
  function fit() {
    var s = scroller(), doc = s === document.scrollingElement, r = doc ? null : s.getBoundingClientRect(), low = doc ? root.innerHeight : Math.min(r.bottom, root.innerHeight), up = el.getBoundingClientRect().top - (doc ? 0 : r.top) + (doc ? root.scrollY : s.scrollTop), b = 0, x = document.elementFromPoint(root.innerWidth / 2, low - 2), t0 = doc ? 0 : Math.max(0, r.top), y = document.elementFromPoint(root.innerWidth / 2, t0 + 2), tp = 0;
    while (y && y !== document.body && !y.contains(el) && !el.contains(y)) { var q = getComputedStyle(y).position; if (q === 'fixed' || q === 'sticky') { tp = Math.max(0, y.getBoundingClientRect().bottom - t0); break; } y = y.parentElement; }
    el.style.setProperty('--tg-t', tp + 'px');
    while (x && x !== document.body && !x.contains(el) && !el.contains(x)) { var p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') { b = Math.max(0, low - x.getBoundingClientRect().top); break; } x = x.parentElement; }
    el.style.setProperty('--tg-b', b + 'px'); el.style.setProperty('--tg-h', Math.max(0, low - (doc ? 0 : r.top) - up - b) + 'px');
    var nx = el.querySelector('.tg-next'), k = el.querySelector('.tg-bar'), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    /* no room between the bars for the words: let the bars scroll away */
    el.classList.toggle('tight', !!nx && low - t0 - tp - b - nx.offsetHeight - (k ? k.offsetHeight : 0) < 11 * rem);
    el.style.setProperty('--tg-m', ((nx ? nx.offsetHeight : 0) + (k ? k.offsetHeight : 0)) + 'px');
  }
  function go(v) { if (cur) { var s = scroller(); cur.y = s ? s.scrollTop : 0; stack.push(cur); } draw(v); }
  function back() { if (!stack.length) return false; draw(stack.pop()); syncTab(); return true; }
  /* the Back button in the bar leaves the steps in one tap, to where the page opened. The arrow beside Next goes one step back */
  function leave() { var id = cur.step ? parentOf(cur.id) : ''; while (id && stack.length) { var s = stack[stack.length - 1]; if (s.q != null || !s.step || parentOf(s.id || '') !== id) break; stack.pop(); } return back(); }
  function syncTab() { if (!stack.length && cur && ['emergency', 'learn'].indexOf(cur.id) >= 0 && tab !== cur.id) { tab = cur.id; draw(cur); } }
  function toTab(t) { tab = t; stack = t === 'emergency' ? [] : []; draw({ id: t }); }
  function open(x) { /* a page, fact, lesson, tool, front page, '#section', a page with its path ('thin-ice#1'), or a plain question */
    x = x == null ? '' : String(x).trim(); if (has(TOOLID, x)) x = TOOLID[x]; var p = /^([a-z0-9-]+)#(\d+)$/.exec(x);
    if (x === 'last') { var L = lastOn(); return L ? { id: L.id, path: L.path, step: L.step } : { id: 'emergency' }; }
    if (!x) return { id: 'emergency' };
    if (['emergency', 'learn', 'tools', 'pages', 'refresh', 'quiz', 'about'].indexOf(x) >= 0 || has(G.cards, x) || has(G.facts, x) || has(G.lessons, x) || has(TOOL, x) && toolOn(x)) return { id: x };
    if (p && has(G.cards, p[1])) return { id: p[1], path: Math.min(+p[2] - 1, Math.max(0, paths(G.cards[p[1]]).length - 1)), step: 1 };
    if (x[0] === '#' && G.sections.some(function (s) { return s.id === x.slice(1); }) || x.slice(0, 2) === 't:' && has(G.triage.groups, x.slice(2)) || x.slice(0, 2) === 'k:' && G.skills.some(function (s) { return s.id === x.slice(2); })) return { id: x };
    return { q: x };
  }
  function say(parts, done) { /* an utterance nobody holds on to can be lost before it ends */
    var S = root.speechSynthesis; if (S.speaking || S.pending) S.cancel(); talking = true;
    says = parts.map(function (t, i) { var u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = 0.95; if (i === parts.length - 1) u.onend = u.onerror = done; S.speak(u); return u; });
  }
  function wordsOf(q) {
    var a = el.querySelector('article'); return !a ? [] : [].filter.call(a.querySelectorAll('h2, h3, p, li, summary' + (q || '')), function (p) { return !p.closest('figure, .tg-rows, .tg-chips, .tg-sources, .tg-search, #tg-quiz, .tg-count, .tg-held') && !(p.tagName === 'LI' && p.querySelector('p')) && !p.closest('details:not([open])'); }).map(function (p) { return p.textContent; });
  }
  function speak(b) { if (root.speechSynthesis) say(wordsOf(), function () { if (talking) { talking = false; if (b) label(b, 0); } }); }
  /* read this screen, wait, go on. A phone with no voice still gets time to read each step */
  function readOn() {
    var S = root.speechSynthesis, mine = turn, t0 = Date.now(), parts = wordsOf(', .tg-paths button'), n = parts.join(' ').split(/\s+/).length, o = cur.step && cur.step <= lastOf(cur) ? paths(G.cards[parentOf(cur.id)])[cur.path || 0].steps[cur.step - 1] : null, quiet = 0, over = false;
    function done() {
      if (over || !all || mine !== turn) return; over = true; clearInterval(says.dog); talking = false; touched = Date.now();
      if (!el.querySelector('[data-next]')) { if (!el.querySelector('.tg-paths')) endAll(); return; }
      hold = setTimeout(function () { if (all && mine === turn && !document.hidden) { dir = 'next'; forward(); } }, Math.max(o && parentOf(cur.id) === 'cpr' && /push/i.test(o.t) ? 8000 : 4000, n * 330 - (Date.now() - t0)));
    }
    say(parts, done); says.dog = setInterval(function () { if (S.speaking || S.pending) quiet = 0; else if (++quiet > 3) done(); }, 1000);
  }
  function endAll() { all = false; hush(); sound(); cur.y = (scroller() || {}).scrollTop || 0; draw(cur, false); var h = el.querySelector('.tg-h'); if (h) h.focus({ preventScroll: true }); }
  function forward() { go({ id: parentOf(cur.id), path: cur.path || 0, step: (cur.step || 1) + 1, direct: cur.direct }); }
  function label(b, on) { b.setAttribute('aria-pressed', !!on); b.innerHTML = svg(on ? 'stop' : 'say') + '<span' + (b.classList.contains('icon') ? ' class="tg-sr"' : '') + '>' + (on ? 'Stop reading' : 'Read it aloud') + '</span>'; }
  function put(id, h) { var x = el.querySelector(id); if (x) x.innerHTML = h; }
  function onClick(e) {
    var b = e.target.closest('button, a[data-go], a[data-forget]'), d; if (!b || !el.contains(b)) return; d = b.dataset; if (b.tagName === 'A') e.preventDefault();
    if ('back' in d) { if (!leave()) { if (opt.close) opt.close(); else toTab('emergency'); } }
    else if ('resume' in d) { var L = lastOn(); if (L) go({ id: L.id, path: L.path, step: L.step }); }
    else if ('stop' in d) endAll();
    else if ('all' in d) { all = true; sound(); draw(cur); }
    else if (d.tab) toTab(d.tab);
    else if ('go' in d) {
      var to = open(d.go), cP; if (!('direct' in d) && /^t:/.test(cur.id || '') && to.id && has(G.cards, to.id)) { var lb = b.querySelector('b'); if (lb && lb.textContent !== curl(G.cards[to.id].t)) to.eye = lb.textContent; }
      if ('direct' in d && to.step == null && has(G.cards, to.id)) { to.direct = 1; cP = paths(G.cards[to.id]); if (cP.length === 1) to.step = firstDo(cP[0]); }
      go(to); if ('find' in d) find();
    }
    else if ('path' in d) go({ id: parentOf(cur.id), path: +d.path, step: cur.direct ? firstDo(paths(G.cards[parentOf(cur.id)])[+d.path]) : 1, direct: cur.direct });
    else if ('next' in d) { if (Date.now() - lastNext < 250) return; lastNext = Date.now(); dir = 'next'; forward(); }
    else if ('prev' in d) { var pv = stack[stack.length - 1], want = cur.step - 1, one = paths(G.cards[parentOf(cur.id)]).length === 1; dir = 'prev'; if (pv && pv.q == null && parentOf(pv.id || '') === cur.id && ((pv.step || (one ? 1 : 0)) === want)) back(); else draw(want < 1 || want === 1 && one && !cur.direct ? { id: cur.id } : { id: cur.id, path: cur.path, step: want, direct: cur.direct }); }
    else if ('restart' in d) go(paths(G.cards[cur.id]).length === 1 ? { id: cur.id } : { id: cur.id, path: cur.path, step: 1 });
    else if (d.mode) { all = false; hush(); sound(); go({ id: parentOf(cur.id), full: d.mode === 'full' }); }
    else if (d.sp) { hush(); beatStop(); if (opt.openSpecies) opt.openSpecies(d.sp); }
    else if ('say' in d) { if (b.getAttribute('aria-pressed') === 'true') { hush(); label(b, 0); } else { label(b, 1); var w = b; b.style.display = 'none'; speak(w); b.style.display = ''; } }
    else if ('clear' in d) { var q = el.querySelector('#tg-q'); q.value = ''; q.focus(); b.hidden = true; live(); }
    else if (d.pick) pick(+d.pick);
    else if ('qnext' in d) { quiz.i++; if (quiz.i >= quiz.ks.length && !quiz.rev) { store().done[quiz.of] = Date.now(); if (!store().hand[quiz.of]) store().hand[quiz.of] = { b: 0, due: Date.now() + 7 * DAY }; save(); } mix(); redrawQuiz('.tg-q'); }
    else if ('more' in d) { startQuiz(someQuestions(), true); quiz.rnd = true; redrawQuiz('.tg-q'); }
    else if (d.hand) { var hk = d.hand.split(':'), hh = store().hand[hk[0]]; if (hk[1] === '1') { hh.b++; hh.due = Date.now() + (hh.b === 1 ? 21 : 90) * DAY; } else hh.due = Date.now() + 3 * DAY; save(); put('#tg-hand', '<p role="status">' + (hk[1] === '1' ? 'Good. It will come back in ' + (hh.b === 1 ? '3 weeks' : '3 months') + '.' : 'It will ask again in a few days.') + '</p>'); }
    else if ('again' in d) { var of = quiz.of; startQuiz(quiz.ks); quiz.of = of; redrawQuiz('.tg-q'); }
    else if ('forget' in d) { if (b.dataset.sure) { forget(); draw({ id: 'learn' }); } else { b.dataset.sure = 1; b.textContent = 'Tap again to clear lessons, lists and your trip plan'; } }
    else if ('beat' in d) { if (beat) beatStop(); else beatStart(); }
    else if ('locate' in d) find();
    else if ('copyloc' in d) { copy(locText(here()), '#tg-locmsg'); }
    else if ('sayloc' in d) { var S = root.speechSynthesis, u = new SpeechSynthesisUtterance('Latitude ' + spoken(here().lat, 'north', 'south') + '. Longitude ' + spoken(here().lon, 'east', 'west') + '.'); u.rate = 0.8; S.cancel(); talking = true; S.speak(u); }
    else if ('map' in d) opt.openMap({ lat: here().lat, lon: here().lon });
    else if ('locsun' in d) { put('#tg-lsmsg', 'Looking for satellites.'); locate(function () { if (cur.id !== 'light') return; if (geo.p) { cur.place = 'here'; draw(cur, false); } else if (!geo.busy) put('#tg-lsmsg', 'No location. Pick the nearest place instead.'); }); }
    else if (d.k) { cur.k = d.k; draw(cur, false); el.querySelector('[data-k="' + d.k + '"]').focus({ preventScroll: true }); }
    else if (d.nudge) { var a = d.nudge.split(':'), r = el.querySelector('[data-risk="' + a[0] + '"]'); r.value = +r.value + +a[1]; riskIn(r); }
    else if ('node' in d) { if (d.node) go({ id: 'water-help', n: d.node }); else draw({ id: 'water-help' }); }
    else if (d.pk) { var on = store().pack.on, at = on.indexOf(d.pk); if (at < 0) on.push(d.pk); else on.splice(at, 1); save(); draw(cur, false); el.querySelector('[data-pk="' + d.pk + '"]').focus({ preventScroll: true }); }
    else if ('unpack' in d) { store().pack.t = {}; save(); draw(cur); }
    else if (d.month) draw({ id: 'month', n: +d.month });
    else if (('copyplan' in d || 'share' in d) && !planned()) put('#tg-msg', 'Nothing is filled in yet.');
    else if ('copyplan' in d) copy(planText(), '#tg-msg');
    else if ('share' in d) { if (root.navigator && navigator.share) navigator.share({ title: 'Trip plan', text: planText() }).catch(function () {}); else copy(planText(), '#tg-msg'); }
    else if ('clearplan' in d) { store().plan = {}; save(); draw(cur); }
  }
  function riskIn(r) { var k = r.dataset.risk, u = k === 't' ? '°F' : cur.k === 'cold' ? ' mph' : '%'; cur[k][cur.k] = +r.value; r.setAttribute('aria-valuetext', r.value + u); el.querySelector('#tg-' + k + 'o').textContent = r.value + u; put('#tg-risk', riskHtml()); }
  function find() { locate(function () { if (cur.id === 'location') put('#tg-loc', locHtml()); }); }
  var typing = 0;
  function onInput(e) {
    var t = e.target, d = t.dataset; if (!d) return;
    if (t.id === 'tg-q') { var cl = el.querySelector('.tg-clear'); if (cl) cl.hidden = !t.value; if (el.querySelector('#tg-live')) { clearTimeout(typing); typing = setTimeout(function () { if (!dead) live(); }, 120); } return; }
    if (d.risk) riskIn(t);
    else if (d.plan) { store().plan[d.plan] = t.value; save(); var sh = el.querySelector('#tg-share'); if (sh && sh.hidden === planned()) { sh.hidden = !planned(); el.querySelector('#tg-plan0').hidden = planned(); el.querySelector('[data-clearplan]').hidden = !planned(); fit(); } }
    else if ('monthpick' in d) { draw({ id: 'month', n: +t.value }, false); var mp = el.querySelector('#tg-month'); if (mp) mp.focus({ preventScroll: true }); }
    else if ('planstate' in d) { store().plan.state = t.value; save(); put('#tg-callfor', callFor()); }
    else if (d.light && t.value !== '') { cur[d.light] = t.value; if (d.light === 'place' && t.value !== 'here') { store().light = { place: +t.value }; save(); } put('#tg-sun', sunHtml()); if (d.light === 'place') put('#tg-now', nowHtml()); }
    else if (d.pack) { var P = store().pack; P.t = P.t || {}; if (t.checked) P.t[d.pack] = 1; else delete P.t[d.pack]; save(); put('#tg-packed', packed()); }
    else if (d.tick) { if (t.checked) store().tick[d.tick] = 1; else delete store().tick[d.tick]; save(); }
  }
  function onSubmit(e) { e.preventDefault(); clearTimeout(typing); var i = e.target.querySelector('#tg-q'), v = i && i.value.trim(); if (!i) return; if (!v) { i.focus(); return; } i.blur(); if (cur.q != null) draw({ q: v }); else go({ q: v }); }
  el.addEventListener('click', onClick); el.addEventListener('submit', onSubmit); el.addEventListener('input', onInput);
  function onKey(e) { touch(); if (e.key === 'Escape' && cur && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { if (all) endAll(); else back(); } }
  el.addEventListener('keydown', onKey); el.addEventListener('pointerdown', touch);
  function onHide() { if (document.hidden) { if (all) endAll(); else hush(); wake(); } else { if (beat && beat.ctx && beat.ctx.resume) beat.ctx.resume().catch(function () {}); touch(); } }
  document.addEventListener('visibilitychange', onHide); root.addEventListener('resize', fit);

  var first = null, f = load(), ready = f.text.then(function (g) { if (dead) return; G = g; if (!first) draw({ id: 'emergency' }, false); })
    .catch(function (e) { if (!dead) el.innerHTML = first911() + '<h2 class="tg-h" tabindex="-1">The guide didn’t open</h2><p class="tg-sub">Close it and open it again. If that doesn’t work, connect once and reopen the app.</p>'; throw e; });
  ready.catch(function () {});
  f.more.then(function (x) { if (x) { moreOn = true; ready.then(function () { gotMore(x); }, function () {}); } });
  f.figs.then(function (x) { F = x; if (!dead) [].forEach.call(el.querySelectorAll('[data-fig]'), function (d) { if (!d.firstChild) d.innerHTML = figure(d.getAttribute('data-fig'), d.getAttribute('data-near')); }); });
  f.model.then(function (m) { if (M === undefined) M = m; if (!dead && cur && cur.q != null && el.querySelector('.tg-h').textContent === 'Looking') draw(cur); });
  return {
    ready: ready,
    show: function (x) {
      first = { x: x };
      return ready.then(function () {
        if (dead) return; var v = open(x), was = cur && v.id === 'emergency' && isSteps(cur) && !(cur.step > lastOf(cur)) ? cur : null, s = was && scroller(); if (cur) keepPlace(cur, v); if (was) was.y = s ? s.scrollTop : 0; stack = was ? [was] : []; cur = null; tab = has(G.lessons, v.id) || ['learn', 'refresh', 'quiz', 'tools', 'pages', 'pack', 'plan', 'month', 'light', 'risk'].indexOf(v.id) >= 0 || (v.id || '')[0] === '#' || (v.id || '').slice(0, 2) === 'k:' ? 'learn' : 'emergency';
        if (v.id !== tab) stack.push({ id: tab }); draw(v);
      }, function () {});
    },
    setTheme: setTheme, back: function () { return G ? back() : false; },
    destroy: function () { dead = true; all = false; hush(); beatStop(); wake(); sound(); clearTimeout(typing); if (geo && geo.id != null) navigator.geolocation.clearWatch(geo.id); document.removeEventListener('visibilitychange', onHide); root.removeEventListener('resize', fit); el.remove(); }
  };
}
var API = { version: '2.1.1', mount: mount, forSpecies: function (sci) { return (has(SPECIES, sci) ? SPECIES[sci] : []).map(function (x) { return { topicId: x[0], title: x[1] }; }); },
  last: function () { var L = lastStep(); return L ? { id: L.id, title: String(L.title || ''), step: L.step } : null; } };
root.TinyGuide = API;
if (typeof module !== 'undefined' && module.exports) { module.exports = { sun: sun, windChill: windChill, heatIndex: heatIndex, forSpecies: API.forSpecies }; Object.keys(Search).forEach(function (k) { module.exports[k] = Search[k]; }); }
})(typeof window !== 'undefined' ? window : globalThis);
