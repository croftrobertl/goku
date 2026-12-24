// Food extras: the last serving used for a food, copies of a meal or a day, the week of food on Stats, and recipes.
// Like foods.js, this module imports nothing from the page, so its math can be checked on its own.
import { NUTRIENTS, portionsOf, servingFor, scale, sumN } from './foods.js';

// ---------- The last serving used for a food ----------
// Kept in the profile as settings.lastAmt = [[food key, serving label, count]], oldest first, the 300 most recent foods.
// The key is a short code made from the food's name and brand, so it stays the same when the food list is rebuilt.
export const LAST_MAX = 300;
const code = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
export const foodKey = f => code(((f.name || '') + '|' + (f.brand || '')).toLowerCase());
// The list with this logged food noted as its newest, or null when nothing needs saving.
export function noteServing(list, it) {
  if (!it || it.quick || !it.pl || !(it.qty > 0)) return null;
  const old = Array.isArray(list) ? list : [], k = foodKey(it), at = old.findIndex(x => x[0] === k), was = old[at];
  if (was && was[1] === it.pl && was[2] === it.qty && at >= old.length - LAST_MAX / 2) return null;
  return [...old.filter(x => x[0] !== k), [k, it.pl, it.qty]].slice(-LAST_MAX);
}
// Where the amount sheet opens for a food: a typed amount ("2 cups rice") wins, then the amount used last time, then the
// usual serving. A remembered serving the food no longer has falls back to the usual one.
export function openAmount(f, typed, list) {
  if (typed?.qty) { const sv = servingFor(f, typed);
    return { qty: sv.qty, portionLabel: (typed.unit || typed.each) && !sv.miss ? sv.ps[sv.i].label : null, miss: sv.miss || null, same: false }; }
  const k = foodKey(f), m = (Array.isArray(list) ? list : []).find(x => x[0] === k);
  return m && portionsOf(f).some(x => x.label === m[1]) ? { qty: m[2], portionLabel: m[1], miss: null, same: true } : { qty: 1, portionLabel: null, miss: null, same: false };
}

// ---------- Copies ----------
// New log entries with the same food, serving and count. They carry no id, so saving the day gives each its own.
export const copyItems = (items, meal = null) => (items || []).filter(it => it.legacy === undefined).map(({ id, at, ...it }) => ({ ...structuredClone(it), meal: meal || it.meal || 'snacks' }));
// Undo: the day without exactly those copies.
export const dropCopied = (items, ids) => (items || []).filter(x => !ids.includes(x.id));

// ---------- The week ----------
// days: [{ kcal, p, n }], one per day; n is how many foods that day has. The average counts logged days only.
export function weekFood(days) {
  const done = days.filter(d => d.n), n = done.length;
  if (!n) return { logged: 0, kcal: null, p: null, text: 'Nothing was logged in the last 7 days.' };
  const avg = k => Math.round(done.reduce((a, d) => a + (d[k] || 0), 0) / n), kcal = avg('kcal'), p = avg('p');
  return { logged: n, kcal, p, text: n === 1 ? `You logged 1 day, with ${kcal.toLocaleString('en-US')} calories and ${p.toLocaleString('en-US')} g of protein.`
    : `You averaged ${kcal.toLocaleString('en-US')} calories and ${p.toLocaleString('en-US')} g of protein on the ${n} days you logged.` };
}

// ---------- Recipes ----------
// A recipe is one of My foods with its list of foods (items) and how many servings it makes. One serving is the totals
// divided by that number. Calories follow the whole-number rule: each food's whole calories are added (sumN), and one
// serving is that sum divided and rounded once.
export const cleanMakes = v => { const n = Math.round(+v); return n >= 1 && n <= 100 ? n : null; };
export function recipeFood(items, makes) {
  const n = cleanMakes(makes) || 1, tot = sumN(items);
  // A restaurant food with no published weight has no grams, so the recipe is offered by the serving only.
  const unit = items.some(it => it.unit === 'srv') ? 'srv' : items.length && items.every(it => it.unit === 'ml') ? 'ml' : 'g';
  const servingG = Math.min(5000, Math.max(0.1, Math.round(items.reduce((a, it) => a + (it.qty || 0) * (it.pg || 0), 0) / n * 10) / 10));
  const one = k => k === 'kcal' ? Math.round(tot.kcal / n) : tot[k] / n;
  const per = Object.fromEntries(NUTRIENTS.map(([k]) => [k, items.some(it => it.n?.[k] != null) ? Math.round(one(k) * 100 / servingG * 1e4) / 1e4 : null]));
  return { unit, serving: n === 1 ? '1 serving (the whole recipe)' : `1 serving (1/${n} of the recipe)`, servingG, per };
}
// One serving's numbers, as the amount sheet will show them.
export const recipeServing = (items, makes) => { const r = recipeFood(items, makes); return scale(r.per, r.servingG); };
