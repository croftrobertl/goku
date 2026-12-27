// Cloud sync (2.24): one account per profile, zero-knowledge, automatic once signed in.
// Off until someone signs in: with no account linked, this file makes no network requests at all.
//
// Each phone keeps a link per profile in meta "sync:<profileId>":
//   { user, token, key (the data key), since (last change number seen), known: { entryId: updatedAt }, profileHash, lastAt, error,
//     snapAt (when the last backup copy was sent), snapDirty (changes synced since then) }
// "known" is what this phone and the server last agreed on, so changes are found by comparing, with no hooks:
//   an entry whose updatedAt differs is sent; an id in "known" that's gone from the phone is sent as deleted.
// The newest edit wins (by updatedAt). The server can't read anything; see synccrypto.js.
import * as db from './db.js';
import * as K from './synccrypto.js';
import { S, newProfile, today, noteAgreed, freshProfile, joinCloud } from './state.js';
import { joins, joinDays, sameDay, changedAfter } from './daymerge.js';

const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
export const SYNC_URL = LOCAL ? 'http://127.0.0.1:8787' : 'https://goku-sync.croftrobertl.workers.dev';
const PROFILE_ID = '~profile'; // the profile's own settings travel as one record under this id
const MAX_BATCH = 150, MAX_BATCH_BYTES = 900 * 1024;
const SNAP_GAP = 10 * 60000; // a backup copy at most this often
const linkKey = pid => 'sync:' + pid;

export class SyncError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
async function call(path, body, token) {
  let r;
  try {
    r = await fetch(SYNC_URL + '/v1/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body), cache: 'no-store' });
  } catch { throw new SyncError('No connection. Your data is safe on this phone and will sync later.', 0); }
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new SyncError(out.error || 'The sync server had a problem. Try again later.', r.status);
  return out;
}

// The same, for the two backup-history calls that send or fetch a file instead of JSON.
async function callFile(path, { headers = {}, body }, token) {
  let r;
  try { r = await fetch(SYNC_URL + '/v1/' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token, ...headers }, body, cache: 'no-store' }); }
  catch { throw new SyncError('No connection. Try again when there\'s internet.', 0); }
  if (!r.ok) throw new SyncError((await r.json().catch(() => ({}))).error || 'The sync server had a problem. Try again later.', r.status);
  return r;
}

export const getLink = pid => db.getMeta(linkKey(pid));
const setLink = (pid, link) => db.setMeta(linkKey(pid), link);
export const isLinked = async pid => !!(await getLink(pid))?.token;

// What of a profile travels: everything except this phone's passcode lock.
const shareable = p => { const { lock, updatedAt, ...rest } = p; return rest; };
const hashOf = async obj => K.b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(obj))));
const entryOut = e => ({ id: e.id, type: e.type, day: e.day, ts: e.ts, updatedAt: e.updatedAt, data: e.data });

// ---------- Account ----------
// New account for this profile: uploads everything on it. Resolves with the recovery key to show once.
export async function signUp(p, user, password) {
  user = K.normUser(user);
  const recovery = K.newRecoveryKey(), raw = K.newDataKey();
  const P = await K.fromPassword(user, password), R = await K.fromRecovery(K.parseRecoveryKey(recovery));
  const { token } = await call('signup', { user, auth: P.auth, recAuth: R.auth, wrapPw: await K.lockKey(raw, P.lock), wrapRec: await K.lockKey(raw, R.lock), kdf: { iter: K.KDF_ITER } });
  await setLink(p.id, { user, token, key: K.b64(raw), since: 0, known: {}, profileHash: '', lastAt: 0, error: '' });
  syncSoon(p.id, 0);
  return recovery;
}

// Signs in to an existing account and brings its profile onto this phone (new, or the same profile if it's already here).
// Resolves with the profile id. The caller sets a passcode for it if the phone needs one.
export async function signIn(user, password, { recovery = null, newPassword = null } = {}) {
  user = K.normUser(user);
  let token, raw;
  if (recovery) { // forgot the password: the recovery key unlocks the data key, then a new password is set
    const bytes = K.parseRecoveryKey(recovery); if (!bytes) throw new SyncError('That recovery key is not complete. It has 32 letters and numbers.', 400);
    const R = await K.fromRecovery(bytes), r1 = await call('recover', { user, recAuth: R.auth });
    raw = await K.unlockKey(r1.wrapRec, R.lock);
    const P = await K.fromPassword(user, newPassword, r1.kdf.iter);
    ({ token } = await call('recover', { user, recAuth: R.auth, auth: P.auth, wrapPw: await K.lockKey(raw, P.lock) }));
  } else {
    const P = await K.fromPassword(user, password), r = await call('login', { user, auth: P.auth });
    raw = await K.unlockKey(r.wrapPw, P.lock); token = r.token;
  }
  const keys = await K.dataKeys(raw), profRid = await K.rid(keys, PROFILE_ID);
  let prof = null, since = 0, more = true;
  while (!prof && more) { // page through until the profile's own record turns up
    const res = await call('sync', { since, push: [] }, token);
    const hit = res.pull.find(x => x.rid === profRid && !x.del);
    if (hit) prof = await K.open(keys, hit.blob);
    since = Math.max(since, ...res.pull.map(x => x.seq)); more = res.more;
  }
  if (!prof) throw new SyncError('This account has no profile yet. Sign in on the phone that made it and let it sync first.', 404);
  const pid = prof.profile.id, existing = S.profiles.find(x => x.id === pid);
  if (!existing) {
    const fresh = newProfile(prof.profile.kind, prof.profile.name);
    const p = { ...fresh, ...prof.profile, id: pid, lock: fresh.lock, updatedAt: prof.updatedAt };
    await db.put('profiles', p); S.profiles.push(p); noteAgreed(p);
  }
  await setLink(pid, { user, token, key: K.b64(raw), since: 0, known: {}, profileHash: '', lastAt: 0, error: '' });
  await syncNow(pid);
  return pid;
}

export async function changePassword(pid, oldPassword, newPassword) {
  const link = await getLink(pid), raw = K.unb64(link.key);
  const O = await K.fromPassword(link.user, oldPassword), N = await K.fromPassword(link.user, newPassword);
  await call('password', { auth: O.auth, newAuth: N.auth, wrapPw: await K.lockKey(raw, N.lock) }, link.token);
}
// Stops syncing on this phone. Nothing is deleted, here or in the cloud.
export async function signOut(pid) {
  const link = await getLink(pid); if (!link) return;
  await call('logout', {}, link.token).catch(() => {}); // signed out locally even when offline
  await db.setMeta(linkKey(pid), null);
}
// Erases the cloud copy for good. This phone keeps its data.
export async function deleteAccount(pid, password) {
  const link = await getLink(pid), P = await K.fromPassword(link.user, password);
  await call('delete', { auth: P.auth }, link.token);
  await db.setMeta(linkKey(pid), null);
}

// ---------- Syncing ----------
const running = new Map();
export function syncNow(pid) {
  if (running.has(pid)) return running.get(pid).then(() => syncNow(pid)); // one at a time; changes made meanwhile get the next run
  const job = run(pid).finally(() => running.delete(pid));
  running.set(pid, job); return job;
}

let applying = false; // while writing what came from the cloud, those writes don't schedule another sync
async function run(pid) {
  const link = await getLink(pid); if (!link?.token) return;
  const p = S.profiles.find(x => x.id === pid); if (!p) return;
  const keys = await K.dataKeys(K.unb64(link.key));
  try {
    await freshProfile(pid);
    let got = 0;
    // 2.49 (review 83): a changed profile first hears what the other phones changed, so the copy it sends already holds both.
    // Only the profile is taken here; everything else waits for the reply below, after this phone's deletions went up.
    if (await hashOf(shareable(p)) !== link.profileHash) {
      const own = await K.rid(keys, PROFILE_ID);
      for (let since = link.since, more = true; more;) {
        const res = await call('sync', { since, push: [] }, link.token);
        const at = link.since; got += await apply(pid, keys, link, res.pull.filter(x => x.rid === own)); link.since = at; // the rest is still to come
        since = Math.max(since, ...res.pull.map(x => x.seq)); more = res.more;
      }
    }
    // 1 what changed here since the last agreement
    const local = await db.byIndex('entries', 'profile', pid), byId = new Map(local.map(e => [e.id, e]));
    const out = [], base = new Map(); // base: the version both sides had, for what changed here since
    for (const e of local) if (link.known[e.id] !== e.updatedAt) { out.push(entryOut(e)); base.set(e.id, link.known[e.id] || 0); }
    const now = Date.now(), gone = (await db.getMeta('gone:' + pid)) || {}; // 2.40 (review 61): a delete counts from when it happened, not from when it synced, so it can't undo newer changes
    for (const id of Object.keys(link.known)) if (!byId.has(id)) out.push({ id, updatedAt: Math.max(gone[id] || 0, link.known[id] + 1), deleted: true });
    const shared = shareable(p), hash = await hashOf(shared);
    if (hash !== link.profileHash) out.push({ id: PROFILE_ID, updatedAt: p.updatedAt || now, profile: shared });
    // 2 send in batches; every reply also brings what other phones changed
    let i = 0, more = true;
    const sent = new Set(); // what this run sent; the reply echoes it back, and it isn't news (2.38, review 60: it redrew the screen after every own edit)
    while (i < out.length || more) {
      const batch = []; let bytes = 0;
      while (i < out.length && batch.length < MAX_BATCH && bytes < MAX_BATCH_BYTES) {
        const o = out[i++], blob = await K.seal(keys, o); bytes += blob.length;
        batch.push({ rid: await K.rid(keys, o.id), v: o.updatedAt, del: !!o.deleted, blob, _o: o });
      }
      const res = await call('sync', { since: link.since, push: batch.map(({ _o, ...x }) => x) }, link.token);
      for (const b of batch) sent.add(b.rid + ':' + b.v);
      for (const b of batch) { const o = b._o; if (o.id === PROFILE_ID) link.profileHash = hash; else if (o.deleted) delete link.known[o.id]; else link.known[o.id] = o.updatedAt; }
      got += await apply(pid, keys, link, res.pull, sent, base);
      more = res.more;
    }
    link.lastAt = Date.now(); link.error = '';
    if (got) window.goku?.render?.(); // only when another phone's changes arrived, so typing isn't interrupted
    // Backup history: after changes, send a fresh copy of the whole profile (today's replaces today's earlier one).
    if (out.length || got) link.snapDirty = true;
    if ((link.snapDirty || !link.snapAt) && Date.now() - (link.snapAt || 0) > SNAP_GAP) {
      try { await sendSnapshot(p, keys, link.token); link.snapAt = Date.now(); link.snapDirty = false; } catch { /* next sync tries again */ }
    }
  } catch (e) {
    link.error = e instanceof SyncError ? e.message : 'Sync stopped: ' + (e.message || 'unknown problem');
    if (e.status === 401) link.token = ''; // signed out elsewhere (password reset): sign in again
  }
  const again = link.again; delete link.again;
  if (!(await getLink(pid))) return; // 2.36 (review 55): signed out while this ran; don't write the link back
  await setLink(pid, link);
  await db.pruneGone(pid, link.known);
  if (again && !link.error) syncSoon(pid, 300); // a joined day goes back up, so every phone has it
  dispatchEvent(new CustomEvent('goku-sync', { detail: { pid, error: link.error, lastAt: link.lastAt } })); // for a status line on screen
}

// Writes what came from the cloud, keeping whichever copy was edited last.
async function apply(pid, keys, link, pull, sent = new Set(), base = new Map()) {
  applying = true; let n = 0;
  try {
    for (const x of pull) {
      if (!sent.has(x.rid + ':' + x.v)) n += await applyOne(pid, keys, link, x, base);
      link.since = Math.max(link.since, x.seq); // 2.36 (review 55): only after the record is written, so a failed write is fetched again
    }
  } finally { applying = false; }
  return n;
}
async function applyOne(pid, keys, link, x, base) {
  let n = 0;
  {
      const o = await K.open(keys, x.blob).catch(() => null); if (!o || typeof o.id !== 'string') return 0;
      if (o.id === PROFILE_ID) {
        const p = S.profiles.find(q => q.id === pid); if (!p || !o.profile) return 0;
        // 2.49 (review 83): the two copies are joined setting by setting (profmerge.js), so neither phone's change is lost. Where
        // an older Goku left no times, the other copy wins when nothing changed here since the last agreement (2.36), else the newer one.
        const untouched = await hashOf(shareable(p)) === link.profileHash;
        const { got, more } = await joinCloud(pid, { ...o.profile, updatedAt: o.updatedAt || 0 }, untouched || (o.updatedAt || 0) > (p.updatedAt || 0));
        if (more) { link.profileHash = ''; link.again = true; } else link.profileHash = await hashOf(shareable(p)); // what the other copy lacks goes back up
        if (got) n++;
        return n;
      }
      const mine = await db.get('entries', o.id);
      // 2.45 (review 77): a day's food, symptoms and check-in are joined part by part, so neither phone's log is lost.
      if (mine && joins(mine.type)) {
        const agreed = base.has(o.id) ? base.get(o.id) : link.known[o.id] || 0, dirty = mine.updatedAt !== agreed;
        const at = Math.max(Date.now(), mine.updatedAt + 1, (o.updatedAt || 0) + 1), write = data => db.put('entries', { ...mine, data, updatedAt: at });
        if (o.deleted) { // the other phone emptied the day: only what was added here since is kept
          const left = dirty && changedAfter(mine.type, mine.data, Math.min(agreed, o.updatedAt));
          delete link.known[o.id];
          if (left) { await write(left); link.again = true; } else await db.del('entries', o.id);
          return 1;
        }
        const both = joinDays(mine.type, mine, o);
        if (sameDay(mine.type, both, o.data)) {
          const news = !sameDay(mine.type, mine.data, o.data);
          if (news || mine.updatedAt <= o.updatedAt) { await db.put('entries', { ...entryOut(o), profileId: pid }); link.known[o.id] = o.updatedAt; }
          return news ? 1 : 0;
        }
        await write(both); link.again = true;
        return sameDay(mine.type, both, mine.data) ? 0 : 1;
      }
      if (o.deleted) {
        if (mine && mine.updatedAt <= o.updatedAt) { await db.del('entries', o.id); n++; }
        if (!mine || mine.updatedAt <= o.updatedAt) delete link.known[o.id];
      } else if (!mine || mine.updatedAt < o.updatedAt) {
        await db.put('entries', { ...entryOut(o), profileId: pid });
        link.known[o.id] = o.updatedAt; n++;
      } else if (mine.updatedAt === o.updatedAt) link.known[o.id] = o.updatedAt;
      // a newer copy here stays, and goes up on the next run
  }
  return n;
}

// ---------- Backup history (2.26) ----------
// One encrypted copy of the profile per day in the cloud, 90 days kept. The copy is the same thing Export Backup makes.
async function sendSnapshot(p, keys, token, { pre = false } = {}) {
  const obj = await (await import('./settings.js')).buildExport(p);
  const meta = await K.seal(keys, { n: obj.entries.length }); // the list shows this without downloading the copy
  await callFile('snapput', { headers: { 'Content-Type': 'application/octet-stream', 'X-Snap-Day': today(p), 'X-Snap-Meta': meta, ...(pre ? { 'X-Snap-Pre': '1' } : {}) }, body: await K.sealFile(keys, obj) }, token);
}
const linkKeys = async pid => { const link = await getLink(pid); if (!link?.token) throw new SyncError('Sign in again.', 401); return { link, keys: await K.dataKeys(K.unb64(link.key)) }; };
// Saves a copy of right now, kept apart from the daily ones, so a restore can be undone.
export async function snapshotBeforeRestore(pid) {
  const { link, keys } = await linkKeys(pid);
  await sendSnapshot(S.profiles.find(x => x.id === pid), keys, link.token, { pre: true });
}
// Newest first: [{ id, at, pre, n (entries, or null) }]
export async function listSnapshots(pid) {
  const { link, keys } = await linkKeys(pid), { snaps } = await call('snaps', {}, link.token);
  return Promise.all(snaps.map(async s => ({ id: s.id, at: s.at, pre: s.pre, n: (await K.open(keys, s.meta).catch(() => null))?.n ?? null })));
}
// Downloads and unlocks one copy. Resolves with the same object Export Backup writes.
export async function getSnapshot(pid, id) {
  const { link, keys } = await linkKeys(pid);
  const r = await callFile('snapget', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }, link.token);
  return K.openFile(keys, await r.arrayBuffer());
}

// ---------- When to sync ----------
const timers = new Map();
export function syncSoon(pid, ms = 4000) {
  clearTimeout(timers.get(pid));
  timers.set(pid, setTimeout(() => { timers.delete(pid); syncNow(pid); }, ms));
}
// On start: sync every linked profile now, the open one again a few seconds after each change, and when the phone comes back online.
export async function startSync() {
  const linked = [];
  for (const p of S.profiles) if (await isLinked(p.id)) linked.push(p.id);
  db.onChange(() => { if (!applying && S.current) isLinked(S.current).then(on => on && syncSoon(S.current)); });
  addEventListener('online', () => { if (S.current) isLinked(S.current).then(on => on && syncSoon(S.current, 500)); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.current) isLinked(S.current).then(on => on && syncSoon(S.current, 500)); });
  for (const pid of linked) syncSoon(pid, 300);
}
