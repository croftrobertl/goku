// Builds data/foodvocab.json: the food search's spelling list, made ahead of time so the phone doesn't (2.36, review 55).
// Run after tools/build-foods.py, build-everyday.py or the restaurant list changes:  node tools/build-vocab.mjs
// It loads the lists exactly as the app does (js/foods.js) and saves foodVocab() as [word, count] pairs.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
globalThis.fetch = async path => { const t = await readFile(path instanceof URL ? path : root + path, 'utf8').catch(() => null); return { ok: t !== null, json: async () => JSON.parse(t) }; };
const foods = await import(root + 'js/foods.js');
await foods.loadFoods();
const pairs = [...foods.foodVocab()].sort((a, b) => a[0] < b[0] ? -1 : 1);
await writeFile(root + 'data/foodvocab.json', JSON.stringify(pairs));
console.log('data/foodvocab.json:', pairs.length, 'words');
