// The offline food database (data/foods.json, built by tools/build-foods.py from USDA
// FoodData Central). Loaded once, searched in memory. 2.36 (review 55): this module imports nothing from the page,
// so the food worker (foodworker.js) loads and searches the list out of sight; the person's own foods are in nutrition.js.
import { vocabulary, exactFirst, complete, words, SYNONYMS } from './fuzzy.js';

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

const TBSP = /\b(tbsp|tablespoon)/i, TSP = /\b(tsp|teaspoon)/i;
// Serving choices: the food's own portions, then standard weights or volumes.
export function portionsOf(f) {
  const own = String(f.portions || '').split(';').filter(Boolean).map(s => { const [label, g] = s.split('|'); return { label, g: +g }; }).filter(x => x.g > 0);
  // A restaurant item with no published weight is stored per serving ("srv"), so it has no gram or ounce choices.
  // A spoon serving implies the other spoon (2.46): 3 teaspoons make 1 tablespoon, so "2 tbsp sugar" has a serving to land on.
  // 2.49 (review 83): a serving that holds 2 tablespoons counts as 2.
  const spoon = rx => own.find(x => /^1 /.test(x.label) && rx.test(x.label)), T = spoon(TBSP), t = spoon(TSP);
  if (T && !t) own.push({ label: '1 teaspoon', g: Math.round(T.g / countIn(T.label, 'tbsp') / 3 * 10) / 10 }); else if (t && !T) own.push({ label: '1 tablespoon', g: Math.round(t.g / countIn(t.label, 'tsp') * 3 * 10) / 10 });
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
// Calories add up from each food's whole number (2.46), so the rows, the meal, the day and the ring always agree.
export const sumN = items => Object.fromEntries(K.map(k => [k, Math.round(items.reduce((a, it) => a + (k === 'kcal' ? Math.round(it.n?.kcal || 0) : it.n?.[k] || 0), 0) * 10) / 10]));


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
  q = plainQ(q);
  const chain = chainIn(list, q);
  // A chain's name (2.8.2): "chipotle bowl" lists Chipotle's own items first, the best matches of the other words on top.
  if (chain) {
    const rest = words(q).filter(w => !chain.words.includes(w)), hit = f => rest.filter(w => f.key.includes(w)).length;
    const own = list.filter(f => f.src === 'chain' && f.brand === chain.name).map(f => [hit(f), f]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const more = rest.length ? exactFirst(db ? foodVocab() : new Map(), q, groups => ranked(list, groups, limit), RARE).filter(f => !own.includes(f)) : [];
    return [...own, ...more].slice(0, limit);
  }
  return plainFirst(exactFirst(db ? foodVocab() : new Map(), q, groups => ranked(list, groups, limit), RARE), q);
};
// A typed word that fewer than 10 of the 125,000 names use ("chiken", on 2 labels) is treated as a slip, so a spelling fix is still offered (2.46).
const RARE = 10;
// Plain foods first (2.19, review 12): "chicken" listed nine restaurant items before chicken breast, because a chain item
// whose name holds every typed word gets a boost (so "big mac" finds McDonald's). When a plain food's name, up to its
// first comma, also holds every word, it comes first. "big mac" has no such plain food, so it's unchanged.
const PLAIN = ['common', 'sr', 'fndds', 'fdn', 'mine'];
function plainFirst(res, q) {
  const ws = words(q); if (!ws.length || !res.length) return res;
  const stem = w => w.replace(/ies$|y$/, 'i'); // "strawberry" names Strawberries too (2.46)
  const has = (head, w) => head.some(h => h === w || h.startsWith(w) || w.startsWith(h) && h.length >= 3 || stem(h) === stem(w));
  const top = res.filter(f => PLAIN.includes(f.src) && ws.every(w => has(words(f.name.split(',')[0]), w)));
  if (!top.length) return res;
  // "olives" means olives, not olive oil (2.49): a plural names the food itself, so foods that only start with it come after.
  const last = ws.length === 1 && /[^s]s$/.test(ws[0]) ? ws[0] : null, names = f => { const h = words(f.name.split(',')[0]); return !last || oneOf(h.at(-1)) === oneOf(last); };
  top.sort((a, b) => names(b) - names(a) || (b.src === 'common') - (a.src === 'common')); // the everyday food leads (2.46): "cookies" opens on Chocolate chip cookie
  return Object.assign([...top, ...res.filter(f => !top.includes(f))], { suggest: res.suggest });
}
// A whole meal typed at once (2.17): "2 eggs, toast with butter, coffee" becomes its parts. Commas always split;
// "and", "with" and "plus" split too, unless the list has that dish ("rice and beans", "macaroni and cheese").
export function splitMeal(list, q) {
  const out = [];
  // A comma inside a number (1,5 cups or 1,200 g) doesn't split (2.49).
  for (const chunk of tidyAmount(plainQ(q)).replace(/(\d),(?=\d)/g, '$1\u0001').split(/[,;]+/).map(s => s.replace(/\u0001/g, ',').trim()).filter(Boolean)) {
    const parts = chunk.split(/\s+(?:and|with|plus|&|\+)\s+/i).map(s => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      const said = words(parseAmount(chunk).q).join(' ');
      // One dish, not two foods, when a top match names every word before its first comma and joins them itself ("Beans and white rice").
      const need = words(said).filter(w => !/^(and|with|plus)$/.test(w));
      // Shorthand counts as its full word (2.46): "mac and cheese" is the dish "Macaroni and cheese".
      const one = w => w.replace(/s$/, ''), said1 = w => [w, ...(SYNONYMS[w] || []).filter(x => !x.includes(' '))].map(one);
      const dish = f => { const head = words(f.name.split(',')[0]).map(one); return need.every(w => said1(w).some(x => head.includes(x))) && head.some(h => /^(and|with)$/.test(h)); };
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

// A typed number (2.46): "1,200" is 1200 (a comma before exactly three digits groups thousands; any other comma is a
// decimal point, as is "0,500"), and "1/2" or "1 1/2" is a fraction. Not a number: NaN.
export function num(v) {
  const t = glyphs(String(v ?? '')).trim(), s = (/^0+,/.test(t) ? t : t.replace(/,(?=\d{3}(?!\d))/g, '')).replace(',', '.');
  const m = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(s);
  return m ? (+m[1] || 0) + (+m[3] ? m[2] / m[3] : NaN) : s === '' ? NaN : +s;
}
// A leading amount (2.8.2): "2 slices pizza" searches "pizza" and opens at 2 slices; "3 eggs" at 3 eggs.
// 2.46: weights ("100 g chicken", "12 oz steak", "1 lb beef", "250 ml milk") and fractions ("1/2 cup rice", "1 1/2 cups rice") too.
// 2.49 (review 83): "half an avocado", "a dozen eggs", "1½ cups rice", "1 medium banana", "chicken 100g", "a glass of milk",
// "8 fl oz milk" and "1 kg chicken" too. "Half and half" is a food, not an amount.
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, half: 0.5, quarter: 0.25, dozen: 12 };
const GLYPH = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' };
const glyphs = s => s.replace(/(\d?)\s*([½¼¾⅓⅔⅛])/g, (m, d, g) => (d ? d + ' ' : '') + GLYPH[g]);
const plainQ = q => String(q).replace(/\bm\s*(?:&|and|n)\s*m(?:['’]?s)?\b/gi, 'mms').replace(/\bhalf\s*(?:&|n)\s*half\b/gi, 'half and half'); // M&Ms is mostly a symbol
const tidyAmount = q => glyphs(String(q)).replace(/\b(\d+|an?|one|two|three|four|five|six) and a half\b/gi, (m, w) => (NUM[w.toLowerCase()] || w) + ' 1/2');
const oneOf = w => String(w || '').toLowerCase().replace(/\b(cook|brown|smooth|vegg|p|calor)ies$/, '$1ie').replace(/ies$/, 'y').replace(/(ch|sh|x|o)es$/, '$1').replace(/([^s])s$/, '$1'); // berries → berry, potatoes → potato
const UNITWORD = /^(slices?|pieces?|cups?|bowls?|cans?|bottles?|glass(?:es)?|scoops?|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|servings?|bars?|packets?|g|grams?|kg|ml|l|liters?|lbs?|pounds?)$/;
const WEIGHT = /^(g|ml|oz|floz|lb)$/;
const SIZE = /^(small|medium|large)$/;
const NAMES = /^(3 musketeers|5[ -]hour|7[ -]?up\b|100 grand|half (?:and|&|n) half)/i; // names that start with a number
const unitOf = w => w.toLowerCase().replace(/^glasses$/, 'glass').replace(/^(tablespoons?)$/, 'tbsp').replace(/^teaspoons?$/, 'tsp').replace(/^ounces?$/, 'oz').replace(/^grams?$/, 'g').replace(/^liters?$/, 'l').replace(/^(lbs?|pounds?)$/, 'lb').replace(/([^s])s$/, '$1');
export function parseAmount(q) {
  const none = { q, qty: null, unit: '' };
  let text = tidyAmount(q.trim()).replace(/\b(?:fl\.? ?oz|fluid ounces?)\b/gi, 'floz').replace(/^(\d[\d.,/]*)(g|kg|ml|l|oz|lbs?)(?=\s)/i, '$1 $2'); // "100g chicken"
  if (NAMES.test(text)) return none;
  // The amount can come last: "chicken 100g", "rice 1 cup".
  const tail = /^(\D.*?)\s+(\d[\d.,/]*(?:\s+\d+\/\d+)?)\s*([a-z]+)$/i.exec(text);
  if (tail && !NUM[tail[1].split(/\s+/)[0].toLowerCase()] && (UNITWORD.test(tail[3].toLowerCase()) || tail[3] === 'floz')) text = `${tail[2]} ${tail[3]} ${tail[1]}`;
  let ws = text.split(/\s+/);
  const low = i => ws[i]?.toLowerCase();
  // "a half cup", "a dozen eggs", "2 dozen eggs", "half a dozen", "half an avocado"
  if (/^an?$/.test(low(0)) && /^(half|quarter|dozen)$/.test(low(1))) ws = ws.slice(1);
  if (/^(slice|piece|cup|bowl|can|bottle|glass|scoop|bar|packet)$/.test(low(0)) && low(1) === 'of' && ws.length > 2) ws = ['1', ...ws]; // "cup of coffee"
  let i = 1, n = NUM[low(0)];
  if (!n && /^\d+(?:[.,]\d+)?$|^\d+\/\d+$/.test(ws[0])) {
    n = num(ws[0]);
    if (/^\d+$/.test(ws[0]) && /^\d+\/\d+$/.test(ws[1] || '')) { n = num(ws[0] + ' ' + ws[1]); i = 2; }
  }
  if (/^(half|quarter)$/.test(low(0))) { if (low(i) === 'of' && ws.length > i + 1) i++; if (/^(an?|the)$/.test(low(i)) && ws.length > i + 1) i++; }
  if (n && low(i) === 'dozen' && ws.length > i + 1) { n *= 12; i++; }
  if (!n || ws.length < i + 1 || (ws.length === 2 && ws[1].length < 3)) return none;
  let unit = '', size = '';
  if ((UNITWORD.test(low(i)) || low(i) === 'floz') && ws.length > i + 1) {
    unit = unitOf(ws[i]); i++;
    if (unit === 'kg') { unit = 'g'; n *= 1000; } else if (unit === 'l') { unit = 'ml'; n *= 1000; }
  } else if (SIZE.test(low(i)) && ws.length > i + 1) { size = low(i); i++; }
  // Numbers that are part of a name stay put: "100 calorie pack", "7 up". Past 20, only a weight ("200 g chicken", up to 2,000)
  // or a count of small things ("30 almonds", up to 200) is an amount.
  const each = !unit && !size && /[^s]s$/.test(ws.at(-1)) && !/^calories$/i.test(ws[i]); // 2.49: every plural is a count of pieces, so "10 almonds" is never 10 ounces
  if (n > (WEIGHT.test(unit) ? 2000 : each ? 200 : 20)) return none;
  if (low(i) === 'of' && ws.length > i + 1) i++;
  return { q: ws.slice(i).join(' '), qty: n, unit, ...(size ? { size } : {}), ...(each ? { each } : {}) };
}
// What to search for a typed amount: a restaurant sells "Medium Fries", so there the size stays in the words.
export const askFor = (list, typed) => { const a = parseAmount(typed), sized = a.size + ' ' + a.q; return a.size && chainIn(list, sized) ? sized : a.q; };
// The serving that fits a typed unit: "slice" finds "1 piece, medium pizza" too. 2.46: "tbsp" and "tablespoon" are one unit, as are
// "tsp" and "teaspoon"; "cup" no longer finds a cupcake; and a "1 oz yields" serving (what an ounce of raw meat cooks down to) never matches.
// How many of a unit one serving holds: 2 for "1 serving 2 tbsp", 0.5 for "1/2 cup", 3 for "1 package (3 slices)".
const unitRx = unit => unit === 'slice' || unit === 'piece' ? '(?:slice|piece)' : unit === 'tbsp' ? '(?:tbsp|tablespoon)' : unit === 'tsp' ? '(?:tsp|teaspoon)' : unit + '(?:e?s)?\\b';
function countIn(label, unit) {
  const m = new RegExp('(\\d+ \\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?) ?' + unitRx(unit), 'i').exec(label);
  return num(m?.[1]) || num(/^[\d./]+/.exec(label)?.[0]) || 1;
}
export function portionFor(ps, unit) {
  if (!unit) return -1;
  const rx = new RegExp('\\b' + unitRx(unit), 'i');
  const ok = x => rx.test(x.label) && !/\byields\b/i.test(x.label), own = x => /^t(b)?sp$/.test(unit) && new RegExp('^1 ' + unitRx(unit), 'i').test(x.label);
  for (const pass of [x => ok(x) && own(x), x => ok(x) && /^1\b(?!\/)/.test(x.label), ok]) { const i = ps.findIndex(pass); if (i >= 0) return i; }
  return -1;
}
// One piece of a food (2.49, review 83): one nut, one cookie, one egg. Cups, ounces, bags and "usual amounts" are not pieces.
// Returns { i, per } (per: how many pieces that serving holds, as in "3 cookies (34 g)"), or null when the food has no such serving.
const BULK = /\b(cups?|oz|ounces?|tbsp|tablespoons?|tsp|teaspoons?|g|grm|ml|lbs?|pounds?|quarts?|pints?|gallons?|sleeve|bags?|box(?:es)?|packages?|jars?|tubs?|cans?|bottles?|cartons?|containers?|pots?|bowls?|servings?|handfuls?|inch|portions?|order|pouch(?:es)?|school|prepackaged)\b/i;
const TINY = /\b(mini|miniature|bite|silver dollar|snack|slider|cocktail|rod|tiny|extra|crust|topping|cubic|slices?|pieces?|wedges?|chunks?|balls?)\b/i;
function pieceOf(f, ps, usual, noun) {
  const head = x => x.label.split('(')[0], one = x => /^1 /.test(x.label) && !BULK.test(head(x)), at = fn => ps.findIndex(fn);
  const named = x => words(head(x)).map(oneOf).includes(noun), some = ps.map((x, i) => { const m = /^(?:about )?(\d+) /.exec(x.label); return m && +m[1] > 1 && !BULK.test(head(x)) ? { i, per: +m[1] } : null; }).find(Boolean);
  const hit = i => i >= 0 ? { i, per: 1 } : null, part = /\b(slice|piece|wedge)/i;
  // A whole one when the usual serving is only a part of it: "half a pizza" is half of the pizza, not of a slice.
  if (part.test(ps[usual]?.label || '')) { const whole = x => one(x) && named(x) && !part.test(x.label); const w = hit(at(x => whole(x) && /medium/i.test(x.label))) || hit(at(whole)); if (w) return w; }
  const u = ps[usual] && one(ps[usual]) ? { i: usual, per: 1 } : null;
  if (u && (named(ps[usual]) || /\b(medium|regular|fruit)\b/i.test(ps[usual].label))) return u;
  const left = ps.map((x, i) => i).filter(i => one(ps[i]));
  return hit(at(x => one(x) && named(x) && !TINY.test(x.label))) || hit(at(x => one(x) && /\b(nut|berry|fruit|medium|regular|each)\b/i.test(x.label))) || some
    || u || hit(at(x => one(x) && !TINY.test(x.label))) || (left.length === 1 ? hit(left[0]) : null); // several odd sizes and no plain one: the screen asks
}
const DRINK = /\b(coffee|tea|beer|ale|wine|milk|soda|cola|juice|water|lemonade|smoothie|latte|cappuccino|espresso|shake|soft drink|cocktail|margarita|drink)\b/i;
// The serving and count for a typed amount (2.46): { ps, i, qty }. A weight goes to the true ounce (28.35 g), gram or milliliter.
// A serving that counts more than one ("1/2 cup", "3 oz") divides the count. When the food has no such serving, miss names the
// unit, and the food's usual serving is offered once, so the screen can say so and no wrong amount is logged quietly.
export function servingFor(f, a) {
  const ps = portionsOf(f), usual = startPortion(f, ps), qty = a.qty || 1, r2 = v => Math.round(v * 100) / 100;
  if (!a.qty && !a.unit) return { ps, i: usual, qty };
  let i = -1, n = qty;
  if (a.unit === 'floz') { i = f.unit === 'ml' ? ps.findIndex(x => x.label === 'fl oz (29.6 ml)') : ps.findIndex(x => /^1 fl oz\b/i.test(x.label)); }
  else if (WEIGHT.test(a.unit)) {
    const ml = f.unit === 'ml', big = a.unit === 'oz' || a.unit === 'lb';
    i = a.unit === 'lb' && ml ? -1 : ps.findIndex(x => x.label === (big ? (ml ? 'fl oz (29.6 ml)' : 'oz (28.35 g)') : ml ? 'ml' : 'g'));
    if (a.unit === 'lb') n = qty * 16;
  } else if (a.unit) {
    i = portionFor(ps, a.unit);
    let u = a.unit; if (i < 0 && u === 'glass') i = portionFor(ps, u = 'cup'); // a glass is 8 fl oz, as on the Water card
    if (i >= 0) n = r2(qty / countIn(ps[i].label, u));
  } else {
    const noun = oneOf(words(a.q || '').at(-1));
    if (a.size) { // "1 medium banana"
      const rx = new RegExp('\\b' + a.size + '\\b', 'i');
      i = ps.findIndex(x => /^1 /.test(x.label) && rx.test(x.label) && !/\b(extra|piece|slice|bag|package)\b/i.test(x.label));
      if (i < 0) i = ps.findIndex(x => rx.test(x.label) && !/\bextra\b/i.test(x.label));
      if (i < 0 && !rx.test(f.name) && !(noun === 'egg' && a.size === 'large')) return { ps, i: usual, qty, miss: a.size }; // a plain US egg is a large one
      if (i >= 0) return { ps, i, qty };
    }
    const sold = f.src === 'chain' && /\b(\d+)[ -]*(?:pieces?|pcs?|ct|count|nuggets?|wings?|strips?|tenders?)\b/i.exec(ps[usual]?.label + ' ' + f.name); // "6 piece nuggets"
    if (f.src === 'chain') return { ps, i: usual, qty: sold && a.each ? r2(qty / sold[1]) : qty };
    const drink = DRINK.test(f.name.split(',')[0]) && !/chocolate|cand(y|ies)|bar\b/i.test(f.name.split(',')[0]), one = drink ? null : pieceOf(f, ps, usual, noun);
    if (drink) { const can = /\b(can|bottle)\b/i.test(ps[usual]?.label) ? ps.findIndex(x => /^1 .*\b12 fl oz/i.test(x.label)) : -1; i = can >= 0 ? can : usual; } // "2 beers" are two 12 oz ones
    else if (one) { i = one.i; n = r2(qty / one.per); }
    else if (!a.each && !(qty > 1 && /^[\d./]+ ?(oz|g|ml)\b/i.test(ps[usual]?.label))) i = usual; // "2 rice"; but "8 shrimp" is not eight 3 oz servings
    if (one && one.per > 1 && !a.each) { i = usual; n = qty; }
  }
  return i >= 0 ? { ps, i, qty: n } : { ps, i: usual, qty: 1, miss: a.unit || 'each' };
}
const UNITNAME = { floz: 'fluid ounce', tbsp: 'tablespoon', tsp: 'teaspoon', oz: 'ounce', lb: 'pound', g: 'gram', ml: 'milliliter' };
export const missNote = m => /^(small|medium|large)$/.test(m) ? `This food has no ${m} size, so check the amount.` : m === 'each' ? 'This food has no serving for one piece, so check the amount.' : `This food has no ${UNITNAME[m] || m} serving, so check the amount.`;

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
