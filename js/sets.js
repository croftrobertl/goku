// Ready-made sets, swapping a move, and the person's own named sets (2.45, reviews 77 to 79).
import { profile, saveProfile } from './state.js';
import { esc, overlay, ask, toast, guard, sources } from './ui.js';
import { dropWord, popout } from './compact.js';
import { MOVES, LEVELS, moveById, nameIn, sidedOf, kindOf, areaOf, searchMoves } from './moves.js';
import { AREAS, ROUTINES } from './library.js';
import { artOf, miniMap, musclesOf, musclesReady } from './muscles.js';
import { playSet, setMinutes, amount, srcLinks, hurtList } from './setrun.js';
import { steadyOn, steadyMark, askFirst, asIs, STEADY_SETS } from './steady.js';

export const HOLDS = [15, 20, 30, 45, 60], MAX_SET = 20, MAX_SETS = 12;
const WARM = AREAS.mobility.at(-1); // moving warm-ups, which don't stand in for a held stretch
const GROUP = { stretches: 'mobility', yoga: 'yoga', pilates: 'pilates' }; // a tab on Moves, and its group
// pic: a set's own drawing of a move, when the move's usual one shows it another way (lying down, or with dumbbells).
export const thumb = (id, pic) => { const a = pic ? { end: pic } : artOf(id); return `<span class="lthumb${a ? ' art' : ''}" aria-hidden="true">${a ? `<img src="${a.end}" alt="" loading="lazy" decoding="async">` : miniMap(id)}</span>`; };
export const mark = (p, id) => steadyMark(p, id) ? `<span class="askmark">${steadyMark(p, id)}</span>` : '';

// ---------- A ready-made set, with the person's own swaps ----------
// The new move takes the old one's time or a gentle number of reps, and drops its note, which was about the old move.
function swapped(x, id) {
  const m = moveById(id), sides = sidedOf(m) ? 2 : 1;
  return { id, was: x.id, ...(m.mode === 'hold' ? { secs: x.secs ? Math.min(x.secs, 60) : 30 } : { reps: 8 }), sides };
}
export const itemsOf = (p, r) => r.moves.map(x => { const to = p.settings.setSwaps?.[r.id]?.[x.id]; return to && moveById(to) && !r.flow ? swapped(x, to) : x; });
const minutesOf = (p, r) => p.settings.setSwaps?.[r.id] ? setMinutes(itemsOf(p, r)) : r.minutes;
// Three moves for the same body part: the same kind first, no harder, with gear that is here, and nothing that hurt.
export function swapsFor(p, r, id, kind = kindOf(moveById(id))) {
  const m = moveById(id), main = musclesOf(id)?.[0] || [], in_ = new Set([...r.moves.map(x => x.id), ...itemsOf(p, r).map(x => x.id)]);
  const gear = new Set(['bw', 'wall', ...(p.about?.equipment || [])]), top = Math.max(1, m.level), hurt = new Set(hurtList(p));
  const score = x => { const mm = musclesOf(x.id); return mm ? mm[0].filter(q => main.includes(q)).length * 4 + (kindOf(x) === kind ? 5 : 0) + (x.mode === m.mode ? 2 : 0) + (areaOf(x) && areaOf(x) === areaOf(m) ? 2 : 0) - (steadyOn(p) && (askFirst(x.id) || asIs(x.id)) ? 20 : 0) - ((areaOf(x) === WARM) !== (areaOf(m) === WARM) ? 6 : 0) - x.level : -99; };
  return MOVES.filter(x => ['stretches', 'yoga', 'pilates'].includes(kindOf(x)) && !in_.has(x.id) && !hurt.has(x.id) && gear.has(x.equip) && x.level <= top && musclesOf(x.id)?.[0].some(q => main.includes(q)))
    .map(x => [score(x), x]).sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name)).slice(0, 3).map(([, x]) => x);
}
async function setSwap(p, rid, from, to) {
  const all = { ...(p.settings.setSwaps || {}) }, one = { ...(all[rid] || {}) };
  if (to) one[from] = to; else delete one[from];
  if (Object.keys(one).length) all[rid] = one; else delete all[rid];
  if (Object.keys(all).length) p.settings.setSwaps = all; else delete p.settings.setSwaps;
  await saveProfile(p);
}
export async function openRoutine(id) {
  const r = ROUTINES.find(x => x.id === id), p = profile(); if (!r) return; await musclesReady().catch(() => {});
  const { el, close } = overlay('', { label: r.name }), inner = el.querySelector('.inner');
  const row = x => { const m = moveById(x.id); if (!m) return '';
    const name = nameIn(m, r.kind), sub = [amount(x), name !== m.name ? `Also called ${m.name}` : ''].filter(Boolean).join(' · '), from = x.was || x.id;
    return `<li class="srow"><button class="librow" data-mv="${m.id}">${thumb(m.id, x.pic)}<span class="ltext"><b data-raw>${esc(name)}</b><span class="chain" data-raw>${mark(p, m.id)}${esc(sub)}${x.note ? `<br>${esc(x.note)}` : ''}${x.was ? `<br>In place of ${esc(nameIn(moveById(x.was), r.kind))}` : ''}</span></span></button>${r.flow ? '' : `<button class="cta2 swapb" data-swap="${from}" aria-label="Swap ${esc(name)}">Swap</button>`}</li>`; };
  const draw = () => { const items = itemsOf(p, r), top = inner.querySelector('.scroll')?.scrollTop || 0; inner.innerHTML = `<div class="row mhead"><h1 style="text-align:left" data-raw>${esc(r.name)}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="mactions"><button class="cta" id="rgo">Start</button></div>
    <div class="scroll"><p class="sub" style="text-align:center" data-raw>About ${minutesOf(p, r)} minutes · ${LEVELS[r.level]} · ${r.moves.length} ${r.flow ? 'steps' : 'moves'}</p>
      <p>${esc(r.when)} ${esc(r.why)}</p>
      <ol class="list librows rlist">${items.map(row).join('')}</ol>
      <p class="note">Move slowly, and stop if anything hurts. Each move's page says who should skip it.</p>${sources(srcLinks(r.src))}</div>`; inner.querySelector('.scroll').scrollTop = top; };
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') close();
    if (b.id === 'rgo') { close(); playSet({ name: r.name, kind: r.kind, items: itemsOf(p, r), flow: !!r.flow, rounds: r.rounds }); }
    if (b.dataset.mv) { const { showMove } = await import('./movepicker.js'); showMove(b.dataset.mv); }
    if (b.dataset.swap) { const from = b.dataset.swap, to = await pickSwap(p, r, from); if (to === undefined) return; await setSwap(p, r.id, from, to); draw(); inner.querySelector(`[data-swap="${from}"]`)?.focus({ preventScroll: true }); toast(to ? `Goku will use ${moveById(to).name} in this set from now on.` : 'The first move is back.'); }
  }));
  draw();
}
// Resolves to the new move, null to put the first one back, or undefined when nothing was picked.
function pickSwap(p, r, from) {
  const now = p.settings.setSwaps?.[r.id]?.[from], list = swapsFor(p, r, from), was = nameIn(moveById(from), r.kind);
  return new Promise(resolve => {
    const { el, close } = overlay(`<div class="row mhead"><h1 style="text-align:left">Swap ${esc(now ? moveById(now).name : was)}</h1><button class="cta2" data-close id="x">Close</button></div>
      <p class="sub" style="text-align:center">${list.length ? 'These moves are for the same body part.' : 'Goku has no other move for this body part yet.'}</p>
      <div class="scroll"><ul class="list librows">${list.map(m => `<li><button class="librow" data-to="${m.id}">${thumb(m.id)}<span class="ltext"><b data-raw>${esc(m.name)}</b><span class="chain" data-raw>${mark(p, m.id)}${esc([LEVELS[m.level], sidedOf(m) ? 'each side' : ''].filter(Boolean).join(' · '))}</span></span></button></li>`).join('')}</ul>
      ${now ? `<button class="cta2" id="back" style="width:100%;margin-top:10px">Put ${esc(was)} Back</button>` : ''}</div>`, { label: 'Swap a move' });
    const end = v => { close(); resolve(v); };
    el.addEventListener('shut', () => resolve(undefined));
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'x') end(undefined); else if (b.id === 'back') end(null); else if (b.dataset.to) end(b.dataset.to); });
  });
}
const setPic = r => r.pic || r.moves[Math.min(2, r.moves.length - 1)].id;
export const routineRow = (p, r) => `<li><button class="librow" data-routine="${r.id}">${thumb(setPic(r))}<span class="ltext"><b data-raw>${esc(r.name)}</b><span class="chain" data-raw>${minutesOf(p, r)} minutes · ${LEVELS[r.level]}</span></span></button></li>`;
const first = (p, r) => steadyOn(p) && STEADY_SETS.includes(r.id) ? -1 : r.level;
export const routineRows = (p, kind) => ROUTINES.filter(r => r.kind === kind).sort((a, b) => first(p, a) - first(p, b)).map(r => routineRow(p, r));

// ---------- Their own sets: stretches, yoga and Pilates together ----------
// A Stretch Set made before named sets becomes the first one.
export function ownSets(p) {
  const list = p.settings.mySets || (p.settings.stretchSet?.length ? [{ id: 'first', name: 'Stretch set', secs: p.settings.stretchSecs || 30, moves: p.settings.stretchSet }] : []);
  return list.map(s => ({ ...s, moves: s.moves.filter(id => moveById(id)) })).filter(s => s.moves.length);
}
async function keepSets(p, list) { delete p.settings.stretchSet; delete p.settings.stretchSecs; if (list.length) p.settings.mySets = list; else delete p.settings.mySets; await saveProfile(p); }
const playable = s => s.moves.map(id => { const m = moveById(id), sides = sidedOf(m) ? 2 : 1; return m.mode === 'hold' ? { id, secs: s.secs, sides } : { id, reps: 8, sides }; });
const kindOfSet = s => { const k = new Set(s.moves.map(id => kindOf(moveById(id)))); return k.size === 1 ? GROUP[[...k][0]] || 'mobility' : 'mobility'; };
export const playOwn = s => playSet({ name: s.name, kind: kindOfSet(s), items: playable(s) });
const minutes = n => `${n} minute${n === 1 ? '' : 's'}`;
export function setsCard(p) {
  const list = ownSets(p);
  return `<section class="card setcard"><p class="lbl">My Sets</p>${list.length
    ? `<ul class="list ownsets">${list.map(s => `<li><button class="ownname" data-setedit="${esc(s.id)}" aria-label="Change ${esc(s.name)}"><b data-raw>${esc(s.name)}</b><span class="sub" data-raw>${s.moves.length} move${s.moves.length === 1 ? '' : 's'} · ${minutes(setMinutes(playable(s)))} · Change</span></button><button class="cta" data-setgo="${esc(s.id)}" aria-label="Start ${esc(s.name)}">Start</button></li>`).join('')}</ul>${list.length < MAX_SETS ? '<button class="cta2" data-setnew style="width:100%;margin-top:8px">New Set</button>' : ''}`
    : `<p class="sub">Pick a few stretches, yoga poses or Pilates moves. Goku plays them one after another and times each side.</p><button class="cta" data-setnew style="width:100%;margin-top:10px">Make My First Set</button>`}</section>`;
}
// Handles a tap on the card. True when the tap was for it.
export function setClick(p, b) {
  const find = id => ownSets(p).find(s => s.id === id), d = b.dataset;
  if (d.setgo) { const s = find(d.setgo); if (s) playOwn(s); return true; }
  if (d.setedit) { editSet(p, find(d.setedit)); return true; }
  if (d.setnew !== undefined) { editSet(p); return true; }
  return false;
}

export async function editSet(p, old = null) {
  await musclesReady().catch(() => {});
  let chosen = old ? [...old.moves] : [], hold = HOLDS.includes(old?.secs) ? old.secs : 30, q = '', kind = old ? kindOf(moveById(old.moves[0])) : 'stretches'; if (!GROUP[kind]) kind = 'stretches';
  const pool = k => MOVES.filter(m => kindOf(m) === k).sort((a, b) => (a.equip === 'kb') - (b.equip === 'kb') || a.level - b.level);
  const title = old ? 'Change my set' : 'New set';
  const { el, close } = overlay(`<div class="row mhead"><h1 style="text-align:left">${title}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="scroll"><label class="f"><span>Name</span><input id="nm" maxlength="30" value="${esc(old?.name || '')}" placeholder="e.g. Morning yoga" autocomplete="off"></label>
    <p class="msay">Hold each one for ${dropWord('id="hold"', `${hold} seconds`, `Hold each one for ${hold} seconds. Change it`)}</p>
    <p class="sub" id="count" role="status" style="text-align:center;margin:8px 0"></p>
    <div class="seg" role="group" aria-label="Show" id="kinds">${[['stretches', 'Stretches'], ['yoga', 'Yoga'], ['pilates', 'Pilates']].map(([k, n]) => `<button data-k="${k}">${n}</button>`).join('')}</div>
    <label class="f"><span>Search</span><input id="q" type="search" placeholder="e.g. hips, neck, calves" autocomplete="off" enterkeyhint="search"></label>
    <div id="res"></div>${old ? '<button class="cta2 danger" id="gone" style="width:100%;margin-top:12px">Delete This Set</button>' : ''}</div><button class="cta" id="keep" style="width:100%">Save My Set</button>`, { label: title });
  el.tabIndex = -1; el.focus({ preventScroll: true }); // the keyboard stays down until a box is tapped
  const row = m => { const n = chosen.indexOf(m.id) + 1; return `<li><button class="librow pickrow" data-pick="${m.id}" aria-pressed="${n > 0}">${thumb(m.id)}<span class="ltext"><b data-raw>${esc(m.name)}</b><span class="chain" data-raw>${mark(p, m.id)}${esc(LEVELS[m.level])}${sidedOf(m) ? ' · each side' : ''}</span></span><span class="pickn num" aria-hidden="true">${n || ''}</span></button></li>`; };
  const open = new Set(); let dirty = false;
  const draw = () => {
    { const h = el.querySelector('#hold'); h.querySelector('[data-raw]').textContent = `${hold} seconds`; h.setAttribute('aria-label', `Hold each one for ${hold} seconds. Change it`); }
    const n = chosen.length; el.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind));
    el.querySelector('#count').textContent = n ? `${n} picked. About ${minutes(setMinutes(playable({ moves: chosen, secs: hold })))}. They play in the order you picked them.` : 'Tap the moves you want, in the order you want them.';
    const list = pool(kind), hits = q.trim() ? searchMoves({ q }).filter(m => GROUP[kindOf(m)]) : null;
    el.querySelector('#kinds').hidden = !!hits;
    el.querySelector('#res').innerHTML = hits ? hits.length ? `<ul class="list librows">${hits.map(row).join('')}</ul>` : '<div class="empty"><p>Nothing matches. Try another word.</p></div>'
      : AREAS[GROUP[kind]].map(a => { const g = list.filter(m => areaOf(m) === a), k = g.filter(m => chosen.includes(m.id)).length; return g.length ? `<details class="card fold grp" data-area="${esc(a)}"${open.has(a) ? ' open' : ''}><summary class="lbl">${esc(a)} · ${g.length}${k ? ` · ${k} picked` : ''}</summary><ul class="list librows">${g.map(row).join('')}</ul></details>` : ''; }).join('');
    el.querySelector('#keep').disabled = !n;
  };
  el.addEventListener('toggle', e => { const a = e.target.dataset?.area; if (a) e.target.open ? open.add(a) : open.delete(a); }, true);
  el.addEventListener('input', e => { if (e.target.id === 'q') { q = e.target.value; draw(); } else dirty = true; });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') { if (dirty && !await ask('Leave without saving?', '', [{ label: 'Leave', value: true, danger: true }])) return; return close(); }
    if (b.dataset.k) { kind = b.dataset.k; return draw(); }
    if (b.id === 'hold') return popout(b, HOLDS.map(s => [s, `${s} seconds`]), hold, v => { hold = +v; dirty = true; draw(); }, { label: 'Hold each one for', width: 170, right: true });
    if (b.dataset.pick) { const id = b.dataset.pick, box = el.querySelector('.scroll'), y = box.scrollTop;
      if (chosen.includes(id)) chosen = chosen.filter(x => x !== id); else if (chosen.length >= MAX_SET) return toast(`A set holds up to ${MAX_SET} moves.`); else chosen.push(id);
      dirty = true; draw(); box.scrollTop = y; return el.querySelector(`[data-pick="${id}"]`)?.focus({ preventScroll: true }); }
    if (b.id === 'gone') { if (!await ask(`Delete ${old.name}?`, 'The moves stay in Goku. Only this list goes away.', [{ label: 'Delete', value: true, danger: true }])) return;
      await keepSets(p, ownSets(p).filter(s => s.id !== old.id)); close(); window.goku.render(); return toast('Your set is gone.'); }
    if (b.id === 'keep' && chosen.length) {
      const list = ownSets(p), name = el.querySelector('#nm').value.trim().slice(0, 30) || old?.name || `My set ${list.length + 1}`, s = { id: old?.id || Date.now().toString(36), name, secs: hold, moves: chosen };
      await keepSets(p, old ? list.map(x => x.id === old.id ? s : x) : [...list, s]); close(); window.goku.render(); toast('Saved. Tap Start to play it.'); }
  }));
  draw();
}
