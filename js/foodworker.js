// The food worker (2.36, review 55): loads the 125,000-food list and searches it out of sight, so the screen never
// freezes while it reads or searches. foodclient.js sends it one question at a time and gets plain answers back.
import { loadFoods, foodVocab, search, splitMeal, chainOf, suggestFoods, byBarcode, askFor } from './foods.js';

const ops = {
  ready: async () => { const all = await loadFoods(); foodVocab(); return all.length; },
  // One typed search: the meal split, then the wide list, the restaurant it names and the spelling suggestions.
  find: async ({ q, aq, mine }) => {
    const list = [...mine, ...await loadFoods()];
    const parts = splitMeal(list, q);
    if (parts.length > 1) return { parts };
    aq = askFor(list, q);
    const wide = search(list, aq, 400);
    return { wide: [...wide], suggest: wide.suggest || null, chain: chainOf(list, aq), sugg: suggestFoods(aq) };
  },
  // Each part of a typed meal: its matches and whether plain foods should come first.
  match: async ({ texts, mine }) => {
    const list = [...mine, ...await loadFoods()];
    return texts.map(t => { const a = askFor(list, t); return { found: search(list, a, 40), plain: !chainOf(list, a) }; });
  },
  barcode: async ({ codes, mine }) => byBarcode([...mine, ...await loadFoods()], codes),
  common: async ({ name }) => (await loadFoods()).find(x => x.src === 'common' && x.name === name) || null,
};

self.onmessage = async ({ data: { id, op, args } }) => {
  try { self.postMessage({ id, ok: await ops[op](args || {}) }); }
  catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
};
