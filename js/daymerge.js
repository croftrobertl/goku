// One day, two phones (2.45, review 77). A day's food, symptoms and check-in are each one entry, so the newer copy used to
// replace the other phone's. Now every change inside the day is stamped as it is saved, and two copies are joined:
//   items   each food or supplement has an id. "seen" lists every id this copy has known, so an id in "seen" that is no
//           longer in the list was deleted, and one the copy never saw is simply new to it.
//   answers the one answered last wins, question by question (data.t = when each was changed)
//   water   each phone adds up its own taps (data.wd = { phone: [ounces, when] }), so none are lost
// Joining gives the same result on both phones, whichever comes first.
const LIST = { food: 'items', gut: 'supps', checkin: null };
export const joins = type => type in LIST;

const META = new Set(['seen', 't', 'since', 'wd']);
const bare = ({ id, at, ...x }) => JSON.stringify(x);
const hash = s => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const empty = v => v == null || (Array.isArray(v) && !v.length);
const newId = now => now.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const fields = (d, list) => Object.keys(d).filter(k => !META.has(k) && k !== list && !(list === 'items' && k === 'water') && !(list === 'supps' && k === 'supplements' && d.supps));

// Items saved before 2.45 have no id. Both phones work out the same one from what the item says.
function named(list = []) {
  const n = {}, used = new Set();
  return list.map(it => {
    if (it.id && !used.has(it.id)) { used.add(it.id); return it; }
    const h = 'o' + hash(bare(it)); n[h] = (n[h] || 0) + 1;
    const id = h + '-' + n[h]; used.add(id); return { ...it, id };
  });
}
const waterSum = wd => Math.max(0, Math.round(Object.values(wd).reduce((a, x) => a + x[0], 0) * 1000) / 1000);
const waterParts = d => d?.wd || (d?.water ? { o: [d.water, 0] } : {});

// Called for every save of one of these entries: next (the caller's object, completed in place) against prev (what is stored).
export function stampDay(type, prev, next, now, phone = 'x', goneAt = 0) {
  const list = LIST[type], had = named(prev?.[list]), byId = new Map(had.map(x => [x.id, x]));
  if (list && (next[list] || had.length)) {
    const now_ = next[list] ||= [], old = {}; // an item that came without an id is matched to the stored one that says the same
    for (const x of had) (old[bare(x)] ||= []).push(x.id);
    const taken = new Set(now_.map(x => x.id).filter(id => byId.has(id)));
    const used = new Set();
    now_.forEach((it, i) => {
      let id = byId.has(it.id) && !used.has(it.id) ? it.id : null;
      if (!id && !it.id) id = (old[bare(it)] || []).find(x => !used.has(x) && !taken.has(x)) || null;
      const was = id && byId.get(id), same = was && bare(was) === bare(it), at = same ? was.at || 0 : now;
      id ||= newId(now); used.add(id);
      if (it.id && it.id !== id) now_[i] = { ...it, id, at }; else { it.id = id; it.at = at; } // a copy of another day's item stays its own
    });
    // Something the caller never had on screen (another phone's, or another window's) is kept, not deleted.
    const knew = next.seen && new Set(next.seen);
    if (knew) for (const x of had) if (!used.has(x.id) && !knew.has(x.id)) { now_.push(x); used.add(x.id); }
    next.seen = [...new Set([...(prev?.seen || []), ...had.map(x => x.id), ...used])].slice(-600);
  }
  const t = { ...(prev?.t || {}) };
  for (const k of new Set([...fields(next, list), ...fields(prev || {}, list)]))
    if (JSON.stringify(next[k] ?? null) !== JSON.stringify(prev?.[k] ?? null) && (prev && !empty(prev[k]) || !empty(next[k]))) t[k] = now;
  next.t = t;
  if (type === 'food') {
    const was = waterSum(waterParts(next.wd || !prev ? next.wd ? next : null : prev)), d = (next.water || 0) - was, wd = { ...waterParts(prev) };
    if (Math.abs(d) > 1e-6) wd[phone] = [Math.round(((wd[phone]?.[0] || 0) + d) * 1000) / 1000, now];
    next.wd = wd; next.water = Object.keys(wd).length ? waterSum(wd) : next.water ?? null;
  }
  const since = Math.max(prev?.since || 0, next.since || 0, goneAt); if (since) next.since = since;
  return next;
}

// Only what changed after a moment: what is left of a day when it was deleted on another phone, or replaced from a backup.
export function changedAfter(type, d, at) {
  const list = LIST[type], out = { ...d, t: {}, since: Math.max(at, d.since || 0) };
  if (list) out[list] = named(d[list]).filter(x => (x.at || 0) > at);
  for (const k of fields(d, list)) if ((d.t?.[k] || 0) > at) out.t[k] = d.t[k]; else delete out[k];
  if (type === 'food') { out.wd = Object.fromEntries(Object.entries(waterParts(d)).filter(([, x]) => x[1] > at)); out.water = Object.keys(out.wd).length ? waterSum(out.wd) : null; }
  if (list === 'supps') out.supplements = [...new Set((out.supps || []).map(s => s.name.toLowerCase()))];
  const any = (list && out[list]?.length) || Object.keys(out.t).length || out.water;
  return any ? out : null;
}

// a and b are { data, updatedAt }. The newer one's order is kept; the other's extra items follow.
export function joinDays(type, a, b) {
  const list = LIST[type]; let [x, y] = a.updatedAt >= b.updatedAt ? [a, b] : [b, a];
  if ((x.data.since || 0) !== (y.data.since || 0)) { // one was replaced from a backup: only what came after that is joined
    const at = Math.max(x.data.since || 0, y.data.since || 0), cut = e => (e.data.since || 0) === at ? e : { ...e, data: changedAfter(type, e.data, at) || { since: at, t: {} } };
    x = cut(x); y = cut(y);
  }
  const X = x.data, Y = y.data, out = { t: {} };
  if (list && (X[list] || Y[list])) {
    const xi = named(X[list]), yi = named(Y[list]), xs = new Set(X.seen || []), ys = new Set(Y.seen || []), ym = new Map(yi.map(i => [i.id, i])), xm = new Map(xi.map(i => [i.id, i]));
    const pick = (p, q) => (p.at || 0) !== (q.at || 0) ? ((p.at || 0) > (q.at || 0) ? p : q) : bare(p) >= bare(q) ? p : q;
    out[list] = [...xi.filter(i => ym.has(i.id) || !ys.has(i.id)).map(i => ym.has(i.id) ? pick(i, ym.get(i.id)) : i), ...yi.filter(i => !xm.has(i.id) && !xs.has(i.id))];
    out.seen = [...new Set([...ys, ...xs, ...xi.map(i => i.id), ...yi.map(i => i.id)])].slice(-600);
  }
  const when = (e, k) => e.data.t?.[k] ?? (e.data.t ? 0 : e.updatedAt);
  for (const k of new Set([...fields(X, list), ...fields(Y, list)])) {
    const hx = !empty(X[k]), hy = !empty(Y[k]), tx = hx || X.t?.[k] ? when(x, k) : -1, ty = hy || Y.t?.[k] ? when(y, k) : -1;
    const from = tx !== ty ? (tx > ty ? X : Y) : JSON.stringify(X[k] ?? null) >= JSON.stringify(Y[k] ?? null) ? X : Y;
    if (from[k] !== undefined) out[k] = from[k];
    const t = Math.max(X.t?.[k] || 0, Y.t?.[k] || 0); if (t) out.t[k] = t;
  }
  if (list === 'supps' && out.supps) out.supplements = [...new Set(out.supps.map(s => s.name.toLowerCase()))];
  if (type === 'food') {
    const p = waterParts(X), q = waterParts(Y), wd = {};
    for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) wd[k] = !q[k] ? p[k] : !p[k] ? q[k] : p[k][1] !== q[k][1] ? (p[k][1] > q[k][1] ? p[k] : q[k]) : (p[k][0] >= q[k][0] ? p[k] : q[k]);
    out.wd = wd; out.water = Object.keys(wd).length ? waterSum(wd) : null;
  }
  const since = Math.max(X.since || 0, Y.since || 0); if (since) out.since = since;
  return out;
}

// The same day, whatever order its parts are in.
export function sameDay(type, a, b) {
  const list = LIST[type], flat = d => JSON.stringify([list ? named(d[list]).map(x => [x.id, x.at || 0, bare(x)].join()).sort() : 0, [...(d.seen || [])].sort(),
    fields(d, list).filter(k => !empty(d[k])).sort().map(k => [k, d[k]]), Object.entries(d.t || {}).sort(), Object.entries(waterParts(d)).sort(), d.since || 0]);
  return flat(a) === flat(b);
}
