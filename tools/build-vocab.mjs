// Builds data/foodvocab.json: the food search's spelling list, made ahead of time so the phone doesn't (2.36, review 55).
// Run after tools/build-foods.py, build-everyday.py or the restaurant list changes:  node tools/build-vocab.mjs
// It loads the lists exactly as the app does (js/foods.js) and saves foodVocab() as [word, count] pairs.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
// The old data/foodvocab.json is never read (2.38, review 60): loadFoods() would load it first, and the "new" list would be the old one.
globalThis.fetch = async path => { const f = String(path instanceof URL ? path.pathname : path); const t = f.endsWith('data/foodvocab.json') ? null : await readFile(path instanceof URL ? path : root + path, 'utf8').catch(() => null); return { ok: t !== null, json: async () => JSON.parse(t) }; };
const before = await readFile(root + 'data/foodvocab.json', 'utf8').catch(() => '');
const foods = await import(root + 'js/foods.js');
await foods.loadFoods();
const pairs = [...foods.foodVocab()].sort((a, b) => a[0] < b[0] ? -1 : 1);
await writeFile(root + 'data/foodvocab.json', JSON.stringify(pairs));
console.log('data/foodvocab.json:', pairs.length, 'words');
// Phones keep this file in the data cache, which only refreshes when DATA_VERSION in sw.js changes.
if (JSON.stringify(pairs) !== before) console.log('The list changed. Bump DATA_VERSION in sw.js so phones get it.');
