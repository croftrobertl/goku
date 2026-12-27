// Talks to the food worker (2.36, review 55). Every call returns a promise. If this browser can't run a module
// worker, the same code runs here on the page instead, as before 2.36.
let worker = null, broken = false, next = 0;
const waiting = new Map();
function start() {
  if (worker || broken) return worker;
  try {
    worker = new Worker(new URL('./foodworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, ok, error } }) => { const w = waiting.get(id); if (!w) return; waiting.delete(id); error ? w.reject(new Error(error)) : w.resolve(ok); };
    worker.onerror = e => { e.preventDefault?.(); fallBack(); };
  } catch { fallBack(); }
  return worker;
}
// The worker failed to start: answer from the page, and retry anything already sent.
function fallBack() {
  broken = true; try { worker?.terminate(); } catch { /* gone */ } worker = null;
  for (const [id, w] of waiting) { waiting.delete(id); local(w.op, w.args).then(w.resolve, w.reject); }
}
async function local(op, args) {
  const f = await import('./foods.js');
  const list = async () => [...(args.mine || []), ...await f.loadFoods()];
  if (op === 'ready') { const all = await f.loadFoods(); f.foodVocab(); return all.length; }
  if (op === 'find') { const l = await list(), parts = f.splitMeal(l, args.q); if (parts.length > 1) return { parts };
    const aq = f.askFor(l, args.q), wide = f.search(l, aq, 400); return { wide: [...wide], suggest: wide.suggest || null, chain: f.chainOf(l, aq), sugg: f.suggestFoods(aq) }; }
  if (op === 'match') { const l = await list(); return args.texts.map(t => { const a = f.askFor(l, t); return { found: f.search(l, a, 40), plain: !f.chainOf(l, a) }; }); }
  if (op === 'barcode') return f.byBarcode(await list(), args.codes);
  if (op === 'common') return (await f.loadFoods()).find(x => x.src === 'common' && x.name === args.name) || null;
}
function ask(op, args = {}) {
  if (!start()) return local(op, args);
  return new Promise((resolve, reject) => { const id = ++next; waiting.set(id, { resolve, reject, op, args }); worker.postMessage({ id, op, args }); });
}
// Own foods carry their saved entry; only what search needs is sent.
const slim = mine => mine.map(({ mine: e, ...f }) => ({ ...f, entryId: e?.id }));
const back = (f, mine) => f && f.src === 'mine' ? mine.find(m => m.mine?.id === f.entryId) || f : f;

export const foodsReady = () => ask('ready');
export async function findFoods(q, aq, mine) {
  const r = await ask('find', { q, aq, mine: slim(mine) });
  if (r.wide) r.wide = Object.assign(r.wide.map(f => back(f, mine)), { suggest: r.suggest });
  return r;
}
export async function matchFoods(texts, mine) {
  return (await ask('match', { texts, mine: slim(mine) })).map(m => ({ ...m, found: m.found.map(f => back(f, mine)) }));
}
export const barcodeFood = async (codes, mine) => back(await ask('barcode', { codes, mine: slim(mine) }), mine);
export const commonFood = name => ask('common', { name });
