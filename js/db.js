// Tiny IndexedDB wrapper. One database for the whole app; every record
// carries a profileId so profiles never mix.
export const DB_NAME = 'goku';
export const DB_VERSION = 1;

// Each entry in MIGRATIONS upgrades the schema from version i to i + 1.
const MIGRATIONS = [
  db => {
    db.createObjectStore('profiles', { keyPath: 'id' });
    const e = db.createObjectStore('entries', { keyPath: 'id' });
    e.createIndex('profile', 'profileId');
    e.createIndex('profileType', ['profileId', 'type']);
    e.createIndex('profileDay', ['profileId', 'day']);
    db.createObjectStore('meta', { keyPath: 'key' });
  },
];

// The connection is reopened if the browser closes it (WebKit can drop it while
// the app is in the background), and a failed open is never cached.
let dbp = null;
export function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = ev => {
      for (let v = ev.oldVersion; v < DB_VERSION; v++) MIGRATIONS[v](req.result, req.transaction);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => { dbp = null; };
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => { dbp = null; reject(req.error); };
    req.onblocked = () => { dbp = null; reject(new Error('Close other Goku windows and try again.')); };
  });
  return dbp;
}

// Runs fn(db) and, if the connection turned out to be dead, reopens once and retries.
async function withDb(fn) {
  try { return await fn(await open()); }
  catch (e) {
    if (e?.name !== 'InvalidStateError' && !/connection|closing|closed/i.test(e?.message || '')) throw e;
    dbp = null;
    return fn(await open());
  }
}

function run(db, stores, mode, body) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Save cancelled'));
    try { body(tx, v => { result = v; }); } catch (e) { try { tx.abort(); } catch { /* already finished */ } reject(e); }
  });
}

const req1 = (s, mode, op) => withDb(db => run(db, s, mode, (tx, set) => {
  const r = op(tx.objectStore(s)); r.onsuccess = () => set(r.result);
}));

// While a screen is being drawn (2.15), the same read is done once and shared; any write clears it.
let memo = null;
export const memoOn = () => { memo = new Map(); };
export const memoOff = () => { memo = null; };
const shared = (k, read) => { if (!memo) return read(); if (!memo.has(k)) memo.set(k, read()); return memo.get(k); };
const wrote = v => { memo?.clear(); return v; };
// Sync (2.24) listens for changes to profiles and entries (never its own bookkeeping in "meta").
const listeners = new Set();
export const onChange = f => listeners.add(f);
const changed = (s, v) => { if (s !== 'meta') for (const f of listeners) f(s); return v; };
export const get = (s, key) => shared(`g|${s}|${JSON.stringify(key)}`, () => req1(s, 'readonly', os => os.get(key)));
export const all = s => req1(s, 'readonly', os => os.getAll());
export const put = (s, val) => { wrote(); return req1(s, 'readwrite', os => os.put(val)).then(wrote).then(v => changed(s, v)); };
export const del = (s, key) => { wrote(); return (s === 'entries' ? delEntry(key) : req1(s, 'readwrite', os => os.delete(key))).then(wrote).then(v => changed(s, v)); };
// 2.40 (review 61): when an entry goes away, the moment it happened is kept (meta "gone:<profile>") for entries the
// cloud knows about, in the same transaction. Sync sends that time, so a change made later on another phone wins.
const delEntry = id => withDb(db => run(db, ['entries', 'meta'], 'readwrite', tx => {
  const os = tx.objectStore('entries'), g = os.get(id);
  g.onsuccess = () => { if (g.result) { os.delete(id); noteGone(tx, g.result.profileId, [id]); } };
}));
function noteGone(tx, pid, ids) {
  const ms = tx.objectStore('meta'), l = ms.get('sync:' + pid);
  l.onsuccess = () => {
    const known = l.result?.value?.known, mine = known ? ids.filter(id => id in known) : [];
    if (!mine.length) return;
    const r = ms.get('gone:' + pid), now = Date.now();
    r.onsuccess = () => ms.put({ key: 'gone:' + pid, value: { ...(r.result?.value || {}), ...Object.fromEntries(mine.map(id => [id, now])) } });
  };
}
// Forgets the times of deletes the cloud has already heard about.
export const pruneGone = (pid, known) => withDb(db => run(db, 'meta', 'readwrite', tx => {
  const ms = tx.objectStore('meta'), r = ms.get('gone:' + pid);
  r.onsuccess = () => { if (r.result) ms.put({ key: 'gone:' + pid, value: Object.fromEntries(Object.entries(r.result.value || {}).filter(([id]) => id in known)) }); };
})).then(wrote);
export const byIndex = (s, index, key) => shared(`i|${s}|${index}|${JSON.stringify(key)}`, () => req1(s, 'readonly', os => os.index(index).getAll(key)));
export const byIndexRange = (s, index, lo, hi) => req1(s, 'readonly', os => os.index(index).getAll(IDBKeyRange.bound(lo, hi)));

export const putMany = (s, vals) => (wrote(), withDb(db => run(db, s, 'readwrite', tx => {
  const os = tx.objectStore(s);
  for (const v of vals) os.put(v);
})).then(wrote).then(v => changed(s, v)));

// Deletes a profile's entries and writes the new ones in ONE transaction:
// if any write fails, nothing is deleted.
export const replaceProfileEntries = (profileId, vals) => (wrote(), withDb(db => run(db, ['entries', 'meta'], 'readwrite', tx => {
  const os = tx.objectStore('entries'), kept = new Set(vals.map(v => v.id)), gone = [];
  const cur = os.index('profile').openKeyCursor(IDBKeyRange.only(profileId));
  cur.onsuccess = () => {
    const c = cur.result;
    if (c) { os.delete(c.primaryKey); if (!kept.has(c.primaryKey)) gone.push(c.primaryKey); c.continue(); }
    else { for (const v of vals) os.put(v); noteGone(tx, profileId, gone); }
  };
})).then(wrote).then(v => changed('entries', v)));

// Removes a profile, all its entries and its meta keys, in one transaction.
export const deleteProfile = profileId => (wrote(), withDb(db => run(db, ['profiles', 'entries', 'meta'], 'readwrite', tx => {
  tx.objectStore('profiles').delete(profileId);
  const os = tx.objectStore('entries');
  const cur = os.index('profile').openKeyCursor(IDBKeyRange.only(profileId));
  cur.onsuccess = () => { const c = cur.result; if (c) { os.delete(c.primaryKey); c.continue(); } };
  for (const k of ['run:', 'moverun:', 'careread:', 'seeded:', 'sync:', 'gone:']) tx.objectStore('meta').delete(k + profileId);
})).then(wrote));

// Everything on this phone, every profile, log and setting (2.27, the family reset).
export const clearAll = () => (wrote(), withDb(db => run(db, ['profiles', 'entries', 'meta'], 'readwrite', tx => {
  for (const st of ['profiles', 'entries', 'meta']) tx.objectStore(st).clear();
})).then(wrote));

export const getMeta = async key => (await get('meta', key))?.value;
export const setMeta = (key, value) => put('meta', { key, value });

export async function requestPersist() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist();
    return true;
  } catch { return false; }
}

// Reads an entry and writes its new version in one transaction (2.45), so two quick saves can't cross. make(stored or undefined, when it was deleted).
export const putEntry = (id, pid, make) => { wrote(); let made; return withDb(db => run(db, ['entries', 'meta'], 'readwrite', tx => {
  const os = tx.objectStore('entries'), r = os.get(id), g = tx.objectStore('meta').get('gone:' + pid);
  g.onsuccess = () => { made = make(r.result, r.result ? 0 : g.result?.value?.[id] || 0); os.put(made); };
})).then(wrote).then(() => changed('entries', made)); };

// The same for a profile (2.49): make(what is stored now) returns the copy to store.
export const putProfile = (id, make) => { wrote(); return withDb(db => run(db, 'profiles', 'readwrite', tx => {
  const os = tx.objectStore('profiles'), r = os.get(id);
  r.onsuccess = () => os.put(make(r.result));
})).then(wrote).then(() => changed('profiles')); };

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() :
  Date.now().toString(36) + Math.random().toString(36).slice(2));
