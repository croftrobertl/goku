// Ready-made sets, swapping a move, and the person's own named sets (2.45, reviews 77 to 79).
import { profile, saveProfile } from './state.js';
import { esc, overlay, ask, toast, guard, sources } from './ui.js';
import { dropWord, popout, slider } from './compact.js';
import { MOVES, LEVELS, moveById, nameIn, sidedOf, kindOf, areaOf, searchMoves } from './moves.js';
import { AREAS, ROUTINES } from './library.js';
import { artOf, miniMap, musclesOf, musclesReady } from './muscles.js';
import { playSet, setMinutes, setSecs, amount, srcLinks, hurtList } from './setrun.js';
import { breathing } from './breath.js';
import { setVideo, openVideo } from './videos.js';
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
// ---------- What a set needs, the set that follows it, and a set fitted to a length (2.46) ----------
export const GEAR_NEEDS = {
  chair: ['chair-cat-cow', 'chair-figure-four', 'chair-forward-rest', 'chair-hamstring', 'chair-side-bend', 'chair-tree', 'chair-twist', 'chair-warrior-2', 'chair-down-dog', 'foot-ball-roll', 'legs-on-chair', 'neck-side-stretch', 'seated-shin'],
  wall: ['bent-knee-calf', 'calf-stretch', 'leg-swings', 'legs-up-wall', 'one-arm-wall-chest', 'outer-hip-lean', 'pil-footwork', 'pil-standing-leg-circle', 'pil-wall-roll-down', 'side-leg-swings', 'wall-pushup', 'wall-straddle', 'chair-down-dog', 'single-leg-balance'],
  pillows: ['chair-forward-rest', 'shoulder-turn', 'side-lying-rest', 'splits-over-pillows'], pillow: ['half-kneel-ankle-rock', 'half-split', 'legs-on-chair', 'lunge-heel-pull', 'reclined-twist'],
  blocks: ['splits-over-pillows'], blanket: ['camel-pose', 'gate-pose'], towel: ['pil-dart', 'towel-hamstring'], ball: ['foot-ball-roll'], counter: ['counter-lean-back'] };
const GEAR_SAY = [['mat', 'a mat'], ['chair', 'a sturdy chair'], ['wall', 'a wall'], ['counter', 'a counter or table'], ['pillows', 'two or three pillows'], ['pillow', 'a pillow'], ['blocks', 'two blocks or thick books'], ['blanket', 'a folded blanket'], ['towel', 'a towel'], ['ball', 'a small ball']];
const FLOOR = /\b(lie|lying|kneel|hands and knees|on the floor|on your (back|side|belly|forearms|mat)|face down|low lunge|plank)\b/i;
// A move starts on the floor when its first step says so, or says "Sit" with no chair anywhere in the move. "Sit or stand" needs no floor.
const onFloor = m => { const s = m.steps?.[0] || ''; return FLOOR.test(s) || (/^Sit(?! or stand)/.test(s) && !/chair/i.test(m.steps.join(' '))); };
// r: a ready-made set, or one of their own, whose moves are plain ids. The phrases come in the order they are said.
// Chair yoga is all done on the chair, so it always needs one and never a mat.
export function gearFor(r) {
  const ids = r.moves.map(x => x.id || x).filter(id => moveById(id)), has = k => ids.some(id => GEAR_NEEDS[k].includes(id));
  const need = k => k === 'mat' ? r.id !== 'yoga-chair' && ids.some(id => onFloor(moveById(id))) : k === 'chair' ? r.id === 'yoga-chair' || has(k) : k === 'pillow' ? has(k) && !has('pillows') : has(k);
  return GEAR_SAY.filter(([k]) => need(k)).map(([, t]) => t);
}
export const gearLine = r => { const g = gearFor(r); return g.length ? `You will need ${g.length > 1 ? `${g.slice(0, -1).join(', ')} and ${g.at(-1)}` : g[0]}.` : ''; };

export const NEXT_SET = { 'rt-steady': 'rt-easy-evening', 'rt-easy-evening': 'yoga-bedtime', 'rt-morning': 'yoga-gentle-morning', 'rt-desk-break': 'yoga-chair', 'rt-before-run': 'rt-after-run', 'rt-after-run': 'rt-hips', 'rt-after-lifting': 'rt-whole-body',
  'rt-before-bed': 'yoga-bedtime', 'rt-hips': 'yoga-hips', 'rt-back': 'pil-r-back-friendly', 'rt-splits-practice': 'rt-hips', 'rt-whole-body': 'rt-before-bed', 'sun-salutation-a': 'sun-salutation-b', 'sun-salutation-b': 'yoga-strength',
  'yoga-first-class': 'sun-salutation-a', 'yoga-gentle-morning': 'yoga-first-class', 'yoga-bedtime': 'rt-before-bed', 'yoga-chair': 'pil-r-standing-wall', 'yoga-balance': 'yoga-strength', 'yoga-hips': 'yoga-backbends', 'yoga-backbends': 'yoga-bedtime',
  'yoga-strength': 'yoga-balance', 'pil-r-first-class': 'pil-r-classical-beginner', 'pil-r-classical-beginner': 'pil-r-classical-intermediate', 'pil-r-ten-minute-core': 'pil-r-legs-hips', 'pil-r-back-friendly': 'rt-back', 'pil-r-legs-hips': 'rt-hips',
  'pil-r-classical-intermediate': 'pil-r-ten-minute-core', 'pil-r-head-down': 'pil-r-back-friendly', 'pil-r-standing-wall': 'yoga-balance' };
// The set to name when this one ends. None when one of its moves hurt last time. Its start card opens first, and shows any "Ask first" marks.
export function nextSet(p, id) {
  const r = ROUTINES.find(x => x.id === NEXT_SET[id]); if (!r) return null;
  return itemsOf(p, r).some(x => hurtList(p).includes(x.id)) ? null : r;
}

export const LENGTHS = [5, 10, 15, 20, 30];
const FIT_PAIRS = [['calf-stretch', 'bent-knee-calf'], ['palm-up-wrist', 'palm-down-wrist'], ['leg-swings', 'side-leg-swings'], ['walking-knee-hugs', 'walking-quad-pulls'], ['pil-single-leg-stretch', 'pil-double-leg-stretch']];
const paired = (a, b) => !!a && !!b && (a.id === b.id || FIT_PAIRS.some(q => q.includes(a.id) && q.includes(b.id))); // neighbours that belong together
const restful = id => breathing(id) || areaOf(moveById(id)) === AREAS.yoga.at(-1) || id === 'legs-up-wall';
const up5 = n => Math.ceil(n / 5) * 5;
// One move at a scale: down to 60 percent but never under 15 seconds or 4 times, or up to 150 percent.
// The hundred is 10 rounds by definition, so it keeps its length and the other moves change (2.49, review 83).
const scaled = (x, f) => { if (x.id === 'pil-hundred') return x; const k = x.secs ? 'secs' : 'reps', v = x[k], step = x.secs ? 5 : 1, to = Math.round(v * f / step) * step;
  return f === 1 ? x : { ...x, [k]: f < 1 ? Math.min(v, Math.max(to, x.secs ? up5(Math.max(15, v * 6 / 10)) : Math.max(4, Math.ceil(v * 6 / 10)))) : Math.max(v, Math.min(to, Math.floor(v * 15 / 10 / step) * step)) }; };
const again = x => /^Second time/.test(x.note || '') ? x : { ...x, note: x.note ? `Second time. ${x.note}` : 'Second time' };
// A ready-made set fitted to a number of minutes. Nothing is written back: it returns the moves to play, how long they
// take, the rounds of a sun salutation, and why when it could not come within a minute. Their own swaps are kept.
export function fitRoutine(r, minutes, p = { settings: {} }) {
  const base = itemsOf(p, r), own = minutesOf(p, r), flow = !!r.flow, T = minutes * 60, rounds = r.rounds ? { rounds: r.rounds } : {};
  if (!(minutes > 0) || minutes === own) return { items: base, secs: setSecs(base, flow), minutes: own, ...rounds };
  const out = (items, more, why) => { const secs = setSecs(items, flow); return { items, secs, minutes: Math.max(1, Math.round(secs / 60)), ...more, ...(Math.abs(secs - T) > 60 ? { why } : {}) }; };
  if (flow) { // only the number of rounds changes
    if (!r.rounds) return { items: base, secs: setSecs(base, flow), minutes: own, why: 'This set has one length.' };
    const per = (base.length - 1) / r.rounds, at = n => [base[0], ...Array.from({ length: n - 1 }, () => base.slice(1, 1 + per)).flat(), ...base.slice(-per)];
    const n = [1, 2, 3, 4, 5, 6].map(n => [Math.abs(setSecs(at(n), true) - T), n]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][1];
    return out(at(n), { rounds: n }, 'A sun salutation runs for 1 to 6 rounds.');
  }
  const total = (items, f) => setSecs(items.map(x => scaled(x, f)));
  // The scale that lands nearest. The second list is only tried when the first cannot come within half a minute.
  const best = (lists, end) => { const d = Math.sign(end - 100); let b = [lists[0], 100], gap = Infinity;
    for (const items of lists) for (let k = 100; k !== end + d && (gap > 30 || items === b[0]); k += d) { const g = Math.abs(total(items, k / 100) - T); if (g < gap) { gap = g; b = [items, k]; } }
    return b[0].map(x => scaled(x, b[1] / 100)); };
  if (T < setSecs(base)) { // shorter: scale down first, then leave out middle moves, later ones first
    const keep = base.map((x, i) => i === 0 || i === base.length - 1 || paired(x, base[i - 1]) || paired(x, base[i + 1]));
    const lists = [base]; // each one leaves out one more move; the first that can be short enough, or the one after it, is used
    for (let i = base.length - 2; i > 0 && lists.length < 2 + lists.findIndex(l => total(l, .6) <= T + 20) + (total(lists.at(-1), .6) > T + 20 ? Infinity : 0); i--) if (!keep[i]) lists.push(lists.at(-1).filter(x => x !== base[i]));
    const from = lists.findIndex(l => total(l, .6) <= T + 20);
    return out(best(from < 0 ? [lists.at(-1)] : lists.slice(from, from + 2), 60), {}, 'This set cannot be made that short.');
  }
  // longer: scale up first, then go through the middle a second time, without the warm-up or the closing rest
  const a = base.length > 1 && (restful(base[0].id) || areaOf(moveById(base[0].id)) === WARM) ? 1 : 0, z = base.length - (base.length > 1 && restful(base.at(-1).id) ? 1 : 0), mid = base.slice(a, z);
  const lists = Array.from({ length: mid.length + 1 }, (_, j) => [...base.slice(0, z), ...mid.slice(0, j).map(again), ...base.slice(z)]), from = lists.findIndex(l => total(l, 1.5) >= T - 20);
  return out(best(from < 0 ? [lists.at(-1)] : lists.slice(from, from + 2), 150), {}, 'This set cannot be made that long.');
}
// The stops on the length slider: the set's own length, and each usual length that is near enough and can be reached.
// A usual length that fits to the same thing as the set's own length is left out.
export const lengthsFor = (p, r) => { const own = minutesOf(p, r), s = setSecs(itemsOf(p, r), !!r.flow), ok = m => { const f = fitRoutine(r, m, p); return !f.why && Math.abs(f.secs - s) >= 30; };
  return [...new Set([...LENGTHS.filter(m => m <= own * 2.5 && m >= own / 2.5 && ok(m)), own])].sort((a, b) => a - b); };
export const lengthOf = (p, r) => { const v = p.settings.setLen?.[r.id]; return v && lengthsFor(p, r).includes(v) ? v : minutesOf(p, r); };
async function setLength(p, r, len) {
  const all = { ...(p.settings.setLen || {}) };
  if (len === minutesOf(p, r)) delete all[r.id]; else all[r.id] = len;
  if (Object.keys(all).length) p.settings.setLen = all; else delete p.settings.setLen;
  await saveProfile(p);
}
// "Sun salutation A, 3 rounds" says its rounds, so the name follows the length.
const fitName = (r, fit) => fit.rounds && fit.rounds !== r.rounds ? r.name.replace(/\d+ rounds?$/, `${fit.rounds} round${fit.rounds === 1 ? '' : 's'}`) : r.name;
// ---------- Pick a Set for Me (2.49, review 83) ----------
export const WANTS = [['mobility', 'Stretch'], ['yoga', 'Do Yoga'], ['pilates', 'Do Pilates']];
const TIED = ['rt-before-run', 'rt-after-run', 'rt-after-lifting', 'rt-splits-practice']; // sets that belong to something else that day
const NIGHT = ['rt-easy-evening', 'rt-before-bed', 'yoga-bedtime'], MORNING = ['rt-morning', 'yoga-gentle-morning'];
// Every ready-made set that can take this long, with gear that is here and no move marked as hurting. The easiest come first.
export function setsThatFit(p, kind, minutes, hour = 12) {
  const have = new Set(['bw', 'wall', ...(p.about?.equipment || ['bench'])]), hurt = hurtList(p);
  const list = ROUTINES.filter(r => r.kind === kind && r.level < 3 && !TIED.includes(r.id) && (minutesOf(p, r) === minutes || lengthsFor(p, r).includes(minutes))
    && itemsOf(p, r).every(x => !hurt.includes(x.id) && have.has(moveById(x.id).equip)));
  const now = list.filter(r => (hour >= 17 || !NIGHT.includes(r.id)) && (hour < 12 || !MORNING.includes(r.id)));
  return (now.length ? now : list).sort((a, b) => first(p, a) - first(p, b));
}
export async function openRoutine(id, want = 0) {
  const r = ROUTINES.find(x => x.id === id), p = profile(); if (!r) return; await musclesReady().catch(() => {});
  const { el, close } = overlay('', { label: r.name }), inner = el.querySelector('.inner');
  const row = x => { const m = moveById(x.id); if (!m) return '';
    const name = nameIn(m, r.kind), sub = [amount(x), name !== m.name ? `Also called ${m.name}` : ''].filter(Boolean).join(' · '), from = x.was || x.id;
    return `<li class="srow"><button class="librow" data-mv="${m.id}">${thumb(m.id, x.pic)}<span class="ltext"><b data-raw>${esc(name)}</b><span class="chain" data-raw>${mark(p, m.id)}${esc(sub)}${x.note ? `<br>${esc(x.note)}` : ''}${x.was ? `<br>In place of ${esc(nameIn(moveById(x.was), r.kind))}` : ''}</span></span></button>${r.flow ? '' : `<button class="cta2 swapb" data-swap="${from}" aria-label="Swap ${esc(name)}">Swap</button>`}</li>`; };
  // 2.46: one slider picks the length. Its stops are minutes, and the list below is the fitted set that Start plays.
  let len = want && lengthsFor(p, r).includes(want) ? want : lengthOf(p, r), stops = [], fit;
  const vid = setVideo(r.id); // it has one fixed length, whatever the slider says
  const say = () => `${len} minutes`;
  const fill = () => { fit = fitRoutine(r, len, p); const need = gearLine({ id: r.id, moves: fit.items }), n = inner.querySelector('#rneed');
    inner.querySelector('h1').textContent = fitName(r, fit); inner.querySelector('#rsub').textContent = `About ${fit.minutes} minutes · ${LEVELS[r.level]} · ${fit.items.length} ${r.flow ? 'steps' : 'moves'}`;
    n.textContent = need; n.hidden = !need; inner.querySelector('.rlist').innerHTML = fit.items.map(row).join(''); inner.querySelector('[data-sl="rlen"]')?.setAttribute('aria-valuetext', say()); };
  const draw = () => { const top = inner.querySelector('.scroll')?.scrollTop || 0; stops = lengthsFor(p, r); if (!stops.includes(len)) len = minutesOf(p, r);
    inner.innerHTML = `<div class="row mhead"><h1 style="text-align:left" data-raw></h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="mactions"><button class="cta" id="rgo">Start</button>${vid ? '<button class="cta2" id="rwatch">Watch the video</button>' : ''}</div>
    <div class="scroll"><p class="sub" id="rsub" role="status" style="text-align:center" data-raw></p>
      ${stops.length > 1 ? `<div class="rlen" id="rlen">${slider('rlen', stops.indexOf(len), { min: 0, max: stops.length - 1, label: 'How long this set takes', lo: `${stops[0]} minutes`, hi: `${stops.at(-1)} minutes` })}</div>` : ''}
      <p>${esc(r.when)} ${esc(r.why)}</p><p id="rneed" data-raw></p>
      ${vid ? `<p>The video takes ${vid[1]} minutes${p.settings.setSwaps?.[r.id] ? ' and does not show your swaps' : ''}.</p>` : ''}
      <ol class="list librows rlist"></ol>
      <p class="note">Move slowly, and stop if anything hurts. Each move's page says who should skip it.</p>${sources(srcLinks(r.src))}</div>`; fill(); inner.querySelector('.scroll').scrollTop = top; };
  el.addEventListener('input', e => { if (e.target.dataset?.sl !== 'rlen') return; len = stops[+e.target.value] ?? len; fill(); });
  el.addEventListener('change', e => { if (e.target.dataset?.sl === 'rlen') setLength(p, r, len); });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') close();
    if (b.id === 'rwatch') return openVideo(vid[0]);
    if (b.id === 'rgo') { const next = nextSet(p, r.id); close(); playSet({ name: fitName(r, fit), kind: r.kind, items: fit.items, flow: !!r.flow, rounds: fit.rounds, after: next && { name: next.name, open: () => openRoutine(next.id) } }); }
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
