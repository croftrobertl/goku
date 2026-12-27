// One profile, two phones (2.49, review 83). A profile used to travel as one piece, so logging a food on one phone could
// undo a setting just changed on another. Now p.pt keeps when each part last changed ({ 'settings.kcalTarget': time }), and
// two copies are joined part by part. A part that is gone but has a time was removed on purpose.
const DEEP = new Set(['settings', 'modules', 'about', 'coach', 'kid', 'healthGone']); // these are joined key by key; everything else as a whole
const SKIP = new Set(['id', 'pt', 'updatedAt', 'lock']); // the passcode lock belongs to one phone
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
const canon = v => JSON.stringify(v, (k, x) => plain(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x) ?? '';
export const same = (a, b) => canon(a) === canon(b);
const split = path => { const i = path.indexOf('.'); return i < 0 ? [path] : [path.slice(0, i), path.slice(i + 1)]; };
export const partOf = (p, path) => { const [a, b] = split(path); return b === undefined ? p?.[a] : p?.[a]?.[b]; };
export function setPart(p, path, v) {
  const [a, b] = split(path);
  if (b === undefined) { if (v === undefined) delete p[a]; else p[a] = v; return; }
  if (v === undefined) { if (p[a]) delete p[a][b]; } else (p[a] ||= {})[b] = v;
}
export function parts(...copies) {
  const out = new Set();
  for (const p of copies) for (const k of Object.keys(p || {})) {
    if (SKIP.has(k)) continue;
    if (DEEP.has(k) && plain(p[k])) for (const s of Object.keys(p[k])) out.add(k + '.' + s); else if (p[k] !== undefined && !(DEEP.has(k) && p[k] == null)) out.add(k);
  }
  return out;
}
// What differs between two copies.
export const changedParts = (was, now) => [...parts(was, now)].filter(k => !same(partOf(was, k), partOf(now, k)));

// Brings another window's or phone's copy into mine, in place, so a screen left open keeps it. The part changed last wins.
// Parts with the same time (saved before 2.49, or by an older Goku) come from the copy `theirs` says is preferred.
// Returns { got: something here changed, more: the result has something the other copy lacks }.
export function joinProfile(mine, other, theirs) {
  let got = false;
  const pt = {};
  for (const k of new Set([...parts(mine, other), ...Object.keys(mine.pt || {}), ...Object.keys(other.pt || {})])) {
    const a = partOf(mine, k), b = partOf(other, k), ta = mine.pt?.[k] || 0, tb = other.pt?.[k] || 0;
    if (ta || tb) pt[k] = Math.max(ta, tb);
    if (same(a, b)) continue;
    let take = tb !== ta ? tb > ta : theirs;
    // A whole part an older Goku doesn't know is kept, not dropped; a waiting time zone change that was cancelled does go.
    if (ta === tb && !k.includes('.') && k !== 'tzNext' && (take ? b : a) === undefined) take = !take;
    if (take) { setPart(mine, k, b === undefined ? undefined : structuredClone(b)); got = true; }
  }
  if (Object.keys(pt).length) mine.pt = pt;
  return { got, more: changedParts(other, mine).length > 0 || !same(other.pt || {}, pt) };
}
