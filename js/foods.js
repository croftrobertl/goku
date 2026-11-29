// The offline food database (data/foods.json, built by tools/build-foods.py from USDA
// FoodData Central). Loaded once, searched in memory. 2.36 (review 55): this module imports nothing from the page,
// so the food worker (foodworker.js) loads and searches the list out of sight; the person's own foods are in nutrition.js.
import { vocabulary, exactFirst, complete, words } from './fuzzy.js';

const K = ['kcal', 'p', 'c', 'f', 'fib', 'sug', 'na', 'sat'];
export const NUTRIENTS = [['kcal', 'Calories', ''], ['p', 'Protein', 'g'], ['c', 'Carbohydrate', 'g'], ['f', 'Fat', 'g'],
  ['sat', 'Saturated fat', 'g'], ['fib', 'Fiber', 'g'], ['sug', 'Sugars', 'g'], ['na', 'Sodium', 'mg']];
export const SOURCE_NOTE = 'Food data: USDA FoodData Central (public domain). Brand items come from the makers’ labels as of October 2026, and restaurant items from each chain’s own nutrition page, so check the package or the chain if a recipe has changed.';

// One stored food row ([name, brand, nutrients…, portions, upc, src, unit, from?, url?]) as the app uses it.
const toFood = (a, i) => ({ i, name: tidyName(a[0], a[12]), brand: a[1], per: Object.fromEntries(K.map((k, j) => [k, a[2 + j]])),
  portions: tidyServing(a[10]), upc: a[11], src: a[12], unit: a[13], ...(a[14] ? { from: a[14], url: a[15] } : {}), key: (a[0] + ' ' + a[1]).toLowerCase() });

let db = null, loading = null;
export function loadFoods() {
  if (db) return Promise.resolve(db);
  // Addresses from this file's own place (2.36), so they are right on the page and in the food worker (which lives in js/).
  const get = path => fetch(new URL('../' + path, import.meta.url)).then(r => { if (!r.ok) throw new Error('food list'); return r.json(); });
  // Restaurant items (2.8, data/restaurants.json) carry the chain's own page and date as a[14] and a[15].
  return loading ||= Promise.all([get('data/foods.json'), get('data/everyday.json').catch(() => []), get('data/restaurants.json').catch(() => []), get('data/foodvocab.json').catch(() => null)]).then(([j, every, chains, words]) => {
    setVocab(words);
    // The everyday list ends with the USDA foods it copies (2.8.2), hidden so "Banana" shows once.
    const hide = new Set(every.find(x => !Array.isArray(x))?.hide || []);
    every = every.filter(Array.isArray);
    db = [...every, ...chains, ...j.foods.filter(a => !(hide.has(a[0]) && (a[12] === 'fndds' || a[12] === 'sr' || a[12] === 'fdn')))].map(toFood);
    return db;
  }).catch(e => { loading = null; throw e; });
}

// Brand labels often repeat the flavor at the end ("Chocolate Shake, Chocolate"); that tail is dropped.
export function tidyName(name, src) {
  if (src !== 'brand') return name;
  const parts = name.split(', ');
  if (parts.length < 2) return name;
  const head = parts.slice(0, -1).join(', ').toLowerCase(), tail = parts.at(-1).toLowerCase().split(/[\s;]+/).filter(Boolean);
  return tail.length && tail.every(w => head.includes(w)) ? parts.slice(0, -1).join(', ') : name;
}
// "1 Shake (11.5 fl oz) (345 ml)" reads better as "1 Shake (11.5 fl oz, 345 ml)".
// Label unit codes (2.8.2): "2 ONZ (56 g)", "20 Z (56 g)" and "16 OZA (473 ml)" read as "56 g" and "473 ml".
// 2.9: USDA labels in capitals ("1 TEASPOON (4.0 g)") read as "1 teaspoon (4 g)".
const quiet = label => label.replace(/\b[A-Z]{2,}\b/g, w => w.toLowerCase()).replace(/(\d)\.0\b/g, '$1');
export const tidyServing = p => String(p || '').split(';').map(x => { const [label, ...rest] = x.split('|'); return [quiet(label), ...rest].join('|'); }).join(';').replace(/(^|;)\s*[\d./]+\s*(?:ONZ|OZA|GRM|GR|MLT|Z)\s*\(([^()|;]+)\)(?=\|)/gi, '$1$2')
  .replace(/\(([^()|;]+)\) \(([^()|;]+)\)/g, '($1, $2)');
export const foodAt = i => db?.[i] || null;

// Serving choices: the food's own portions, then standard weights or volumes.
export function portionsOf(f) {
  const own = String(f.portions || '').split(';').filter(Boolean).map(s => { const [label, g] = s.split('|'); return { label, g: +g }; }).filter(x => x.g > 0);
  // A restaurant item with no published weight is stored per serving ("srv"), so it has no gram or ounce choices.
  if (f.unit === 'srv') return own;
  const std = f.unit === 'ml' ? [{ label: 'fl oz (29.6 ml)', g: 29.57 }, { label: '100 ml', g: 100 }, { label: 'ml', g: 1 }]
    : [{ label: 'oz (28.35 g)', g: 28.35 }, { label: '100 g', g: 100 }, { label: 'g', g: 1 }];
  return [...own, ...std];
}

// The serving to offer first: a medium one, else one whole item, else the first listed.
// An everyday food's first serving was picked by hand (tools/everyday-foods.txt), so it's the one to offer (2.17: butter opened at 1 cup).
export const startPortion = (f, ps) => f.src === 'common' && ps.length ? 0 : defaultPortion(ps);
export function defaultPortion(ps) {
  const i = ps.findIndex(x => /\bmedium\b/i.test(x.label));
  if (i >= 0) return i;
  const j = ps.findIndex(x => /^1 (?!.*\b(inch|tbsp|tsp|tablespoon|teaspoon|slice|piece|oz|fl oz|g|ml)\b)/i.test(x.label));
  return j >= 0 ? j : 0;
}

// Nutrients for an amount: per-100 values scaled by grams (or ml). Unknown stays unknown.
export function scale(per, grams) {
  return Object.fromEntries(K.map(k => [k, per[k] == null ? null : Math.round(per[k] * grams / 100 * 10) / 10]));
}
export const sumN = items => Object.fromEntries(K.map(k => [k, Math.round(items.reduce((a, it) => a + (it.n?.[k] || 0), 0) * 10) / 10]));


// Ranked search: every word must match; whole words, name starts and plain generic foods rank first.
let vocab = null;
export const foodVocab = () => vocab ||= vocabulary((db || []).map(f => f.key));
// 2.36 (review 55): the spelling list is built ahead of time (tools/build-vocab.mjs → data/foodvocab.json); built here only if that file is missing.
export const setVocab = pairs => { if (Array.isArray(pairs) && pairs.length) vocab = new Map(pairs); };
// Completions that actually lead somewhere: each suggested phrase must match at least one food.
// Words seen only once or twice are mostly cut-off label text ("gelat", "gela"), so they're never offered (2.8.2).
export const suggestFoods = q => !db ? [] : complete(foodVocab(), q, 40).filter(s => { const ws = s.split(' '); return foodVocab().get(ws.at(-1)) >= 3 && db.some(f => ws.every(w => f.key.includes(w))); }).slice(0, 5);

// Ranked search: every typed word (or its synonym or plural) must match; whole words, name
// starts and plain everyday foods rank first. When nothing matches, the empty result carries
// .suggest, a spelling fix to offer ("Did you mean…?"), never one applied on its own.
export const search = (list, q, limit = 60) => {
  const chain = chainIn(list, q);
  // A chain's name (2.8.2): "chipotle bowl" lists Chipotle's own items first, the best matches of the other words on top.
  if (chain) {
    const rest = words(q).filter(w => !chain.words.includes(w)), hit = f => rest.filter(w => f.key.includes(w)).length;
    const own = list.filter(f => f.src === 'chain' && f.brand === chain.name).map(f => [hit(f), f]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const more = rest.length ? exactFirst(db ? foodVocab() : new Map(), q, groups => ranked(list, groups, limit)).filter(f => !own.includes(f)) : [];
    return [...own, ...more].slice(0, limit);
  }
  return plainFirst(exactFirst(db ? foodVocab() : new Map(), q, groups => ranked(list, groups, limit)), q);
};
// Plain foods first (2.19, review 12): "chicken" listed nine restaurant items before chicken breast, because a chain item
// whose name holds every typed word gets a boost (so "big mac" finds McDonald's). When a plain food's name, up to its
// first comma, also holds every word, it comes first. "big mac" has no such plain food, so it's unchanged.
const PLAIN = ['common', 'sr', 'fndds', 'fdn', 'mine'];
function plainFirst(res, q) {
  const ws = words(q); if (!ws.length || !res.length) return res;
  const has = (head, w) => head.some(h => h === w || h.startsWith(w) || w.startsWith(h) && h.length >= 3);
  const top = res.filter(f => PLAIN.includes(f.src) && ws.every(w => has(words(f.name.split(',')[0]), w)));
  if (!top.length) return res;
  return Object.assign([...top, ...res.filter(f => !top.includes(f))], { suggest: res.suggest });
}
// A whole meal typed at once (2.17): "2 eggs, toast with butter, coffee" becomes its parts. Commas always split;
// "and", "with" and "plus" split too, unless the list has that dish ("rice and beans", "macaroni and cheese").
export function splitMeal(list, q) {
  const out = [];
  for (const chunk of String(q).split(/[,;]+/).map(s => s.trim()).filter(Boolean)) {
    const parts = chunk.split(/\s+(?:and|with|plus|&|\+)\s+/i).map(s => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const said = words(parseAmount(chunk).q).join(' ');
      // One dish, not two foods, when a top match names every word before its first comma and joins them itself ("Beans and white rice").
      const need = words(said).filter(w => !/^(and|with|plus)$/.test(w));
      const dish = f => { const head = words(f.name.split(',')[0]); return need.every(w => head.some(h => h.replace(/s$/, '') === w.replace(/s$/, ''))) && head.some(h => /^(and|with)$/.test(h)); };
      if (!search(list, parseAmount(chunk).q, 5).some(dish)) { out.push(...parts); continue; }
    }
    out.push(chunk);
  }
  return out.filter(s => s.length >= 2);
}
// The restaurant chain a search names (2.17), for sorting its menu.
export const chainOf = (list, q) => chainIn(list, q)?.name || null;
// The chain a query names, if any: "mcdonalds", "mcdonald's", "chick fil a", "dunkin".
const squash = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
let chains = null;
function chainIn(list, q) {
  chains ||= [...new Set(list.filter(f => f.src === 'chain').map(f => f.brand))].map(name => ({ name, key: squash(name).replace(/s$/, '') }));
  const ws = words(q.replace(/-/g, ' '));
  for (let n = Math.min(3, ws.length); n >= 1; n--) for (let i = 0; i + n <= ws.length; i++) {
    const k = squash(ws.slice(i, i + n).join('')).replace(/s$/, ''), c = chains.find(c => c.key === k);
    if (c && k.length >= 3) return { ...c, words: ws.slice(i, i + n) };
  }
  return null;
}

// A leading amount (2.8.2): "2 slices pizza" searches "pizza" and opens at 2 slices; "3 eggs" at 3 eggs.
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, '½': 0.5 };
const UNITWORD = /^(slices?|pieces?|cups?|bowls?|cans?|bottles?|glass(?:es)?|scoops?|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|servings?|bars?|packets?)$/;
export function parseAmount(q) {
  const ws = q.trim().split(/\s+/);
  const n = /^\d+(?:[.,]\d+)?$/.test(ws[0]) ? +ws[0].replace(',', '.') : NUM[ws[0]?.toLowerCase()];
  // Numbers that are part of a name stay put: "100 calorie pack", "7 up".
  if (!n || n > 20 || ws.length < 2 || (ws.length === 2 && ws[1].length < 3)) return { q, qty: null, unit: '' };
  let i = 1, unit = '';
  if (UNITWORD.test(ws[1].toLowerCase()) && ws.length > 2) {
    unit = ws[1].toLowerCase().replace(/^glasses$/, 'glass').replace(/^(tablespoons?)$/, 'tbsp').replace(/^teaspoons?$/, 'tsp').replace(/^ounces?$/, 'oz').replace(/s$/, '');
    i = 2;
  }
  if (ws[i]?.toLowerCase() === 'of' && ws.length > i + 1) i++;
  return { q: ws.slice(i).join(' '), qty: n, unit };
}
// The serving that fits a typed unit: "slice" finds "1 piece, medium pizza" too.
export function portionFor(ps, unit) {
  if (!unit) return -1;
  const rx = unit === 'slice' || unit === 'piece' ? /\b(slice|piece)/i : new RegExp('\\b' + unit, 'i');
  const i = ps.findIndex(x => rx.test(x.label) && /^1\b/.test(x.label));
  return i >= 0 ? i : ps.findIndex(x => rx.test(x.label));
}

function ranked(list, groups, limit) {
  if (!groups.length) return [];
  const res = [], rx = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const starts = groups.map(g => g.map(w => new RegExp('(^|[^\\p{L}])' + rx(w), 'u'))), whole = groups.map(g => g.map(w => new RegExp('(^|[^\\p{L}])' + rx(w) + '($|[^\\p{L}])', 'u')));
  const first = groups[0];
  const phrase = groups.map(g => g[0]).join(' ');
  for (const f of list) {
    if (!groups.every(g => g.some(w => f.key.includes(w)))) continue;
    let s = 0;
    const name = f.name.toLowerCase();
    if (first.some(w => name.startsWith(w))) s += 30;
    const head = name.split(',')[0];
    if (head === phrase || head === phrase + 's') s += 14; // "Rice, white, cooked" before "Rice milk"
    if (/, nfs\b/.test(name)) s += 6; // the USDA's plain "not further specified" version
    groups.forEach((g, i) => { if (whole[i].some(r => r.test(f.key))) s += 14; else if (starts[i].some(r => r.test(f.key))) s += 6; });
    if (f.brand && groups.some(g => g.some(w => f.brand.toLowerCase().includes(w)))) s += 16; // "premier protein" means the brand
    if (f.brand && groups.some(g => g.some(w => f.brand.toLowerCase() === w))) s += 20; // "gu gel" means the brand GU, not gummies
    if (f.src === 'mine') s += 40;
    if (f.src === 'common') s += 45;
    if (f.src === 'chain') s += 8 + (groups.every((g, i) => whole[i].some(r => r.test(name))) ? 40 : 0); // "big mac" means McDonald's own item, above copies of its name (2.8.2)
    if (f.src === 'fndds') s += 10; // foods as people eat them: cooked rice, a glass of milk
    if (f.src === 'sr' || f.src === 'fdn') s += 6; // fdn: USDA Foundation Foods new since 2018 (2.13)
    s -= name.length / 12;
    res.push([s, f]);
  }
  return res.sort((a, b) => b[0] - a[0]).slice(0, limit).map(x => x[1]);
}

// Barcodes: UPC-A and EAN-13 differ by a leading zero; the database drops leading zeros.
export function byBarcode(list, code) {
  // A typed 8-digit code may be either an EAN-8 or a short UPC-E, so both forms are tried.
  for (const one of String(code).split(',')) {
    const c = one.replace(/\D/g, '').replace(/^0+/, '');
    const f = c && list.find(x => x.upc && x.upc.replace(/^0+/, '') === c);
    if (f) return f;
  }
  return null;
}

// Scan-only barcodes (2.11): every other current US product with a barcode lives in
// data/upc/<first 3 digits>.json (tools/build-barcodes.py), so search stays small. The first scan in a
// group fetches that one small file; the service worker keeps it for offline use.
// Returns the food, null when no product has that barcode, or 'offline' when the file couldn't be fetched.
const groups = {};
const getGroup = k => fetch(`data/upc/${k}.json`).then(r => r.status === 404 ? { foods: [] } : r.ok ? r.json() : Promise.reject(new Error('barcode file')));
export async function lookupBarcode(code) {
  let offline = false;
  for (const one of String(code).split(',')) {
    const c = one.replace(/\D/g, '').replace(/^0+/, '');
    if (c.length < 6) continue;
    let k = c.slice(0, 3), g;
    try {
      g = groups[k] ||= await getGroup(k);
      while (g.split) { k = c.slice(0, g.split); g = groups[k] ||= await getGroup(k); } // a big group is split one digit further
    } catch { offline = true; continue; }
    const a = (g.foods || []).find(x => x[11] === c);
    if (a) return toFood(a, 'upc:' + c);
  }
  return offline ? 'offline' : null;
}

export const kcalOf = n => n?.kcal == null ? null : Math.round(n.kcal);
export const kcalText = n => { const k = kcalOf(n); return k == null ? null : k.toLocaleString('en-US'); }; // for showing, with a thousands comma (Chi-Chi 2)
export const fmt = (v, unit = 'g') => v == null ? '—' : (unit === 'mg' ? Math.round(v) : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + (unit ? ' ' + unit : '');
