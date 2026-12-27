// "Density Engine" profile: gravity-chamber circuits, rep counter, exercise library.
import { dropLine, popout, listSheet } from './compact.js';
import { w, W, skinOf, art, hasArt } from './skins.js';
import { profile, saveProfile, entries, saveEntry, deleteEntry, today, on } from './state.js';
import * as db from './db.js';
import { discardGuard, titleCase, esc, toast, ask, overlay, stepper, unlockAudio, beep, soundReady, awake, keepAwake, round, guard, announce, dayPicker } from './ui.js';
import { clock, prettyDay, weekStart, addDays, dayKey, activeSecs } from './time.js';
import { metric, weight, weightUnit, toLb, length, lengthUnit, lengthStep, volume, volumeUnit, volumeSteps } from './units.js';
import { coachCard, bindCoach, isMinor } from './coach.js';
import { fuelCard, fuelRanges, timingCard, fuelNowCard, hardMinutes } from './fuel.js';
import { logActivity, minutesOf, activityRows, editActivityById } from './activity.js';
import { trainedOn, loggedEntries, records, recordFor, progression, GROUPS, liftHistory, scoreOf, scoreKey } from './insights.js';
import { openNutritionDay, nutritionDays, dayTotals, foodWeekCard } from './nutrition.js';
import { streakCard, recapCard, recapData, bindShared, riskCard, restCard, kiGauge, quickFeelCard } from './homecards.js';
import { trendCard } from './trend.js';
import { weightCard, bindWeight, syncWeigh, weightOn } from './weight.js';
import { scouterCard } from './scouter.js';
import { sagaCard, bindSaga, arcsOf } from './saga.js';
import { homeLayout, bindRows, workSwitch } from './homelayout.js';
import { pickMove, showMove, howBtn, moveFor, equipName, addMove, moveData, inCircuit, isSaved, ownFor } from './movepicker.js';
import { moveRows, deleteMove, goalFor, secs } from './moverun.js';
import { GROUPS as MOVE_GROUPS, MOVES, EQUIP, CARE, LEVELS, moveById, kindOf, sidedOf } from './moves.js';
import { FAMILY_DB, nextDb } from './gear.js';
import { figureSVG } from './figure.js';
import { routineOn, routineSets, routineShown, showRoutine, routineCircuit, routineCard, routineStep, amountText, BEND, fillStep } from './routine.js';
import { movesOn, homeWord, planId, onHold, trainOff, starterOn, starterSets, moveGoal, holdCard, moveCard, starterCard, starterReady, comebackNote, MOVE_TARGET, MOVE_STEP } from './plan.js';
import { artOf, miniMap, musclesReady, bodyWork, bodyMapCard, bindBodyMap, musclesOf, workedCard, stretches, REGIONS } from './muscles.js';
import { calendarCard, bindCalendar, shownMonth, monthWord } from './calendar.js';
import { duelCard } from './duel.js';
import { milestones, ballsCard, wishCard, bindWish } from './milestones.js';
import { whyBtn } from './why.js';
import { compareCard, feelGrid } from './compare.js';
import { choices } from './coach.js';
import { stretchHome, jointsCard, stretchClick, coolAfter, playCool } from './stretch.js';
import { setsToday } from './steady.js';
import { hurtList } from './setrun.js';
import { thumb } from './sets.js';

// 2.44 (review 72): Moves first, then Workouts, which holds Today, Stats and History. Lennon's grown-up side, and a profile whose
// training is off, keep the tabs they had.
export const tabs = p => movesOn(p) ? [['moves', 'Moves'], ['home', 'Workouts'], ...(on(p, 'nutrition') ? [['nutrition', 'Nutrition']] : []), ['history', 'History', 'hidden'], ['settings', 'Settings'], ['saga', W('saga'), 'hidden']]
  : [['home', 'Home'], ...(trainOff(p) ? [] : [['library', 'Library']]), // no Library on Food Only, or while workouts wait for a doctor's OK (2.18)
  ...(on(p, 'nutrition') ? [['nutrition', 'Nutrition']] : []), ['history', 'History'], ['settings', 'Settings'], ['saga', W('saga'), 'hidden']];

// gravity: [rounds, rest seconds, time cap minutes, drop stages used]
export const GRAVITY = { 10: [3, 90, 24, 1], 20: [4, 75, 26, 2], 50: [4, 45, 20, 99], 100: [5, 30, 24, 99] };
const SLOTS = ['push', 'pull', 'legs', 'core'];
const STALE_MS = 3 * 3600000; // an untouched workout older than this asks before resuming

// [name, group, drop chain, module, equipment]. bw = bodyweight only. A new profile's library
// keeps only what its equipment answer allows, so every group still has an option.
const SEED = [
  ['Push-up', 'push', ['deficit', 'flat', 'knees'], null, 'bw'],
  ['TRX row', 'pull', ['steep', 'mid', 'shallow'], null, 'trx'],
  ['DB goblet squat', 'legs', ['heavy', 'medium', 'bodyweight'], null, 'db'],
  ['Hanging leg raise', 'core', ['straight legs', 'bent knees'], null, 'bar'],
  ['DB push press', 'push', ['heavy', 'medium', 'light'], null, 'db'],
  ['Playset pull-up', 'pull', ['strict', 'slow negatives', 'jumping'], null, 'bar'],
  ['TRX pistol', 'legs', ['low assist', 'high assist'], null, 'trx'],
  ['TRX knee tuck', 'core', ['pike', 'knee tuck'], null, 'trx'],
  ['TRX chest press', 'push', ['steep', 'mid', 'shallow'], null, 'trx'],
  ['DB row', 'pull', ['heavy', 'medium', 'light'], null, 'db'],
  ['DB reverse lunge', 'legs', ['heavy', 'light', 'bodyweight'], null, 'db'],
  ['Pike push-up', 'push', ['feet raised', 'floor', 'kneeling'], null, 'bw'],
  ['Prone Y-T-W raise', 'pull', ['slow 3-second hold', 'standard'], null, 'bw'],
  ['Bodyweight squat', 'legs', ['tempo squat', 'squat', 'chair squat'], null, 'bw'],
  ['Split squat', 'legs', ['rear foot raised', 'split squat', 'hand-assisted'], null, 'bw'],
  ['Dead bug', 'core', ['straight legs', 'bent knees'], null, 'bw'],
  ['Broad jump', 'power', ['quality reps only'], 'soccer', 'bw'],
  ['Copenhagen plank', 'joints', ['long lever', 'short lever'], 'soccer', 'bench'],
  // 2.8: gym starters, kept only for people who have the machines
  ['Machine chest press', 'push', ['heavy', 'medium', 'light'], null, 'machine'],
  ['Lat pulldown', 'pull', ['heavy', 'medium', 'light'], null, 'cable'],
  ['Seated cable row', 'pull', ['heavy', 'medium', 'light'], null, 'cable'],
  ['Leg press', 'legs', ['heavy', 'medium', 'light'], null, 'machine'],
  ['Cable crunch', 'core', ['heavy', 'medium', 'light'], null, 'cable'],
];

const byOrder = (a, b) => (a.data.order ?? 999) - (b.data.order ?? 999) || a.data.name.localeCompare(b.data.name);

export async function library(p = profile()) { // p is fixed at the start, so a switch of person in the middle can't mix two libraries (2.44)
  let lib = await entries('exercise', p);
  if (p.kind === 'engine' && !lib.length && !(await db.getMeta('seeded:' + p.id))) {
    const eq = p.about?.equipment; // unanswered: everything
    const keep = SEED.filter(x => eq ? x[4] === 'bw' || eq.includes(x[4]) : !['machine', 'cable'].includes(x[4])); // unanswered: everything a home might have
    for (const [i, [name, slot, stages, mod]] of keep.entries())
      await saveEntry('exercise', { name, slot, module: mod || null, order: i, stages: stages.map(label => ({ label, load: null })) }, { day: '1970-01-01', p });
    await db.setMeta('seeded:' + p.id, true);
    lib = await entries('exercise', p);
  }
  return (await addBarMoves(p, lib)).sort(byOrder);
}
// 2.50: the push-up bars join Rob's circuits, once: one push move and one core move. A copy he already had is switched on and keeps
// its weights; what he takes out later stays out. Fixed ids, so two phones add the same ones.
export const BAR_MOVES = ['bar-pushup', 'bar-climber'];
async function addBarMoves(p, lib) {
  if (p.who !== 'rob' || p.kind !== 'engine' || p.settings.barMoves) return lib;
  const out = [...lib];
  for (const id of BAR_MOVES) {
    const have = ownFor(lib, id), old = have || { id: `bars-${p.id}-${id}`, day: '1970-01-01', data: { ...moveData(moveById(id)), saved: false } };
    if (have && inCircuit(have)) continue;
    const e = await saveEntry('exercise', { ...old.data, circuit: true }, { id: old.id, day: old.day, ts: old.ts, p });
    if (have) out[out.indexOf(have)] = e; else if (!out.some(x => x.id === e.id)) out.push(e);
  }
  p.settings.barMoves = true;
  await saveProfile(p);
  return out;
}

// 2.49 (review 83): the gear list is checked every time, so taking the dumbbells off the list takes their moves out of the
// circuits, and putting them back brings the moves back. Someone's own move that Goku doesn't know always stays.
const gearHere = p => p.about?.equipment ? new Set(['bw', 'wall', ...p.about.equipment]) : null; // unanswered: everything
const gearOfEx = d => moveFor(d)?.equip || SEED.find(x => x[0] === d.name)?.[4] || null;
export const isHold = d => moveFor(d)?.mode === 'hold';
// A move from the built-in list as a circuit entry: their own copy when they have one, else a new one that is saved when the workout starts.
const asEntry = (p, lib, m) => ownFor(lib, m.id) || { id: `standin-${p.id}-${m.id}`, day: '1970-01-01', standin: true, data: { ...moveData(m), saved: false, circuit: false } };
// What a circuit can use for a group: no stretch, yoga pose, Pilates move or cardio, and nothing with a safety note.
const forCircuit = (m, slot) => moveData(m).slot === slot && !CARE[m.id] && !['yoga', 'pilates', 'cardio', 'skills'].includes(kindOf(m)) && !stretches(m.id);
// The easiest moves for a circuit group that the gear here allows, without the ones marked as hurting.
export function standIns(p, lib, slot, not = new Set()) {
  const have = gearHere(p) || new Set(['bw', 'wall']), hurt = new Set(hurtList(p));
  const list = MOVES.filter(m => forCircuit(m, slot) && have.has(m.equip) && !hurt.has(m.id) && !not.has(m.id)).sort((a, b) => a.level - b.level);
  if (!list.length) return [];
  return list.filter(m => m.level === list[0].level).map(m => asEntry(p, lib, m));
}

export async function todaysCircuit(p = profile()) {
  const list = await plannedCircuit(p);
  return starterOn(p) ? withHold(list) : swapIn(p, list, await swapsToday(p), await library(p));
}
const withHold = list => list.map(e => ({ ...e, hold: isHold(e.data) }));
// 2.49 (review 83): one move swapped or left out just for today. It stays on this phone, and the next workout, or the next day, is back to normal.
const swapKey = p => 'swap:' + p.id;
async function swapsToday(p) { const s = await db.getMeta(swapKey(p)); return s?.day === today(p) ? s.swaps : {}; }
const swapIn = (p, list, swaps, lib) => withHold(list.flatMap(e => { const to = swaps[e.id]; if (to === undefined) return [e]; const m = to && moveById(to); return m ? [{ ...asEntry(p, lib, m), was: e }] : to ? [e] : []; }));
// Up to three moves for the same muscles, with gear that is here and nothing marked as hurting, the closest first.
function swapChoices(p, e, base, swaps) {
  const own = moveFor(e.data), main = own ? musclesOf(own.id)?.[0] || [] : [], have = gearHere(p) || new Set(['bw', 'wall']), hurt = new Set(hurtList(p));
  const used = new Set([...base.map(x => moveFor(x.data)?.id), ...Object.values(swaps)]);
  const score = m => (musclesOf(m.id)?.[0] || []).filter(r => main.includes(r)).length * 4 - Math.abs(m.level - (own?.level || 1)) * 2 - (own && m.mode !== own.mode ? 1 : 0);
  return MOVES.filter(m => forCircuit(m, e.data.slot) && have.has(m.equip) && !hurt.has(m.id) && !used.has(m.id) && (!main.length || musclesOf(m.id)?.[0].some(r => main.includes(r))))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name)).slice(0, 3);
}
async function plannedCircuit(p) {
  const lib = await library(p);
  if (routineOn(p)) return routineCircuit(p, lib, routineShown(await sessionsInOrder()));
  const seed = p.settings.shuffleSeed || 0;
  const have = gearHere(p), all = lib.filter(inCircuit), fits = e => { const g = have && gearOfEx(e.data); return !g || have.has(g); }; // 2.44: a move that is only saved stays out
  const picks = [], pool = all.filter(fits);
  SLOTS.forEach(slot => {
    let opts = pool.filter(e => e.data.slot === slot);
    if (!opts.length && all.some(e => e.data.slot === slot)) opts = standIns(p, lib, slot);
    if (opts.length) picks.push(opts[seed % opts.length]);
  });
  if (on(p, 'soccer')) {
    const extra = pool.filter(e => e.data.module === 'soccer');
    if (extra.length) picks.push(extra[seed % extra.length]);
  }
  return picks;
}

// Sessions in training-day order, so moving a session's date in History moves it here too.
const byDay = (a, b) => a.day.localeCompare(b.day) || a.ts - b.ts;
async function sessionsInOrder() { return (await entries('session')).sort(byDay); }
// The ghost is your latest session at the same gravity, so a ×10 day never races a ×100 day.
const ghostFor = (sessions, g) => sessions.filter(s => s.data.gravity === g && !s.data.starter).pop() || null; // a Starter workout has no clock, so it's never a ghost

const sessionTotal = s => s.data.sets.reduce((a, set) => a + set.stages.reduce((b, st) => b + st.reps, 0), 0);
const minutes = s => Math.max(1, activeSecs(s.data) / 60);

// Sleep: the last 7 nights imported from Health if there are any, else the coach answer.
async function recentSleep(p) {
  const nights = (await entries('sleep')).filter(e => e.day >= addDays(today(), -6) && e.data.hours > 0);
  return nights.length ? round(nights.reduce((a, e) => a + e.data.hours, 0) / nights.length, 1) : p.about?.sleepH || null;
}

// ---------- Home ----------
// The tab bar's center button on screens without their own action: start today's circuit.
export async function mainAction() {
  const p = profile();
  if (trainOff(p)) return null;
  const circuit = await todaysCircuit();
  if (starterOn(p)) return circuit.length ? ['Train', () => startRun(circuit, { starter: true })] : null;
  return circuit.length ? ['Train', () => trainByFeel(circuit)] : null;
}

// Today's Workout (2.9, review 5): the level in plain words, then Start Workout. The ki question is gone.
// Levels map one-to-one to the old gravity numbers, so saved sessions, ghosts and records keep working.
export const LEVEL = { 10: 'Easy', 20: 'Medium', 50: 'Hard', 100: 'Max' };
export const lvl = g => LEVEL[g] || LEVEL[50];
const depthText = d => d === 1 ? 'one stage per set' : d === 2 ? 'each set to failure, one drop' : 'each set to failure, then drops';
const capText = (rounds, rest, cap) => `${rounds} rounds · ${rest} s rest · <span class="nw">up to ${cap} min</span>`;
export async function trainByFeel(circuit, again = false) { // again: Same As Last Time, with that workout's own moves
  const p = profile(), levels = [10, 20, 50, 100];
  const sessions = await sessionsInOrder(), last = lastOf(sessions), lib = await library(p);
  const base = again ? circuit : withHold(await plannedCircuit(p)); let swaps = await swapsToday(p);
  circuit = swapIn(p, base, swaps, lib);
  await musclesReady().catch(() => {}); // the muscle maps on rows without a drawing
  let g = p.settings.gravity || 50;
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Today's workout</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="scroll" id="tf"></div>
    <button class="cta" id="go">Start workout</button>`, { label: "Today's workout" });
  let changed = false; // Home behind it shows the same moves
  const draw = () => {
    const [full, rest, cap, depth] = GRAVITY[g], rounds = setsToday(profile(), full), ghost = ghostFor(sessions, g);
    // 2.16 (review 10): the level on top with one line about it, then the moves with last time's reps, so you know what you're about to do and what to beat.
    const moveRow = e => { const st = e.data.stages.slice(0, depth), got = st.map(x => last[e.id + '|' + x.label]).filter(Boolean).map(x => e.hold ? x.secs && secs(x.secs) : x.reps).filter(Boolean);
      const m = moveFor(e.data), key = (e.was || e).id;
      return `<li><button class="itemrow" data-swapmv="${esc(key)}" aria-haspopup="dialog">${thumb(m?.id)}<span class="lst"><b data-raw>${esc(e.data.name)}</b><br><span class="chain" data-raw>${e.was ? `In place of ${esc(e.was.data.name)}` : got.length ? `Last time ${got.join(', ')} · beat ${got[0]}` : esc(st.map(x => x.label).join(' → ')) || 'New for you'}</span></span></button></li>`; };
    const outRow = e => `<li><button class="itemrow leftout" data-swapmv="${esc(e.id)}" aria-haspopup="dialog">${thumb(moveFor(e.data)?.id)}<span class="lst"><b data-raw>${esc(e.data.name)}</b><br><span class="chain" data-raw>Left out today</span></span></button></li>`;
    el.querySelector('#tf').innerHTML = `<div class="seg grav" role="group" aria-label="Level" style="margin-top:8px">${levels.map(x => `<button data-lv="${x}" aria-pressed="${x === g}">${lvl(x)}</button>`).join('')}</div>
      <p class="sub" style="text-align:center;margin-top:8px" data-raw>${lvl(g)}: ${capText(rounds, rest, cap)} · ${depthText(depth)}</p>
      <section class="card" style="margin-top:10px"><p class="lbl">${p.settings.shuffleSeed ? 'Shuffled circuit' : 'Density circuit'} <span class="sub" data-raw>· ${circuit.length} move${circuit.length === 1 ? '' : 's'}</span></p>
        <ul class="list wmoves">${circuit.map(moveRow).join('')}${base.filter(e => swaps[e.id] === '').map(outRow).join('')}</ul>
        <p class="sub" style="text-align:center">Tap a move to swap it for today.</p></section>
      <p class="sub" style="text-align:center;margin-top:10px" data-raw>${ghost ? `Ghost to beat: ${sessionTotal(ghost)} reps in ${Math.round(minutes(ghost))} min on ${prettyDay(ghost.day)}.` : `Your first ${lvl(g)} workout sets the reps to beat.`}</p>`;
  };
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') { close(); return changed && window.goku.render(); }
    if (b.dataset.lv) { g = +b.dataset.lv; return draw(); }
    if (b.dataset.swapmv) {
      const id = b.dataset.swapmv, e = base.find(x => x.id === id); if (!e) return;
      const now = swaps[id], cur = now ? moveById(now)?.name || e.data.name : e.data.name, was = e.data.name, sub = m => [m.equip === 'bw' ? 'No equipment' : equipName(m.equip), LEVELS[m.level]].join(' · ');
      const v = await listSheet({ title: now === '' ? `${titleCase(was)} Is Left Out Today` : `Swap ${titleCase(cur)} for Today`, sub: 'Your next workout goes back to normal.', rows: [
        ...(now !== undefined ? [{ v: 'back', name: `Put ${titleCase(was)} Back`, sub: 'Do it today after all.' }] : []),
        ...swapChoices(p, e, base, swaps).map(m => ({ v: 'to:' + m.id, name: m.name, sub: sub(m), pic: thumb(m.id) })),
        ...(now !== '' && circuit.length > 1 ? [{ v: 'out', name: 'Leave It Out Today', sub: `Do ${circuit.length - 1} move${circuit.length === 2 ? '' : 's'} instead of ${circuit.length}.` }] : [])] });
      if (!v || !el.isConnected) return;
      swaps = { ...swaps }; if (v === 'back') delete swaps[id]; else swaps[id] = v === 'out' ? '' : v.slice(3);
      await db.setMeta(swapKey(p), { day: today(p), swaps });
      circuit = swapIn(p, base, swaps, lib); draw(); changed = true;
      return el.querySelector(`[data-swapmv="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    }
    if (b.id === 'go') { if (g !== p.settings.gravity) { p.settings.gravity = g; await saveProfile(p); } close(); await startRun(circuit); }
  }));
  draw();
}

// Tap a muscle on the body map (2.36, review 55, from the "Bodymap" health dashboard on Dribbble): when it was last
// trained, the Library moves that work it, then a few more the person's equipment allows.
function regionSheet(p, r, body, lib) {
  const d = body.days[r], works = id => !!musclesOf(id)?.[0].includes(r);
  const when = d == null ? 'Not trained in the last 7 days.' : d === 0 ? 'Trained today.' : `Last trained ${d} day${d === 1 ? '' : 's'} ago.`;
  const mine = lib.map(e => [e, moveFor(e.data)]).filter(([, m]) => m && works(m.id));
  const have = new Set(['bw', 'wall', ...(p.about?.equipment || [])]);
  const more = MOVES.filter(m => works(m.id) && have.has(m.equip) && !mine.some(([, x]) => x.id === m.id)).sort((a, b) => a.level - b.level).slice(0, 4);
  const gear = k => k === 'bw' ? 'No equipment' : `Needs ${(EQUIP.find(x => x[0] === k)?.[1] || k).toLowerCase()}`;
  const row = (m, sub) => { const a = artOf(m.id); return `<li><button class="librow" data-move="${esc(m.id)}"><span class="lthumb${a ? ' art' : ''}" aria-hidden="true">${a ? `<img src="${a.end}" alt="">` : miniMap(m.id)}</span>
    <span class="ltext"><b>${esc(m.name)}</b><span class="chain">${esc(sub)}</span></span></button></li>`; };
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">${esc(REGIONS[r])}</h1><button class="cta2" data-close>Close</button></div>
    <p class="sub">${when}${mine.length || more.length ? ' These moves work it.' : ''}</p>
    <div class="scroll">${mine.length ? `<p class="lbl" style="margin-top:10px">${movesOn(p) ? 'Your moves' : 'In your Library'}</p><ul class="list librows">${mine.map(([e, m]) => row(m, e.data.name !== m.name ? e.data.name : inCircuit(e) ? 'In your circuits' : isSaved(e) ? 'Saved' : 'You have done it')).join('')}</ul>` : ''}
    ${more.length ? `<p class="lbl" style="margin-top:14px">More you can do</p><ul class="list librows">${more.map(m => row(m, gear(m.equip))).join('')}</ul>` : ''}
    ${!mine.length && !more.length ? '<p class="sub">No moves for it with your equipment yet.</p>' : ''}</div>`, { label: REGIONS[r] });
  el.addEventListener('click', e => { const b = e.target.closest('[data-move]'); if (b) showMove(b.dataset.move); });
  return close;
}

export async function home() {
  const p = profile();
  const g = p.settings.gravity || 50;
  const [full, rest, cap, depth] = GRAVITY[g], rounds = setsToday(p, full);
  const circuit = await todaysCircuit(p);
  // The circuit cards and body map draw from the muscle drawing. Home no longer waits for it (2.15): if it isn't loaded yet, it loads in the background and Home redraws once.
  if (!document.getElementById('musbody')) musclesReady().then(() => { if (!window.goku.busy && !document.querySelector('.overlay')) window.goku.render(); }).catch(() => {});
  // One read of the log feeds every card below.
  const all = (await loggedEntries(p)).sort((a, b) => a.ts - b.ts);
  await syncWeigh(p, await entries('weigh', p)); // a weight from setup or the coach becomes a weigh-in
  const weighs = weightOn(p) ? await entries('weigh', p) : [];
  const sessions = all.filter(e => e.type === 'session').sort(byDay);
  const last = sessions[sessions.length - 1];
  // Same As Last Time (2.8.2): the last session's moves in their order, those still in the Library.
  const libNow = await library(p), lastIds = last ? [...new Set((last.data.sets || []).map(x => x.exId))] : [];
  const lastCircuit = lastIds.map(id => libNow.find(e => e.id === id)).filter(Boolean);
  const ghost = ghostFor(sessions, g);
  const eaten = on(p, 'nutrition') ? await dayTotals(p, today()) : null;
  // Small trend lines in the Stats tiles (2.10, review 7): the last 8 workouts' pace, and the last 7 days' calories.
  const paces = sessions.slice(-8).map(s => round(sessionTotal(s) / Math.max(minutes(s), 0.1), 1));
  const week = eaten ? await Promise.all([6, 5, 4, 3, 2, 1, 0].map(n => dayTotals(p, addDays(today(), -n)))) : [];
  const done = week.slice(0, 6).filter(d => d.n), kcalAvg = done.length ? Math.round(done.reduce((a, d) => a + d.kcal, 0) / done.length) : null;
  const wk = weekStart(today());
  const sets = {};
  for (const s of sessions.filter(s => s.day >= wk)) for (const set of s.data.sets) sets[set.slot] = (sets[set.slot] || 0) + 1;
  const weekCount = sessions.filter(s => s.day >= wk).length;
  const ctx = { sessionsThisWeek: sessions.filter(s => s.day >= addDays(today(), -6)).length };
  // Coach notes from the person's own answers.
  const feel = p.coach?.feel, levels = [10, 20, 50, 100];
  const fresh = feel && feel.day >= addDays(today(), -7);
  const asked = fresh && (feel.g ?? g) === g; // one answer suggests one step, not a run through every level
  // 2.40 (review 61): Starter has no levels, so "too easy" offers the Circuit instead. Erica's routine steps up on its own.
  const toCircuit = fresh && feel.v === 'easy' && starterOn(p) && !routineOn(p);
  const nudge = starterOn(p) ? null : asked && feel.v === 'easy' && g < 100 ? levels[levels.indexOf(g) + 1] : asked && feel.v === 'hard' && g > 10 ? levels[levels.indexOf(g) - 1] : null;
  const sleepMin = isMinor(p) ? 8 : 7;
  const sleepH = await recentSleep(p);
  const lowSleep = sleepH && sleepH < sleepMin;
  const t = today();
  const allActs = all.filter(e => e.type === 'activity');
  const todayActs = allActs.filter(e => e.day === t);
  // Minutes actually trained today: finished circuits plus other training.
  const duel = await duelCard(p, t);
  const arcs = await arcsOf(p);
  // Today's circuits as actually trained; before the first one, the planned circuit stands in.
  const sessMin = Math.round(sessions.filter(s => s.day === t).reduce((a, s) => a + minutes(s), 0));
  const trainedToday = Math.round(sessions.filter(s => s.day === t).reduce((a, s) => a + minutes(s), 0) + minutesOf(todayActs));
  const libAll = await library(p), exMove = Object.fromEntries(libAll.map(e => [e.id, moveFor(e.data)?.id || null]));
  const singles = all.filter(e => e.type === 'move' && e.day >= addDays(t, -6)).map(e => ({ day: e.day, data: { sets: e.data.sets.map(() => ({ exId: 'move:' + e.data.moveId })) } })); // one move on its own (2.44) works muscles too
  const body = bodyWork([...sessions.filter(s => s.day >= addDays(t, -6)), ...singles], allActs.filter(a => a.day >= addDays(t, -6)), id => id?.startsWith('move:') ? id.slice(5) : exMove[id] || null, t, weekStart(t));
  const prog = progression(sessions, g);
  const showProg = prog && p.coach?.progSeen !== prog.latest.id && !(fresh && feel.v === 'hard');
  const nextG = levels[levels.indexOf(g) + 1];
  const coachHTML = coachCard(p, ctx);
  const weekMin = sessions.filter(s => s.day >= wk).reduce((a, s) => a + minutes(s), 0) + minutesOf(allActs.filter(a => a.day >= wk && a.data.kind !== 'stretch')) + cardioMinutes(all.filter(e => e.type === 'move' && e.day >= wk)); // Move More counts workouts and anything logged
  // This week at a glance (2.16, review 10): Sunday to Saturday. Trained, rest, today, still to come. A tap opens History.
  const trainedDays = trainedOn(all), restDays = new Set(all.filter(e => e.type === 'rest').map(e => e.day));
  const weekRow = `<button class="wkrow" data-go="history" aria-label="This week: ${[0, 1, 2, 3, 4, 5, 6].filter(i => trainedDays.has(addDays(wk, i))).length} training days so far. Open History">${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(wk, i);
    return `<span>${'SMTWTFS'[i]}<i class="${trainedDays.has(d) ? 'done' : restDays.has(d) ? 'rest' : ''}${d === t ? ' now' : ''}"></i></span>`; }).join('')}</button>`;

  // My Goals beside Today's Progress on a desktop-wide screen (2.20); the phone has it on You.
  const goalsSide = matchMedia('(min-width: 900px)').matches ? await (await import('./settings.js')).goalsCard(p) : '';
  return {
    notes: { balls: milestones(p, all, t), recap: recapData(p, all, t) }, // 2.36: for Coach notes
    cta: circuit.length ? [W('enter'), () => trainByFeel(circuit)] : null, ctaShown: true, // Enter the chamber is on the page already
    html: homeLayout(p, [
      ['balls', ''], // 2.36 (review 55): new Dragon Balls are a Coach note now (notes.js)
      ['wish', wishCard(p, milestones(p, all, t))],
      ['recap', `${recapCard(p, all, t)}`],
      ['coach', coachHTML],
      ['levelup', `${showProg ? `<section class="card coachnote"><div class="row"><p class="lbl" style="margin:0">Level up</p>${whyBtn('progress', JSON.stringify(prog.reps))}</div>
      <p>You beat your ghost twice in a row at ${lvl(g)}: ${prog.reps.join(' → ')} reps.</p>
      <div class="row" style="margin-top:8px;justify-content:flex-start;gap:8px">${nextG ? `<button class="cta2" data-g="${nextG}" data-prog="${esc(prog.latest.id)}">Move up to ${lvl(nextG)}</button>` : ''}
      <button class="cta2" id="addLoad" data-prog="${esc(prog.latest.id)}">Add load to an exercise</button>
      <button class="link" data-prog="${esc(prog.latest.id)}" id="progLater">Stay here</button></div></section>` : ''}`],
      ['nudge', `${toCircuit ? `<section class="card coachnote"><p class="lbl">Coach</p><p>Last week felt too easy. The Circuit is the next step up from Starter.</p>
      <button class="cta2" id="tryCircuit" style="margin-top:8px">Try the Circuit</button></section>` : nudge && !showProg ? `<section class="card coachnote"><p class="lbl">Coach</p><p>Last week felt ${feel.v === 'easy' ? 'too easy' : 'too hard'}. Try ${lvl(nudge)}${feel.v === 'easy' ? ' to keep progressing' : ' while you recover'}.</p>
      <button class="cta2" data-g="${nudge}" style="margin-top:8px">Switch to ${lvl(nudge)}</button></section>` : ''}`],
      ['chamber', trainOff(p) ? (onHold(p) ? holdCard() : '') : (planId(p) === 'move' ? moveCard(p, weekMin) : '') + (routineOn(p) ? routineCard(p, circuit, sessions, weekCount, routineShown(sessions)) : starterOn(p) ? starterCard(p, circuit, sessions, weekCount) : `<section class="card chamber" aria-labelledby="h-today">
      <p class="lbl">Today's workout</p>
      <h1 id="h-today">${p.settings.shuffleSeed ? 'Shuffled circuit' : 'Density circuit'}</h1>
      <p class="sub">${lvl(g)} · ${circuit.length} move${circuit.length === 1 ? '' : 's'} · ${capText(rounds, rest, cap)}</p>
      <p class="sub" style="text-align:center">Warm up first: walk or march for 5 minutes.</p>
      ${p.about?.days ? `<p class="sub wkline">This week: <b class="num">${weekCount}</b> of ${esc(p.about.days)} sessions${weekCount >= +p.about.days ? ' · goal met' : ''} ${whyBtn('weekgoal')}</p>` : ''}
      ${circuit.length ? `<button class="cta" id="enterChamber" style="margin-top:12px">${esc(W('enter'))}</button>` : ''}
      ${lastCircuit.length ? '<button class="cta2" id="sameLast" style="width:100%;margin-top:8px">Same As Last Time</button>' : ''}
      ${ghost ? `<div class="ghost">Ghost: your last ${lvl(g)} workout (${prettyDay(ghost.day)}) · <b class="num">${sessionTotal(ghost)}</b> reps in ${round(minutes(ghost))} min. Beat it.</div>`
        : `<div class="ghost">Your first ${lvl(g)} workout becomes your ghost. Next ${lvl(g)} workout, you race it live.</div>`}
      ${comebackNote(p, sessions, t)}
    </section>`)],
      ['circuit', trainOff(p) ? '' : `<section class="card">
      <div class="row"><h2>Circuit</h2>${on(p, 'shuffle') && !routineOn(p) ? '<button class="cta2" id="shuffle">Shuffle</button>' : ''}</div>
      ${circuit.length ? `<ol class="fan" aria-label="Today's circuit, ${circuit.length} exercises">${circuit.map((e, i) => { const m = moveFor(e.data);
        // Fanned cards (2.3): a hand of exercise cards, each with its drawing and a "?" for how-to.
        return `<li class="fcard" style="--i:${i};--n:${circuit.length}"><span class="fnum num">${i + 1}</span>
          ${m ? `<span class="ffig${artOf(m.id) ? ' art' : ' mus'}" aria-hidden="true">${artOf(m.id) ? `<img src="${artOf(m.id).end}" alt="" loading="lazy">` : miniMap(m.id) || figureSVG(m.start)}</span>` : '<span class="ffig blank" aria-hidden="true"></span>'}
          <b>${esc(e.data.name)}</b><span class="chain">${e.data.stages.slice(0, depth).map(s => esc(s.label)).join(' → ')}</span>
          ${m ? howBtn(m.id, e.data.name) : ''}</li>`; }).join('')}</ol>`
        : `<div class="empty"><h2>${movesOn(p) ? 'Your circuits are empty' : 'Your library is empty'}</h2><p>${movesOn(p) ? 'Open a move in Moves and turn on “Use in my circuits”.' : 'Add exercises in the Library tab to build circuits.'}</p></div>`}
      ${p.about?.limits ? `<p class="note">Your notes: ${esc(p.about.limits)}. Swap or skip anything that hurts.</p>` : ''}
    </section>`],
      ['scouter', scouterCard(p, all, t)],
      ['duel', duel],
      ['streak', `${streakCard(p, all, t)}`],
      ['activity', `<section class="card"><div class="row"><p class="lbl" style="margin:0">Other training today</p><button class="cta2" id="logAct">Log activity</button></div>
      ${todayActs.length ? `<ul class="list">${activityRows(todayActs)}</ul>` : '<p class="sub">Soccer, runs, games or anything else. It feeds your fuel ranges and body map.</p>'}</section>`],
      ['senzu', bodyMapCard(body)],
      ['trend', `${trendCard(p, all, t)}`],
      ['compare', compareCard(p, all, weighs, t)],
      ['weight', weightCard(p, weighs, t)],
      ['feelgrid', on(p, 'nutrition') && on(p, 'gut') ? feelGrid(all.filter(e => e.type === 'gut'), t) : ''],
      ['stats', `<div class="grid">
      <section class="card"><p class="lbl">Last session</p>
        ${last ? `<p class="big num">${round(sessionTotal(last) / minutes(last), 1)}</p><p class="sub">reps per minute</p>` : '<p class="sub" style="margin-top:8px">No sessions yet</p>'}
        ${paces.length >= 2 ? `${spark(paces, 'Reps per minute, last ' + paces.length + ' workouts')}<p class="sub sparknote">Last ${paces.length} · ${paces.at(-1) === paces[0] ? 'steady' : (paces.at(-1) > paces[0] ? 'up ' : 'down ') + round(Math.abs(paces.at(-1) - paces[0]), 1)}</p>` : ''}</section>
      ${eaten ? `<section class="card"><p class="lbl">Food today</p>
        <p class="big num">${eaten.kcal.toLocaleString('en-US')}<span class="sub"> calories</span></p><p class="sub">${eaten.n ? `${eaten.p} g protein` : 'Nothing logged yet'}</p>
        ${week.filter(d => d.n).length >= 2 ? `${spark(week.map(d => d.n ? d.kcal : null), 'Calories, last 7 days')}<p class="sub sparknote">7 days${kcalAvg ? ` · avg ${kcalAvg.toLocaleString('en-US')}` : ''}</p>` : ''}</section>` : ''}
    </div>`],
      ['foodweek', eaten ? await foodWeekCard(p, t) : ''],
      ['sleep', `${lowSleep ? `<section class="card"><p class="lbl">Recovery</p><p>You sleep about ${esc(sleepH)} hours. ${sleepMin === 8 ? 'Teens are advised to get 8–10' : 'Adults are advised to get 7 or more'}, and muscle grows during recovery.</p>
      <p class="note">Sleep: American Academy of Sleep Medicine ${sleepMin === 8 ? 'pediatric consensus, 2016' : 'and Sleep Research Society adult consensus, 2015'}.</p></section>` : ''}`],
      ['fuel', `${on(p, 'fuel') ? fuelCard(p, (sessMin || cap) + minutesOf(todayActs), { planned: sessMin ? 0 : cap, hard: (sessMin || cap) + hardMinutes(todayActs) }) : ''}`],
      ['timing', `${on(p, 'fuel') ? timingCard(p, trainedToday || cap, { open: trainedToday > 0 }) : ''}`],
      ['risk', riskCard(p, all, t)],
      ['restday', restCard(p, all, t)],
      ['joints', jointsCard(p, all, t)],
      ['stretch', stretchHome(p, all, t, id => exMove[id] || null)],
      ['qfeel', quickFeelCard(p, all, t)],
      ['fuelnow', on(p, 'fuel') ? fuelNowCard(p, { lastEnd: Math.max(0, ...[...sessions.filter(s => s.day === t), ...todayActs].map(e => e.ts)) }) : ''],
      ['saga', sagaCard(arcs, t, { sessions, weighs, all, exs: libNow })],
      ['hardsets', `${on(p, 'hypertrophy') ? `<section class="card">
      <p class="lbl">Hard sets this week</p>
      ${GROUPS.filter(([id]) => SLOTS.includes(id) || sets[id]).map(([id, name]) => `<div class="row" style="margin-top:8px"><span>${name}</span><span class="num sub">${sets[id] || 0}</span></div>`).join('')}
      <p class="note">Each set taken to failure counts once, drops included.</p>
    </section>` : ''}`]
    ], { strip: kiGauge(p, all, t) + weekRow, side: goalsSide, rows: {
      coach: ['Coach', /coachSetup/.test(coachHTML) ? 'Make Goku yours · about 3 minutes' : 'One quick question'],
      circuit: ['Circuit', circuit.length ? circuit.map(e => e.data.name).join(' · ') : movesOn(p) ? 'Your circuits are empty' : 'Your library is empty'],
      activity: ['Also today', todayActs.length ? `${Math.round(minutesOf(todayActs))} min logged` : 'Soccer, runs, games'],
      fuelnow: ['Fuel now'], fuel: ['Fuel', 'Ranges for today'] } }),
    bind(root) {
      bindRows(root);
      root.querySelector('.tgoals')?.addEventListener('click', async e => { const m = await import('./settings.js'); m.goalClick(e, p); });
      bindCoach(root, p, ctx, async x => { await saveProfile(x); window.goku.render(); });
      bindShared(root, p, t); bindSaga(root, arcs, { sessions, all, exs: libNow }); bindWish(root, p); bindBodyMap(root, r => regionSheet(p, r, body, libNow)); bindWeight(root, p, weighs);
      root.addEventListener('click', guard(async e => {
        const b = e.target.closest('button'); if (!b || b.closest('.coach')) return;
        if (b.dataset.prog) { p.coach = { ...(p.coach || {}), progSeen: b.dataset.prog }; if (!b.dataset.g) await saveProfile(p); }
        if (await stretchClick(p, b)) return;
        if (b.dataset.how) return showMove(b.dataset.how);
        if (b.dataset.nday) return openNutritionDay(b.dataset.nday); // the check-in grid on Stats
        if (b.id === 'enterChamber') return trainByFeel(circuit);
        // Starting points (2.18)
        if (b.id === 'startStarter') return startRun(circuit, { starter: true });
        if (b.id === 'logMove') return logActivity();
        if (b.id === 'cleared') { if (await ask('Cleared by your doctor?', 'Workouts turn on. Start gently, and stop if anything feels wrong.', [{ label: 'Yes, turn workouts on', value: true }])) { p.plan = { ...p.plan, hold: false }; await saveProfile(p); window.goku.render(); } return; }
        if (b.id === 'raiseMove') { p.plan = { ...p.plan, minGoal: Math.min(MOVE_TARGET, moveGoal(p) + MOVE_STEP) }; await saveProfile(p); toast(`Goal: ${moveGoal(p)} minutes a week`); return window.goku.render(); }
        if (b.dataset.routine) { showRoutine(b.dataset.routine); return window.goku.render(); }
        if (b.id === 'moreSets' && routineOn(p)) { const said = routineStep(p); if (said) { await saveProfile(p); await fillStep(p, libNow); toast(said); } return window.goku.render(); }
        if (b.id === 'moreSets') { if (starterSets(p) < 3) { p.plan = { ...p.plan, sets: starterSets(p) + 1 }; toast(`${starterSets(p)} sets from now on`); }
          else { p.plan = { ...p.plan, id: planId(p) === 'move' ? 'move' : 'comeback', workouts: 'circuit' }; p.settings.gravity = 10; toast('Timed circuits at Easy from now on'); }
          await saveProfile(p); return window.goku.render(); }
        if (b.id === 'tryCircuit') { const { feel: _, ...rest } = p.coach || {}; // answered: the next question asks about the Circuit
          p.coach = rest; p.plan = { ...p.plan, id: planId(p) === 'move' ? 'move' : 'comeback', workouts: 'circuit' }; p.settings.gravity = 10;
          await saveProfile(p); toast('Timed circuits at Easy from now on'); return window.goku.render(); }
        if (b.id === 'stepUp') { p.settings.gravity = 20; p.plan = { ...p.plan, id: 'strength' }; await saveProfile(p); toast('Medium from now on'); return window.goku.render(); }
        if (b.id === 'sameLast') return trainByFeel(withHold(lastCircuit), true);
        if (b.id === 'addLoad') { // 2.44: straight to one of today's moves
          const e = await ask('Add load to which move?', '', circuit.map(x => ({ label: x.data.name, value: x })));
          return e ? editExercise(libNow.find(x => x.id === e.id) || e) : undefined; }
        if (b.id === 'progLater') return window.goku.render();
        if (b.id === 'logAct') return logActivity();
        if (b.dataset.act) return editActivityById(b.dataset.act);
        if (b.dataset.g) { p.settings.gravity = +b.dataset.g; await saveProfile(p); window.goku.render(); }
        if (b.id === 'shuffle') { p.settings.shuffleSeed = (p.settings.shuffleSeed || 0) + 1; await saveProfile(p); window.goku.render(); }
      }));
    },
  };
}

// One step heavier or lighter (2.8): the family's dumbbells only make certain weights (2.29); other dumbbells use the step
// from the editor; barbell, machines and the rest go by 5 lb (2.5 kg) (2.8.2).
export function stepLoad(d, load, up, p) {
  const db = isDumbbell(d), makes = db && FAMILY_DB[p.who], step = db ? toLb(stepShown(p), p) : toLb(metric(p) ? 2.5 : 5, p);
  return makes ? nextDb(makes, load, up) : Math.max(0, round((load || 0) + (up ? step : -step), 3)) || null;
}

// ---------- Runner (survives reloads: state lives in IndexedDB) ----------
const runKey = () => 'run:' + profile().id;
// A small trend line for a Stats tile; empty values (days with nothing logged) are skipped.
function spark(vals, label, w = 130, h = 34) {
  const pts = vals.map((v, i) => [i, v]).filter(([, v]) => v != null), ys = pts.map(([, v]) => v);
  const lo = Math.min(...ys), hi = Math.max(...ys), X = i => 4 + i * (w - 8) / Math.max(1, vals.length - 1), Y = v => h - 4 - (h - 8) * (hi === lo ? .5 : (v - lo) / (hi - lo));
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" role="img" aria-label="${esc(label)}"><polyline points="${pts.map(([i, v]) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/></svg>`;
}
// What you did last time (2.10, review 6): per exercise and stage, the best set of the most recent session that had it.
function lastOf(sessions) {
  const out = {};
  for (const s of sessions) {
    const seen = {};
    for (const set of s.data.sets || []) for (const st of set.stages || []) {
      const k = set.exId + '|' + st.label;
      if (st.reps > 0 && (!seen[k] || scoreOf(st) > scoreOf(seen[k]))) seen[k] = { reps: st.reps, load: st.load || null, ...(st.secs != null ? { secs: st.secs } : {}) };
    }
    Object.assign(out, seen);
  }
  return out;
}
let starting = false;

async function startRun(circuit, { starter = false } = {}) {
  if (starting || window.goku.busy || document.getElementById('runner')) return;
  starting = true;
  try {
    unlockAudio();
    const p = profile();
    const g = starter ? 10 : p.settings.gravity || 50;
    const routine = starter && routineOn(p) ? routineShown(await sessionsInOrder()) : null;
    const [full, rest, cap, depth] = starter ? [routine ? routineSets(p) : starterSets(p), 0, 0, 1] : GRAVITY[g], rounds = setsToday(p, full);
    for (const e of circuit) if (e.standin) await saveEntry('exercise', e.data, { id: e.id, day: e.day, p }); // a stand-in joins their moves, outside the circuits
    const past = await sessionsInOrder(), ghost = starter ? null : ghostFor(past, g);
    const run = {
      ...(starter ? { starter: true } : {}), ...(routine ? { routine } : {}), ...(rounds < full || (full === 1 && p.settings.joints?.less) ? { fewer: true } : {}),
      startedAt: Date.now(), gravity: g, rounds, rest, cap, round: 1, ex: 0, stage: 0, phase: 'set', restUntil: 0,
      // A Starter workout uses each move's easiest version (the last stage of its chain: knees, chair squat), not the hardest.
      plan: circuit.map(e => ({ id: e.id, name: e.data.name, slot: e.data.slot, moveId: e.data.moveId, stages: starter ? e.data.stages.slice(-1) : e.data.stages.slice(0, depth), ...(e.data.rest ? { rest: e.data.rest } : {}), ...(routine ? { amount: e.amount, weighted: e.weighted, each: e.each } : {}) })),
      best: Object.fromEntries(Object.entries(records(await sessionsInOrder())).map(([k, v]) => [k, v.reps])),
      sets: [], cur: null, repTimes: [], ghost: ghost?.data.repTimes || null, last: lastOf(past),
    };
    await db.setMeta(runKey(), run);
    openRunner(run);
    moment(art('pose/letstrain.png'), "Let's train!", 1600); // 2.21: Goku cheers you in, then the first move
  } finally { starting = false; }
}

const lastActivity = run => run.startedAt + (run.repTimes.length ? run.repTimes[run.repTimes.length - 1] * 1000 : 0);

export async function resumeRun() {
  const run = await db.getMeta(runKey());
  if (!run || document.getElementById('runner')) return;
  const idle = Date.now() - lastActivity(run);
  if (idle > STALE_MS) {
    const when = new Date(run.startedAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: profile().tz || 'America/New_York' });
    const choice = await ask('Unfinished workout', `You started a workout on ${esc(when)} and didn't finish it.`,
      [{ label: 'Save it as it was', value: 'save' }, { label: 'Keep going', value: 'resume' }, { label: 'Discard it', value: 'discard' }]);
    if (choice === 'save') return saveRun(run, lastActivity(run));
    if (choice === 'discard') { await db.setMeta(runKey(), null); return; }
    if (choice !== 'resume') return;
  }
  openRunner(run);
}

async function saveRun(run, endedAt) {
  if (run.cur && run.cur.stages.some(s => s.reps)) run.sets.push(run.cur);
  const before = run.sets.length ? records(await sessionsInOrder()) : {}; // the records from before this workout is saved
  run.cur = null;
  let saved = null;
  if (run.sets.length) {
    if (run.fewer && profile().settings.joints) { const p = profile(), { less: _, ...joints } = p.settings.joints; p.settings.joints = joints; await saveProfile(p); } // the shorter workout is done
    saved = await saveEntry('session', { gravity: run.gravity, startedAt: run.startedAt, endedAt, sets: run.sets, repTimes: run.repTimes, ...(run.starter ? { starter: true } : {}), ...(run.routine ? { routine: run.routine } : {}) },
      { ts: run.startedAt, day: dayKey(run.startedAt, profile().dayEndsAt, profile().tz) });
  }
  if (run.sets.length) await db.setMeta(swapKey(profile()), null); // today's swaps were for this workout
  if (run.routine) showRoutine(null); // Home offers the other workout next
  await db.setMeta(runKey(), null);
  if (!run.sets.length) { toast('Nothing logged, so nothing saved'); return window.goku.render(); }
  window.goku.render();
  const exById = new Map((await entries('exercise')).map(e => [e.id, e.data]));
  await musclesReady().catch(() => {}); // for the body map; without it the list still shows
  const c = await workoutSummary(run, exById, Math.max(1, round(activeSecs({ startedAt: run.startedAt, endedAt, repTimes: run.repTimes }) / 60)), before, coolAfter(profile(), saved, id => moveFor(exById.get(id) || {})?.id || null));
  if (c) return playCool(c);
  moment(art('pose/yougotthis.png'), 'You got this!', 2200);
}

// After Finish (2.41, review 63): each move with its sets and reps, and "New best" where a set beat the record from
// before this workout. A first-ever set is not a new best. Done (or Escape) goes back to Home.
// 2.42 (review 65): a hold is found by the exercise's own move, so a renamed plank still says holds, and holds stay
// out of the reps total. A record of 0 reps (a step skipped last time) is not a best to beat.
function workoutSummary(run, exById, mins, before, cool = null) {
  const by = new Map();
  for (const set of run.sets) {
    const o = by.get(set.name) || { name: set.name, sets: 0, reps: 0, best: false, top: 0, hold: moveFor(exById.get(set.exId) || set)?.mode === 'hold' };
    o.sets++;
    for (const x of set.stages) { o.reps += x.reps; o.top = Math.max(o.top, x.secs || 0); const k = scoreKey(set.exId, x); if (before[k]?.reps > 0 && scoreOf(x) > before[k].reps) o.best = true; }
    by.set(set.name, o);
  }
  const rows = [...by.values()], nBest = rows.filter(o => o.best).length;
  const unit = o => o.hold ? (o.reps === 1 ? 'hold' : 'holds') : o.reps === 1 ? 'rep' : 'reps';
  const sum = hold => rows.filter(o => o.hold === hold).reduce((a, o) => a + o.reps, 0), reps = sum(false), holds = sum(true);
  const did = [reps && `${reps} rep${reps === 1 ? '' : 's'}`, holds && `${holds} hold${holds === 1 ? '' : 's'}`].filter(Boolean).join(' and ');
  return new Promise(resolve => {
    const { el, close } = overlay(`<h1>Workout Saved</h1>
      <p class="sub">${mins} minute${mins === 1 ? '' : 's'}${did ? ', ' + did : ''}.${nBest ? ` You beat your best on ${nBest} move${nBest === 1 ? '' : 's'}.` : ''}</p>
      <div class="scroll">${workedCard(run.sets.map(s => moveFor(exById.get(s.exId) || s)?.id))}<section class="card wsum">${rows.map(o => `<div class="row"><span><b data-raw>${esc(o.name)}</b>${o.best ? ' <span class="newbest">New best</span>' : ''}<br><span class="sub">${o.sets} set${o.sets === 1 ? '' : 's'}</span></span><span class="num" data-raw><b>${o.top ? secs(o.top) : o.reps}</b> <span class="sub">${o.top ? 'longest hold' : unit(o)}</span></span></div>`).join('')}</section></div>
      ${cool ? `<button class="cta2" id="wcool" style="width:100%;margin-bottom:8px">Cool Down, ${cool.minutes} Minute${cool.minutes === 1 ? '' : 's'}</button>` : ''}<button class="cta" id="done" data-close>Done</button>`, { label: 'Workout saved', id: 'wsum' });
    const end = () => { close(); resolve(); };
    el.querySelector('#done').addEventListener('click', end);
    el.querySelector('#wcool')?.addEventListener('click', () => { close(); resolve(cool); });
    el.addEventListener('shut', () => resolve());
  });
}

// Coach moments (2.21, review 22): a Goku pose shown for a moment over the screen, Dragon Ball skin only.
// A tap closes it early; it never blocks anything underneath for long.
function moment(src, label, ms) {
  if (!hasArt(profile())) return;
  const d = document.createElement('div');
  d.className = 'moment'; d.setAttribute('role', 'status');
  d.innerHTML = `<img src="${src}" alt="${esc(label)}">`;
  document.body.append(d);
  let gone = false;
  const end = () => { if (gone) return; gone = true; d.classList.add('out'); setTimeout(() => d.remove(), 260); };
  d.addEventListener('click', end); setTimeout(end, ms);
}

function openRunner(run) {
  window.goku.busy = true;
  keepAwake(true);
  const { el, close } = overlay(`
    <div class="row">
      <button class="cta2" id="undo" aria-label="Undo">Undo</button>
      <span class="num sub" id="clock">00:00</span>
      <span class="endwrap"><button class="cta2 kame" id="end" aria-label="Finish: hold to finish"><span>Finish</span></button><small class="endhint" aria-hidden="true">Hold to finish</small></span>
    </div>
    <div class="rdots" id="rdots" aria-hidden="true"></div>
    <p class="sub" id="where" style="text-align:center;margin:0"></p>
    <p class="devstat" id="dev" aria-live="polite"></p>
    <button class="tap" id="tap"><span>
      <span class="exname" id="ex" data-raw></span>
      <span class="sub" id="stage" data-raw></span>
      <span class="reps num" id="reps" aria-live="polite">0</span>
      <span class="sub lastline" id="last" data-raw></span></span><span class="restbox" id="restbox" hidden data-raw>
      <span class="rtitle">Rest</span><span class="sub" id="rrec"></span>
      <span class="rring"><svg viewBox="0 0 210 210" aria-hidden="true"><circle cx="105" cy="105" r="94" class="rt"/><circle cx="105" cy="105" r="94" class="rf" id="rfill" pathLength="100" stroke-dasharray="100 100"/></svg><b class="num" id="rclock"></b></span>
      <span class="rnext"><img id="rpic" alt="" hidden><span><span class="sub">Next</span><b id="rname"></b><span class="sub" id="rbeat"></span></span></span></span></button>
    <div class="wrow" id="wrow" role="group" aria-label="Weight for this stage">
      <button class="cta2" id="wDown" aria-label="Less weight">−</button><b class="num" id="wval"></b><button class="cta2" id="wUp" aria-label="More weight">+</button></div>
    <p class="sub plates" id="plates" data-raw></p>
    <div class="ghost" id="ghost"><div class="row grace" id="grace"><span><b>You</b> <span class="num" id="gyou">0</span></span><span>Ghost <span class="num" id="gghost">0</span></span></div>
      <div class="gbar" id="gbar" aria-hidden="true"><i id="gfill"></i><i class="gmark" id="gmark"></i></div><span id="gnote" data-raw></span></div>
    <div class="row runfoot"><button class="cta2" id="howEx" data-raw hidden>? How</button><button class="cta2" id="add15" data-raw hidden aria-label="15 more seconds of rest">+15 s</button><button class="cta" id="next" data-raw></button></div>`, { label: 'Session in progress', id: 'runner' });
  const $ = s => el.querySelector(s);

  // Every change is written straight away; a failed write is retried once and reported.
  let saving = Promise.resolve();
  const save = () => {
    const snap = structuredClone(run);
    saving = saving.then(() => db.setMeta(runKey(), snap)).catch(() =>
      db.setMeta(runKey(), snap).catch(() => toast("Couldn't save your last reps. Keep the app open and finish the set.")));
    return saving;
  };

  // Undo walks back through reps, stage drops and finished sets alike.
  const history = [];
  const remember = () => { history.push(structuredClone({ sets: run.sets, cur: run.cur, round: run.round, ex: run.ex, stage: run.stage, phase: run.phase, restUntil: run.restUntil, reps: run.repTimes.length })); if (history.length > 60) history.shift(); };
  const undo = () => {
    if (ht) { ht = null; return draw(); } // stops the timer; nothing was logged yet
    const h = history.pop(); if (!h) return;
    Object.assign(run, { sets: h.sets, cur: h.cur, round: h.round, ex: h.ex, stage: h.stage, phase: h.phase, restUntil: h.restUntil });
    run.repTimes.length = h.reps;
    if (h.load) { // a weight change is undone in the plan and the Library too, not only in this set
      const planned = run.plan.find(x => x.id === h.load.exId)?.stages.find(x => x.label === h.load.label); if (planned) planned.load = h.load.load;
      entries('exercise').then(list => { const ex = list.find(x => x.id === h.load.exId), own = ex?.data.stages.find(x => x.label === h.load.label);
        if (own) { own.load = h.load.load; return saveEntry('exercise', ex.data, { id: ex.id, day: ex.day, ts: ex.ts }); } }).catch(() => {});
    }
    bookRestCue(); save(); draw();
  };

  const curEx = () => run.plan[run.ex];
  // A hold is timed (2.49, review 83): tap to start, three seconds to get into position, tap to stop. Its seconds are kept with the set.
  let ht = null, leftApp = false; // ht: { from, ready, beeped } while a hold is being timed; never saved, since the clock can't know when you came down
  const holdMove = () => { const m = moveFor(curEx()); return m?.mode === 'hold' ? m : null; };
  const held = () => Math.min(36000, Math.floor((Date.now() - ht.from) / 1000));
  function stopHold() {
    if (!ht) return;
    const n = ht.ready ? 0 : held(); ht = null; if (!n) return;
    remember(); ensureSet();
    const st = run.cur.stages[run.stage], first = !st.reps;
    st.secs = n; st.reps = 1; st.goal = goalFor(holdMove(), st.label) || 0;
    noteBest(st);
    if (first) run.repTimes.push(Math.round((Date.now() - run.startedAt) / 100) / 10);
    save();
  }
  // A new record is noted once per set and shown when the set ends (2.8.2), not on every rep past it.
  // It's measured against the best from before this set began, so a first-ever set never "beats" itself.
  function noteBest(st) {
    const key = scoreKey(run.cur.exId, st), prev = run.best?.[key] || 0, n = scoreOf(st), base = (run.cur.base ||= {})[key] ??= prev;
    if (base && n > base) run.cur.rec = Math.max(run.cur.rec || 0, n);
    if (run.best && n > prev) run.best[key] = n; // later rounds race the new record
  }
  function ensureSet() {
    if (!run.cur) run.cur = { exId: curEx().id, name: curEx().name, slot: curEx().slot, round: run.round,
      stages: curEx().stages.map(s => ({ label: s.label, load: s.load, reps: 0 })) };
  }
  const total = () => run.sets.reduce((a, s) => a + s.stages.reduce((b, x) => b + x.reps, 0), 0) +
    (run.cur ? run.cur.stages.reduce((b, x) => b + x.reps, 0) : 0);

  let restBeeped = false, said10 = false, capBeeped = false;
  // The rest-over cue is booked on the audio clock when rest starts; cancel it if rest ends early.
  let cancelCue = null;
  const bookRestCue = () => {
    cancelCue?.(); cancelCue = null;
    const left = run.restUntil - Date.now();
    if (run.phase === 'rest' && left > 0) { unlockAudio(); if (soundReady()) cancelCue = beep(988, 180, 2, left / 1000); }
  };
  const p = profile();
  let lastDev = '';
  function devStatus() {
    const screen = !('wakeLock' in navigator) ? 'Screen may sleep (not supported here)' : awake() ? 'Screen stays on' : 'Screen may sleep';
    const sound = p.settings.sound === false ? 'Sound off in Settings' : soundReady() ? 'Sound on' : 'Tap once to turn sound on';
    const txt = screen + ' · ' + sound;
    if (txt !== lastDev) {
      lastDev = txt;
      $('#dev').textContent = txt;
      $('#dev').classList.toggle('warn', !awake() || (p.settings.sound !== false && !soundReady()));
    }
  }
  // The screen redraws four times a second for the clock, so each line is written only when its text changes (2.16).
  const put = (sel, v) => { const n = $(sel); if (n.textContent !== v) n.textContent = v; };
  const attr = (sel, k, v) => { const n = $(sel); if (n.getAttribute(k) !== v) n.setAttribute(k, v); };
  let dotsFor = '';
  function draw() {
    devStatus();
    const t = Date.now() - run.startedAt;
    const capLeft = run.cap * 60000 - t;
    if (!run.starter && capLeft <= 0 && !capBeeped) { capBeeped = true; beep(660, 260, 2); announce('Time cap reached. Finish when you are ready.'); }
    put('#clock', run.starter ? clock(t) : clock(t) + (capLeft > 0 ? ' · cap\u00a0' + clock(capLeft) : ' · cap\u00a0reached')); // a Starter workout has no time cap
    put('#where', run.routine ? `Workout ${run.routine} · set ${run.round} of ${run.rounds} · move ${run.ex + 1} of ${run.plan.length}` : run.starter ? `Set ${run.round} of ${run.rounds} · move ${run.ex + 1} of ${run.plan.length}` : `Round ${run.round} of ${run.rounds} · move ${run.ex + 1} of ${run.plan.length}`);
    const dk = run.round + '/' + run.rounds;
    if (dotsFor !== dk) { dotsFor = dk; $('#rdots').innerHTML = Array.from({ length: run.rounds }, (_, i) => `<i class="${i + 1 < run.round ? 'done' : i + 1 === run.round ? 'now' : ''}"></i>`).join(''); }
    // You against the ghost as a race bar (2.16, review 10): your reps fill it, a mark shows where the ghost was at this minute.
    if (run.starter) { if (!$('#ghost').hidden) $('#ghost').hidden = true; }
    else if (run.ghost) {
      const g = run.ghost.filter(x => x <= t / 1000).length, me = total(), most = Math.max(run.ghost.length, me, 1);
      put('#gyou', String(me)); put('#gghost', String(g)); put('#gnote', '');
      const fw = Math.round(me / most * 1000) / 10 + '%', gw = Math.round(g / most * 1000) / 10 + '%';
      if ($('#gfill').style.width !== fw) $('#gfill').style.width = fw;
      if ($('#gmark').style.left !== gw) $('#gmark').style.left = gw;
      attr('#ghost', 'aria-label', me >= g ? `You are ${me - g} reps ahead of your ghost` : `You are ${g - me} reps behind your ghost`);
    } else { $('#grace').hidden = true; $('#gbar').hidden = true; put('#gnote', `No ${lvl(run.gravity)} ghost yet. This workout sets the pace for next time.`); }
    $('#undo').disabled = !history.length && !ht;

    if (run.phase === 'rest') {
      const left = run.restUntil - Date.now();
      attr('#reps', 'aria-live', 'off');
      put('#ex', 'Rest'); put('#stage', 'Next: ' + curEx().name);
      put('#reps', String(clock(left)));
      $('#wrow').hidden = true; put('#last', run.recNote ? run.recNote + '. Rest ends on its own.' : 'Breathe. Rest ends on its own.'); put('#plates', '');
      // 2.40 (review 61): a ring that empties as you rest, then the next move and the number to beat. +15 s stands where How was.
      $('#howEx').hidden = true; $('#add15').hidden = false; $('#restbox').hidden = false;
      { const full = run.restTotal || left, ex = curEx(), st0 = ex.stages[0], prev = st0 && run.last?.[ex.id + '|' + st0.label], a = artOf(moveFor(ex)?.id);
        const off = String(Math.round((1 - Math.max(0, Math.min(1, left / full))) * 1000) / 10);
        if ($('#rfill').style.strokeDashoffset !== off) $('#rfill').style.strokeDashoffset = off;
        put('#rclock', String(clock(left))); put('#rrec', run.recNote ? run.recNote + '.' : ''); put('#rname', ex.name);
        put('#rbeat', prev && holdMove() ? (prev.secs ? `Last time: ${secs(prev.secs)}.` : st0.label || '') : prev ? `Last time: ${prev.reps} rep${prev.reps === 1 ? '' : 's'}${prev.load ? ` at ${weight(prev.load, p)} ${weightUnit(p)}` : ''}. Beat it with ${prev.reps + 1}.` : st0?.label || '');
        if (!a !== $('#rpic').hidden) $('#rpic').hidden = !a;
        if (a) attr('#rpic', 'src', a.end); }
      attr('#tap', 'aria-label', `Resting, ${Math.ceil(left / 1000)} seconds left`);
      $('#tap').classList.add('resting');
      put('#next', String('Skip Rest'));
      if (left <= 10000 && left > 0 && !said10) { said10 = true; announce('10 seconds of rest left'); }
      if (left <= 0) {
        if (!restBeeped) {
          const late = Date.now() - run.restUntil > 1000; // the booked cue may be stuck in suspended audio
          if (late) { cancelCue?.(); cancelCue = null; }
          if (!cancelCue) beep(988, 180, 2);
          cancelCue = null; restBeeped = true; announce('Rest over. ' + curEx().name);
        }
        run.phase = 'set'; run.recNote = ''; save();
      }
      return;
    }
    restBeeped = false; said10 = false;
    ensureSet();
    const st = run.cur.stages[run.stage];
    $('#tap').classList.remove('resting'); $('#restbox').hidden = true; $('#add15').hidden = true;
    const hm = holdMove(); if (!hm) ht = null;
    attr('#reps', 'aria-live', ht ? 'off' : 'polite');
    put('#stage', String(run.cur.stages.length > 1 ? `Stage ${run.stage + 1} of ${run.cur.stages.length} · ${st.label}` : run.routine ? amountText(curEx(), st.load, p) : st.label));
    if (ht?.ready && held() >= 3) { ht = { from: Date.now() }; beep(988, 160, 1); announce('Go'); }
    const goal = hm ? goalFor(hm, st.label) : 0;
    if (ht && !ht.ready && goal && !ht.beeped && held() >= goal) { ht.beeped = true; beep(1320, 160, 2); announce('Goal reached'); }
    put('#reps', !hm ? String(st.reps) : ht ? (ht.ready ? String(Math.max(1, 3 - held())) : secs(held())) : secs(st.secs || 0));
    put('#ex', String(curEx().name));
    $('#wrow').hidden = false;
    put('#wval', String(st.load ? `${weight(st.load, p)} ${weightUnit(p)}` : 'Bodyweight'));
    $('#wDown').disabled = !st.load;
    const prev = run.last?.[curEx().id + '|' + st.label];
    if (hm) { const aim = goal ? ` Goal: ${secs(goal)}${sidedOf(hm) ? ' on each side' : ''}.` : '';
      put('#last', ht ? (ht.ready ? 'Get into position.' : `${aim.trim()} Tap when you stop.`.trim()) : leftApp ? 'The timer stopped when you left the app. Tap to start again.'
        : st.secs ? (sidedOf(hm) ? 'Hold the other side too, then tap Set Done.' : 'Tap Set Done, or tap here to time it again.') : `Tap to start the timer.${aim}${prev?.secs ? ` Last time: ${secs(prev.secs)}.` : ''}`); }
    else if (run.routine && !st.reps && !curEx().each) put('#last', '8 to 12 reps. ' + BEND);
    else if (run.routine && !st.reps) put('#last', 'Count one side, 8 to 12 reps. ' + BEND);
    else if (curEx().each) put('#last', st.reps >= 12 ? 'That\'s 12. Same on the other side, then Set Done.' : st.reps >= 8 ? 'In the 8 to 12 range. Do the same on the other side.' : 'Count one side, 8 to 12 reps. Then do the other side.');
    else if (run.starter) put('#last', st.reps >= 12 ? 'That\'s 12. Set done when you are.' : st.reps >= 8 ? 'In the 8 to 12 range. Stop when another rep would be hard.' : '8 to 12 reps. Stop when another rep would be hard.');
    else put('#last', prev ? `Last time ${prev.reps}${prev.load ? ` at ${weight(prev.load, p)} ${weightUnit(p)}` : ''} · beat it with ${prev.reps + 1}` : st.reps ? '' : 'Tap anywhere to count');
    put('#plates', String(st.load && isBarbell(curEx()) ? plateText(st.load, p) : ''));
    const how = moveFor(curEx()); // the catalog drawing and steps, when this exercise has them
    $('#howEx').hidden = !how; if (how) attr('#howEx', 'aria-label', `How to do ${curEx().name}`);
    attr('#tap', 'aria-label', hm ? (ht ? 'Stop the timer' : 'Start the timer') : `Add one rep. ${st.reps} so far`);
    put('#next', String(run.stage < run.cur.stages.length - 1 ? 'Drop to ' + run.cur.stages[run.stage + 1].label : 'Set Done'));
  }

  function endSet() {
    const timed = !!holdMove(), rec = run.cur.rec; delete run.cur.rec; delete run.cur.base;
    run.recNote = rec ? `New record: ${timed ? secs(rec) : `${rec} reps`}` : ''; leftApp = false;
    if (rec) { beep(1320, 120, 1); announce(run.recNote); }
    const restS = curEx().rest || run.rest; // an exercise can set its own rest (2.8.2)
    run.sets.push(run.cur); run.cur = null; run.stage = 0;
    run.ex++;
    if (run.ex >= run.plan.length) { run.ex = 0; run.round++; }
    if (run.round > run.rounds) { if (run.recNote) toast(run.recNote); return finish(); }
    if (run.starter) { run.phase = 'set'; save(); return draw(); } // Starter: rest as long as you need, no clock
    run.phase = 'rest'; run.restTotal = restS * 1000; run.restUntil = Date.now() + run.restTotal;
    bookRestCue(); save(); draw();
  }

  let closed = false;
  async function finish(discard = false) {
    if (closed) return;
    ht = null;
    closed = true;
    clearInterval(tick);
    document.removeEventListener('visibilitychange', onVisible);
    cancelCue?.();
    await saving;
    keepAwake(false); window.goku.busy = false;
    close();
    if (discard) { await db.setMeta(runKey(), null); window.goku.render(); }
    else await saveRun(run, run.repTimes.length ? lastActivity(run) : Date.now());
    window.goku.idle?.();
  }

  let lastNext = 0;
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || closed) return;
    unlockAudio();
    if (b.id === 'howEx') { const m = moveFor(curEx()); if (m) showMove(m.id); return; }
    if (b.id === 'add15') {
      if (run.phase !== 'rest') return;
      run.restUntil += 15000; run.restTotal = (run.restTotal || 0) + 15000; said10 = false; restBeeped = false;
      bookRestCue(); save(); draw(); announce('15 seconds added'); return;
    }
    if (b.id === 'tap') {
      if (run.phase === 'rest') return; // a stray rep-tap never skips rest
      if (holdMove()) {
        leftApp = false;
        if (ht) stopHold(); else ht = { from: Date.now(), ready: true };
        b.classList.add('bump'); setTimeout(() => b.classList.remove('bump'), 120);
        return draw();
      }
      remember(); ensureSet();
      run.cur.stages[run.stage].reps++;
      noteBest(run.cur.stages[run.stage]);
      run.repTimes.push(Math.round((Date.now() - run.startedAt) / 100) / 10);
      b.classList.add('bump'); setTimeout(() => b.classList.remove('bump'), 120);
      draw(); save();
    } else if (b.id === 'wUp' || b.id === 'wDown') {
      // Weight for this stage (2.8): one dumbbell step at a time. The exercise keeps the new weight,
      // so later rounds and the next session start from it.
      if (run.phase === 'rest') return;
      remember(); ensureSet();
      history.at(-1).load = { exId: run.cur.exId, label: run.cur.stages[run.stage].label, load: run.cur.stages[run.stage].load ?? null }; // Undo puts this weight back everywhere (2.15)
      const st = run.cur.stages[run.stage], next = stepLoad(curEx(), st.load, b.id === 'wUp', p);
      st.load = next;
      const planned = curEx().stages.find(x => x.label === st.label); if (planned) planned.load = next;
      const ex = (await entries('exercise')).find(x => x.id === run.cur.exId);
      const own = ex?.data.stages.find(x => x.label === st.label);
      if (own) { own.load = next; await saveEntry('exercise', ex.data, { id: ex.id, day: ex.day, ts: ex.ts }); }
      draw(); save();
    } else if (b.id === 'undo') undo();
    else if (b.id === 'next') {
      if (Date.now() - lastNext < 600) return; // double-tap protection
      lastNext = Date.now();
      stopHold();
      remember(); leftApp = false;
      if (run.phase === 'rest') { run.phase = 'set'; run.recNote = ''; cancelCue?.(); cancelCue = null; save(); draw(); return; }
      if (run.stage < run.cur.stages.length - 1) { run.stage++; save(); draw(); } else endSet();
    } else if (b.id === 'end') {
      // Touch and mouse finish by holding (below); a tap only explains. Keyboards finish at once.
      if (Date.now() - pressedAt < 1500 || asking) return; // a held mouse click lands here after the hold already asked
      await askFinish();
    }
  });
  let asking = false;
  async function askFinish() {
    if (asking) return; // the hold timer and the click can both fire: one dialog (2.8.2)
    asking = true; stopHold(); draw();
    try { await askFinishOnce(); } finally { asking = false; }
  }
  async function askFinishOnce() {
    const r = await ask('Finish session?', 'Everything logged so far is saved.', [{ label: 'Finish and save', value: 'save' }, { label: 'Discard session', value: 'discard' }]);
    if (r === 'save') finish();
    else if (r === 'discard' && await ask('Discard this session?', 'The reps you logged in it will be deleted.', [{ label: 'Discard', value: true, danger: true }])) finish(true);
  }
  // Kamehameha finish (2.2): hold Finish for a moment to charge it, so a stray tap can't end a workout.
  let pressedAt = 0, chargeT = null;
  const endBtn = $('#end');
  // "Hold to finish" sits under the button (2.8.1) in place of a pop-up over the workout.
  const stopCharge = () => { clearTimeout(chargeT); chargeT = null; endBtn.classList.remove('charging'); };
  endBtn.addEventListener('pointerdown', e => {
    pressedAt = Date.now(); endBtn.classList.add('charging'); endBtn.setPointerCapture?.(e.pointerId);
    chargeT = setTimeout(() => { chargeT = null; endBtn.classList.remove('charging'); beep(1046, 90, 1); askFinish(); }, 900);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => endBtn.addEventListener(ev, () => { if (chargeT) stopCharge(false); }));
  const tick = setInterval(draw, 250);
  // Leaving the app ends a timed hold without saving a time; cardio keeps counting (2.49, review 83).
  const onVisible = () => { if (document.visibilityState === 'visible') return bookRestCue(); if (ht && kindOf(holdMove()) !== 'cardio') { ht = null; leftApp = true; draw(); } };
  document.addEventListener('visibilitychange', onVisible);
  bookRestCue();
  draw();
}

// One exercise's bests and weight history, for its page in Moves.
// Each version's best: seconds for a timed hold, else reps.
const bestsOf = (best, ex) => ex.data.stages.map(s => { const t = best[`${ex.id}|${s.label}|s`]?.reps; return [s.label, t ? secs(t) : recordFor(best, ex.id, s.label)]; }).filter(([, r]) => r);
export async function historyFor(ex) {
  const sessions = await sessionsInOrder(), best = records(sessions), pr = bestsOf(best, ex);
  return (pr.length ? `<p class="sub mynums" data-raw>Best in workouts: ${pr.map(([l, r]) => `${esc(l)} ${r}`).join(' · ')}</p>` : '') + liftCard(profile(), liftHistory(sessions, ex.id));
}

// ---------- Library (Lennon's grown-up side; everyone else has Moves, js/movesview.js) ----------
export async function libraryView() {
  const p = profile();
  const lib = await library();
  await musclesReady().catch(() => {}); // the muscle maps on rows without a drawing
  const sessions = await sessionsInOrder(), best = records(sessions);
  // Sections use the move picker's seven groups and names (2.8.2), in its order; cardio no longer sits under Power.
  const groups = {};
  for (const g of MOVE_GROUPS) groups[g[0]] = [];
  for (const e of lib) (groups[groupOf(e.data)] ||= []).push(e);
  const groupLabel = g => MOVE_GROUPS.find(x => x[0] === g)?.[1] || g.slice(0, 1).toUpperCase() + g.slice(1);
  const pr = e => bestsOf(best, e);
  return {
    cta: ['Add exercise', () => pickMove({ onCustom: () => editExercise(), have: lib.map(e => moveFor(e.data)?.id).filter(Boolean) })],
    html: `<h1>Library</h1><p class="sub">Circuits pick one exercise per group. Tap one to see how it's done or to edit it.</p>
      <div class="libgrid">${Object.entries(groups).filter(([, list]) => list.length).map(([g, list]) => `<section class="card" style="margin-top:12px">
        <p class="lbl">${esc(groupLabel(g))} <span class="sub" data-raw>· ${list.length} move${list.length === 1 ? '' : 's'}</span></p>
        <ul class="list librows">${list.map(e => { const m = moveFor(e.data), art = m && artOf(m.id);
          // Picture rows (2.7): the exercise drawing, else its muscle map; the whole row opens it.
          const pic = art ? `<img src="${art.end}" alt="" loading="lazy">` : m ? miniMap(m.id) : '';
          return `<li><button class="librow" data-open="${esc(e.id)}"><span class="lthumb${art ? ' art' : ''}" aria-hidden="true">${pic}</span>
          <span class="ltext"><b>${esc(e.data.name)}</b>
          <span class="chain">${e.data.stages.map(s => esc(s.label) + (s.load ? ` (${esc(weight(s.load, p))} ${weightUnit(p)})` : '')).join(' → ')}</span>
          ${pr(e).length ? `<span class="chain pr">Best: ${pr(e).map(([l, r]) => `${esc(l)} ${r}`).join(' · ')}</span>` : ''}</span></button></li>`; }).join('')}</ul></section>`).join('')}</div>`,
    bind(root) {
      root.addEventListener('click', e => {
        const b = e.target.closest('[data-open]'); if (!b) return;
        const ex = lib.find(x => x.id === b.dataset.open), m = moveFor(ex.data);
        // Moves from the built-in list open their how-to (with Edit inside); your own exercises open the editor.
        const hist = liftCard(p, liftHistory(sessions, ex.id));
        if (m) showMove(m.id, { onEdit: () => editExercise(ex, hist), extra: hist }); else editExercise(ex, hist);
      });
    },
  };
}

// The history card (2.8.2): a small line of the estimate over time, then the last 3 sessions' heaviest sets.
// Only sets with a weight count. Goku never asks anyone to test a real one-rep max.
export function liftCard(p, hist) {
  if (!hist.length) return '';
  const w1 = v => round(weight(v, p), 0), u = weightUnit(p), pts = hist.slice(-8).map(h => w1(h.e1));
  let chart = '';
  if (pts.length >= 2) {
    const W = 300, H = 110, lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
    const x = i => 14 + i * (W - 28) / (pts.length - 1), y = v => H - 14 - (v - lo) / span * (H - 40);
    chart = `<svg viewBox="0 0 ${W} ${H}" class="liftchart" role="img" aria-label="Estimated one-rep best over your last ${pts.length} sessions, from ${pts[0]} to ${pts.at(-1)} ${u}">
      <line x1="14" y1="${H - 8}" x2="${W - 14}" y2="${H - 8}" class="lc-axis"/>
      <polyline class="lc-line" points="${pts.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/>
      ${pts.map((v, i) => `<circle class="lc-dot" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4"/>`).join('')}
      <text x="${W - 14}" y="${(y(pts.at(-1)) - 10).toFixed(1)}" text-anchor="end" class="lc-lab">${pts.at(-1)} ${u}</text></svg>
      <p class="sub" style="text-align:center">Estimated one-rep best, from your heaviest set each session</p>`;
  }
  return `<section class="card"><p class="lbl">Your history</p>${chart}
    <ul class="list">${hist.slice(-3).reverse().map(h => `<li><span>${prettyDay(h.day)}<br><span class="chain">${esc(weight(h.load, p))} ${u} × ${h.reps}</span></span><b class="num">est. ${w1(h.e1)} ${u}</b></li>`).join('')}</ul>
    <p class="note">Estimate: weight × (1 + reps ÷ 30), the Epley formula (Epley B, Boyd Epley Workout, 1985), most accurate up to about 10 reps. It's an estimate; Goku never asks you to test a one-rep max.</p></section>`;
}

// Dumbbell steps in the person's own units; the stored step snaps to the nearest one shown.
const stepOptions = p => weightUnit(p) === 'kg' ? [1, 2, 2.5, 5] : [2.5, 5, 10];
const stepShown = p => { const v = weight(p.settings.dbStep || 5, p); return stepOptions(p).reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a); };

// The editor's groups are the move picker's seven (2.8.1); circuits still draw from the slot each maps to.
const SLOT_OF = { push: 'push', pull: 'pull', legs: 'legs', core: 'core', power: 'power', cardio: 'power', mobility: 'joints' };
const groupOf = d => d.group || moveFor(d)?.group || { joints: 'mobility' }[d.slot] || d.slot;
// Dumbbell math (2.8.1) only for dumbbell exercises: the built-in list's equipment, else a "DB" or "dumbbell" name.
const isDumbbell = d => { const eq = moveFor(d)?.equip || SEED.find(x => x[0] === d.name)?.[4]; return eq ? eq === 'db' : /\b(db|dumbbells?)\b/i.test(d.name); };
const isBarbell = d => { const eq = moveFor(d)?.equip || SEED.find(x => x[0] === d.name)?.[4]; return eq ? eq === 'bb' : /\b(bb|barbell)\b/i.test(d.name); };
// Plate math (2.10, review 6): plates per side for a barbell load. The bar is stored in pounds; the
// plates in the unit they were picked in (plates are sold in round lb or kg). Defaults: a 45 lb (20 kg) bar.
const PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
const barOf = p => p.settings.bar ?? (metric(p) ? toLb(20, p) : 45);
const platesOf = p => p.settings.plates?.length && p.settings.platesUnit === weightUnit(p) ? p.settings.plates : PLATES[weightUnit(p)];
export function plateText(load, p) {
  const u = weightUnit(p), bar = weight(barOf(p), p), total = weight(load, p);
  if (!(total > bar)) return total === bar ? `Just the ${bar} ${u} bar` : '';
  let side = round((total - bar) / 2, 3); const out = [];
  for (const pl of [...platesOf(p)].sort((a, b) => b - a)) while (side >= pl - 0.001) { out.push(pl); side = round(side - pl, 3); }
  return out.length ? `Plates each side: ${out.join(' + ')}${side > 0.01 ? ` (${round(side * 2, 2)} ${u} short)` : ''} · on a ${bar} ${u} bar` : '';
}

// Cardio done from Moves and timed adds its minutes (2.45): a treadmill walk, not a plank.
export const cardioMinutes = list => list.reduce((a, e) => a + (e.data.mode === 'hold' && kindOf(moveById(e.data.moveId) || {}) === 'cardio' ? e.data.sets.reduce((n, s) => n + s.n, 0) / 60 : 0), 0);
const restWord = (v, p) => !v ? `Same as the circuit (${GRAVITY[p.settings.gravity || 50][1]} s)` : v === 120 ? '2 minutes' : `${v} seconds`;
export function editExercise(ex, hist = '') {
  const p = profile(), circuits = p.kind === 'engine'; // gymnastics has no circuits, so no circuit rest or use
  const d = ex ? structuredClone(ex.data) : { name: '', slot: 'push', module: null, order: 999, ...(movesOn(p) ? { saved: true, circuit: false } : {}), stages: [{ label: '', load: null }] }; // 2.44: a new one joins circuits only when its switch is on
  const { el, close } = overlay(`<div class="row"><h1>${ex ? 'Edit exercise' : 'New exercise'}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="scroll" id="f"></div>
    <p class="msg" id="m" role="status"></p>
    <button class="cta" id="save">Save</button>
    ${ex ? '<button class="cta2 danger" id="del" style="width:100%;margin-top:8px">Delete exercise</button>' : ''}`, { label: ex ? 'Edit exercise' : 'New exercise' });
  const $ = s => el.querySelector(s);
  function draw() {
    $('#f').innerHTML = `<label class="f"><span>Name</span><input id="nm" value="${esc(d.name)}" maxlength="40"></label>
      <label class="f"><span>Group</span><select id="slot">${MOVE_GROUPS.map(([g, n]) => `<option value="${g}" ${g === groupOf(d) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <p class="lbl" style="margin-top:16px">Versions, hardest first</p>
      ${d.stages.map((s, i) => `<div class="row" style="margin-top:8px">
        <input data-i="${i}" data-k="label" value="${esc(s.label)}" placeholder="Version ${i + 1}" aria-label="Version ${i + 1} name">
        <input data-i="${i}" data-k="load" value="${esc(weight(s.load, p))}" inputmode="decimal" placeholder="${weightUnit(p)}" aria-label="Version ${i + 1} weight in ${weightUnit(p) === 'kg' ? 'kilograms' : 'pounds'}" style="width:80px">
        <button class="cta2" data-rm="${i}" aria-label="Remove version ${i + 1}">−</button></div>`).join('')}
      <button class="cta2" id="add" style="margin-top:8px">Add a version</button>
      ${circuits ? `${CARE[moveFor(d)?.id] ? '<p class="note" style="margin-top:12px">Circuits leave this move out, because it has a safety note.</p>' : movesOn(p) && !routineOn(p) ? `<label class="toggle" style="margin-top:12px"><span>Use in my circuits</span><input type="checkbox" id="incirc" ${d.circuit !== false ? 'checked' : ''}></label>` : ''}
      <p class="lbl" style="margin-top:16px">Rest after this exercise</p>
      ${dropLine('id="restdd"', restWord(d.rest || null, p), { label: 'Rest after this exercise' })}
      <p class="note">A heavy lift can rest longer; the rest of the circuit keeps its own rest.</p>` : ''}
      ${d.stages.some(s => s.load) && isDumbbell(d) ? `<div class="card" style="margin-top:14px"><p class="lbl">Dumbbell math</p>
        <p class="sub">Loads are per dumbbell. A pair of ${esc(weight(d.stages.find(s => s.load).load, p))} ${weightUnit(p)} is ${esc(weight(d.stages.find(s => s.load).load * 2, p))} ${weightUnit(p)} in total.</p>
        <label class="f"><span>Your dumbbells go up in steps of</span><select id="dbstep">${stepOptions(p).map(v =>
          `<option value="${v}" ${v === stepShown(p) ? 'selected' : ''}>${v} ${weightUnit(p)}</option>`).join('')}</select></label>
        <button class="cta2" id="stepUp" style="margin-top:8px">Add one step to every version with a weight</button></div>` : ''}
      ${isBarbell(d) ? `<div class="card" style="margin-top:14px"><p class="lbl">Barbell math</p>
        <p class="sub">During a workout Goku shows the plates for each side. Loads include the bar.</p>
        <label class="f"><span>Your bar weighs</span><select id="barw">${(metric(p) ? [20, 15, 10] : [45, 35, 33, 25, 15]).map(v =>
          `<option value="${v}" ${v === weight(barOf(p), p) ? 'selected' : ''}>${v} ${weightUnit(p)}</option>`).join('')}</select></label>
        <p class="lbl" style="margin-top:10px">Plates your gym has</p>
        ${choices(PLATES[weightUnit(p)].map(v => [String(v), String(v)]), { attr: 'data-plate', sel: platesOf(p).map(String), multi: true, list: true, label: 'Plates your gym has' })}
        ${d.stages.find(s => s.load) ? `<p class="sub" style="margin-top:8px">${esc(plateText(d.stages.find(s => s.load).load, p))}</p>` : ''}</div>` : ''}
      ${hist}`;
  }
  el.addEventListener('input', e => {
    const t = e.target;
    $('#m').textContent = '';
    if (t.id === 'nm') d.name = t.value;
    if (t.dataset.k === 'label') d.stages[+t.dataset.i].label = t.value;
    if (t.dataset.k === 'load') d.stages[+t.dataset.i].load = toLb(t.value, p);
  });
  el.addEventListener('change', async e => {
    if (e.target.id === 'incirc') { if (e.target.checked) delete d.circuit; else d.circuit = false; }
    if (e.target.id === 'slot') { d.group = e.target.value; d.slot = SLOT_OF[d.group]; }
    if (e.target.id === 'dbstep') { p.settings.dbStep = toLb(e.target.value, p); await saveProfile(p); }
    if (e.target.id === 'barw') { p.settings.bar = toLb(+e.target.value, p); await saveProfile(p); draw(); }
  });
  const leave = discardGuard(el);
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') { if (await leave.ok()) close(); return; }
    if (!['save', 'del', 'restdd'].includes(b.id)) leave.touch(); // any other tap here changes the exercise
    if (b.dataset.plate) { const v = +b.dataset.plate, have = new Set(platesOf(p)); have.has(v) ? have.delete(v) : have.add(v);
      if (!have.size) return toast('Keep at least one plate');
      p.settings.plates = [...have]; p.settings.platesUnit = weightUnit(p); await saveProfile(p); return draw(); }
    if (b.id === 'add') { d.stages.push({ label: '', load: null }); draw(); }
    if (b.id === 'restdd') return popout(b, [null, 60, 90, 120].map(v => [v ?? '', restWord(v, p)]), d.rest || '', v => { if (v) d.rest = +v; else delete d.rest; leave.touch(); draw(); $('#restdd').focus({ preventScroll: true }); }, { label: 'Rest after this exercise' });
    if (b.id === 'stepUp') { const step = toLb(stepShown(p), p); const makes = isDumbbell(d) && FAMILY_DB[p.who]; d.stages.forEach(s => { if (s.load) s.load = makes ? nextDb(makes, s.load, true) : round(s.load + step, 3); }); draw(); toast('Loads raised. Tap Save to keep them.'); }
    if (b.dataset.rm) { if (d.stages.length > 1) { d.stages.splice(+b.dataset.rm, 1); draw(); } }
    if (b.id === 'save') {
      // Blank stages are dropped from what's saved, not from the form, so a failed save leaves the form as typed.
      const stages = d.stages.filter(s => s.label.trim());
      if (!d.name.trim() || !stages.length) { $('#m').textContent = 'Add a name and at least one version.'; return; }
      if (stages.some(s => s.load != null && !(s.load >= 0 && s.load <= 1500))) { $('#m').textContent = `Loads go from 0 to ${weight(1500, p)} ${weightUnit(p)}.`; return; }
      await saveEntry('exercise', { ...d, stages }, ex ? { id: ex.id, day: ex.day, ts: ex.ts } : { day: '1970-01-01' });
      close(); window.goku.render();
    }
    if (b.id === 'del' && await ask('Delete this exercise?', movesOn(p) && moveFor(d) ? 'Your weights and versions for it go. The move stays in Moves, and past sessions keep their records.' : 'Past sessions that used it keep their records.', [{ label: 'Delete', value: true, danger: true }])) {
      await deleteEntry(ex.id); close(); window.goku.render();
    }
  }));
  draw();
}

// ---------- History ----------
export async function historyView() {
  const sessions = (await sessionsInOrder()).reverse();
  const days = on(profile(), 'nutrition') ? await nutritionDays(profile()) : [];
  const acts = (await entries('activity')).sort((a, b) => b.day.localeCompare(a.day));
  const p = profile(), all = await loggedEntries(p), t = today();
  const cal = calendarCard(p, all, t), ym = shownMonth(), mon = monthWord(ym), inM = x => x.day.startsWith(ym); // the lists follow the calendar (2.20)
  const sesRows = (list, inDay) => list.map(s => `<li><span>${inDay ? '' : prettyDay(s.day) + ' · '}${s.data.starter ? 'Starter' : lvl(s.data.gravity)}<br>
        <span class="chain">${s.data.sets.length} set${s.data.sets.length === 1 ? '' : 's'} · ${round(minutes(s))} min</span></span>
        <span class="row" style="gap:8px"><span class="num">${sessionTotal(s)} reps</span>
        <button class="cta2" data-edit="${esc(s.id)}" aria-label="Edit session from ${prettyDay(s.day)}">Edit</button></span></li>`).join('');
  const dayRows = (list, inDay) => list.map(d => `<li><span>${inDay ? 'Logged' : prettyDay(d.day)}<br><span class="chain">${d.n ? `${Math.round(d.kcal).toLocaleString('en-US')} calories · ${d.n} food${d.n === 1 ? '' : 's'}` : 'no foods logged'}${d.bloat != null ? ` · bloating ${esc(d.bloat)}` : ''}</span></span>
        <button class="cta2" data-nday="${esc(d.day)}" aria-label="Open nutrition for ${prettyDay(d.day)}">Open</button></li>`).join('');
  const solo = all.filter(e => e.type === 'move').sort((a, b) => b.ts - a.ts), mM = solo.filter(inM);
  const mS = sessions.filter(inM), mD = days.filter(inM), mA = acts.filter(inM);
  // One day, everything together: training, food and the check-in.
  const openDay = day => {
    const ms = solo.filter(e => e.day === day), ss = sessions.filter(s => s.day === day), as = acts.filter(a => a.day === day), fd = days.find(d => d.day === day);
    const g = all.find(e => e.type === 'gut' && e.day === day)?.data;
    const ci = g ? [g.sleepH != null && `${esc(g.sleepH)} h sleep`, g.energy != null && `energy ${esc(g.energy)} of 5`, g.mood != null && `mood ${esc(g.mood)} of 5`].filter(Boolean).join(' · ') : '';
    const { el, close } = overlay(`<div class="row"><h1>${prettyDay(day)}</h1><button class="cta2" data-close>Close</button></div>
      <div class="scroll"><section class="card"><p class="lbl">Training</p>${ss.length || as.length || ms.length ? `<ul class="list">${sesRows(ss, true)}${moveRows(ms, true, p)}${activityRows(as)}</ul>` : '<p class="sub">No training logged.</p>'}</section>
      ${on(p, 'nutrition') ? `<section class="card"><p class="lbl">Food</p>${fd?.n ? `<ul class="list">${dayRows([fd], true)}</ul>` : `<div class="row"><span class="sub">No foods logged.</span><button class="cta2" data-nday="${esc(day)}">Open</button></div>`}</section>
      <section class="card"><p class="lbl">Check-In</p>${ci ? `<p>${ci}</p>` : '<p class="sub">No check-in.</p>'}</section>` : ''}</div>`, { label: prettyDay(day) });
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.edit) { close(); editSession(sessions.find(s => s.id === b.dataset.edit)); }
      if (b.dataset.nday) { close(); openNutritionDay(b.dataset.nday); }
      if (b.dataset.act) { close(); editActivityById(b.dataset.act); }
      if (b.dataset.mvdel) deleteMove(b.dataset.mvdel).then(ok => ok && close());
    });
  };
  return {
    html: `${workSwitch(p, 'history')}<h1>History</h1>
      <div style="margin-top:12px">${cal}${ballsCard(milestones(p, all, t))}</div>
      <section class="card"><p class="lbl">Sessions · ${mon}</p>
      ${mS.length ? `<ul class="list">${sesRows(mS)}</ul>`
        : sessions.length ? `<div class="empty"><p>No sessions in ${mon}.</p></div>`
        : `<div class="empty"><h2>No sessions yet</h2><p>${esc(W('enter'))} from ${homeWord(p)}. Each finished session lands here and becomes your next ghost.</p></div>`}
      </section>
      ${on(profile(), 'nutrition') ? `<section class="card"><p class="lbl">Nutrition days · ${mon}</p>
      ${mD.length ? `<ul class="list">${dayRows(mD)}</ul>`
        : days.length ? `<div class="empty"><p>Nothing logged in Nutrition in ${mon}.</p></div>`
        : '<div class="empty"><p>Days you log food or a check-in in Nutrition show up here.</p></div>'}</section>` : ''}
      <section class="card"><p class="lbl">Other training · ${mon}</p>
      ${mA.length ? `<ul class="list">${activityRows(mA)}</ul>` : acts.length ? `<div class="empty"><p>No other training in ${mon}.</p></div>` : '<div class="empty"><p>Log soccer, runs and other training with Quick Add.</p></div>'}</section>
      ${mM.length ? `<section class="card"><p class="lbl">Moves on their own · ${mon}</p><ul class="list">${moveRows(mM, false, p)}</ul></section>` : ''}
      <p class="note">Tap a day on the calendar to see everything from that day. Your best for each exercise is ${movesOn(p) ? 'on its page in Moves' : 'in the Library'}.</p>`,
    bind(root) {
      bindCalendar(root, p, all, t, [], { onMonth: () => window.goku.render(), onDay: openDay });
      root.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.edit) editSession(sessions.find(s => s.id === b.dataset.edit));
        if (b.dataset.nday) openNutritionDay(b.dataset.nday);
        if (b.dataset.act) editActivityById(b.dataset.act);
        if (b.dataset.mvdel) deleteMove(b.dataset.mvdel);
      });
    },
  };
}

function editSession(s) {
  const p = profile();
  const d = structuredClone(s.data);
  let day = s.day;
  const { el, close } = overlay(`<div class="row"><h1>Edit session</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="scroll" id="f"></div>
    <button class="cta" id="save">Save</button>
    <button class="cta2 danger" id="del" style="width:100%;margin-top:8px">Delete session</button>`, { label: 'Edit session' });
  const draw = () => {
    el.querySelector('#f').innerHTML = `<div class="row" style="margin:8px 0"><span class="lbl" style="margin:0">Date</span>${dayPicker(day, today(), 'Session date')}</div>
      ${d.sets.map((set, i) => `<section class="card"><div class="row"><h2><span data-raw>${esc(set.name)}</span> · round ${esc(set.round)}</h2>
        <button class="cta2" data-rmset="${i}" aria-label="Delete this set">Delete</button></div>
        ${set.stages.map((st, j) => `<div class="row" style="margin-top:6px"><span>${esc(st.label)}</span>${st.secs != null ? stepper(i + ':' + j, st.secs, 'seconds for ' + st.label, ' s') : stepper(i + ':' + j, st.reps, 'reps for ' + st.label)}</div>
        <div class="row" style="margin-top:4px"><span class="sub">weight</span><span class="row" style="gap:6px"><input data-wl="${i}:${j}" value="${st.load ? esc(weight(st.load, p)) : ''}" inputmode="decimal" placeholder="none" aria-label="Weight for ${esc(st.label)} in ${weightUnit(p) === 'kg' ? 'kilograms' : 'pounds'}" style="width:80px"><span class="sub">${weightUnit(p)}</span></span></div>`).join('')}</section>`).join('')
        || '<p class="sub">No sets left. Save to keep an empty session, or delete it.</p>'}
      ${d.sets.length ? `<button class="addrow" id="addRound">+ Add a round${names().length === 1 ? ' of ' + esc(names()[0]) : ''}</button>` : ''}
      <button class="addrow" id="addEx">+ Add an exercise</button>`;
  };
  // Adding (2.8.1): another round of an exercise already in the session, or a new exercise from the picker.
  // Their own copy of a move, under whatever name it has (a starter "DB goblet squat" is the catalog's Goblet squat).
  const haveMove = (lib, m) => lib.find(x => x.data.moveId === m.id || x.data.name === m.name) || (movesOn(p) ? ownFor(lib, m.id) : null);
  const timed0 = (m, st) => m.mode === 'hold' ? { secs: 0, goal: goalFor(m, st.label) || 0 } : {}; // a hold is logged in seconds (2.49)
  const pending = new Map(); // set index → move to add to the Library on Save
  const names = () => [...new Set(d.sets.map(x => x.name))];
  const addRound = name => {
    const last = d.sets.filter(x => x.name === name).at(-1);
    d.sets.push({ ...structuredClone(last), round: Math.max(...d.sets.filter(x => x.name === name).map(x => x.round)) + 1,
      stages: last.stages.map(st => ({ label: st.label, reps: 0, load: st.load ?? null, ...(st.secs != null ? { secs: 0, goal: st.goal || 0 } : {}) })) });
    draw();
  };
  el.addEventListener('input', e => {
    if (!e.target.dataset.wl) return;
    const [i, j] = e.target.dataset.wl.split(':').map(Number), v = toLb(e.target.value, p);
    d.sets[i].stages[j].load = v > 0 && v <= 1500 ? round(v, 3) : null; // blank, zero or nonsense means no weight
  });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.dataset.dayshift) { const nd = addDays(day, +b.dataset.dayshift); if (nd <= today()) day = nd; return draw(); }
    if (b.dataset.rmset) { // later sets move up one, and so do their pending moves
      const i = +b.dataset.rmset; d.sets.splice(i, 1);
      const moved = [...pending].filter(([k]) => k !== i).map(([k, m]) => [k > i ? k - 1 : k, m]); pending.clear(); moved.forEach(([k, m]) => pending.set(k, m));
      return draw(); }
    if (b.id === 'addRound') {
      const name = names().length === 1 ? names()[0] : await ask('Add a round of…', '', names().map(n => ({ label: n, value: n })));
      if (name) addRound(name);
      return;
    }
    // A move not in the Library joins it only on Save changes (2.8.2); closing without saving leaves the Library as it was.
    if (b.id === 'addEx') return pickMove({ onPick: async m => {
      const lib = await library();
      const ex = haveMove(lib, m);
      if (ex) d.sets.push({ exId: ex.id, name: ex.data.name, slot: ex.data.slot, round: 1, stages: ex.data.stages.map(st => ({ label: st.label, reps: 0, load: st.load ?? null, ...timed0(m, st) })) });
      else { const nd = moveData(m); pending.set(d.sets.length, m); d.sets.push({ exId: null, name: nd.name, slot: nd.slot, round: 1, stages: nd.stages.map(st => ({ label: st.label, reps: 0, load: null, ...timed0(m, st) })) }); }
      draw();
    } });
    if (b.dataset.d) {
      const [i, j] = b.closest('[data-step]').dataset.step.split(':').map(Number);
      const st = d.sets[i].stages[j], num = b.closest('[data-step]').querySelector('.num');
      if (st.secs != null) { st.secs = Math.max(0, st.secs + 5 * b.dataset.d); st.reps = st.secs ? 1 : 0; num.textContent = st.secs + ' s'; }
      else num.textContent = st.reps = Math.max(0, st.reps + +b.dataset.d);
      return;
    }
    if (b.id === 'save') {
      const reps = d.sets.reduce((a, set) => a + set.stages.reduce((x, st) => x + st.reps, 0), 0);
      if (reps !== d.repTimes.length) {
        const secs = Math.max(60, activeSecs(d));
        d.repTimes = Array.from({ length: reps }, (_, i) => round((i + 1) * secs / reps, 1));
      }
      for (const [i, m] of pending) if (d.sets[i] && !d.sets[i].exId) { // the same set, not removed since
        const lib = await library(), ex = haveMove(lib, m) || await addMove(m), name = moveData(m).name;
        for (const set of d.sets) if (!set.exId && set.name === name) set.exId = ex.id; // its added rounds too
      }
      await saveEntry('session', d, { id: s.id, day, ts: s.ts }); close(); toast('Session updated'); window.goku.render(); }
    if (b.id === 'del' && await ask('Delete this session?', 'It will be removed from history and from your ghost.', [{ label: 'Delete', value: true, danger: true }])) {
      await deleteEntry(s.id); close(); window.goku.render();
    }
  }));
  draw();
}
