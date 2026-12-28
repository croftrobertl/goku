// One move on its own (2.44, review 72): Start on a move's page. Count reps with a tap, or time a hold, and Finish logs it.
// It is saved as a "move" entry: it keeps the streak and shows in History, and never counts as a whole workout.
import { S, profile, entries, saveEntry, deleteEntry, today } from './state.js';
import { kidOn } from './kid.js';
import * as db from './db.js';
import { esc, overlay, ask, toast, guard, beep, unlockAudio, keepAwake, announce, titleCase } from './ui.js';
import { dropWord, popout } from './compact.js';
import { prettyDay, dayKey } from './time.js';
import { weight, weightUnit } from './units.js';
import { moveById, CARE, kindOf } from './moves.js';
import { artOf } from './muscles.js';
import { stepLoad } from './engine.js';
import { BREATH, breathsOf, breathCount, breathing, drawCircle, CIRCLE } from './breath.js';
import { steadyNote, steadyMark } from './steady.js';

const KEY = () => 'moverun:' + profile().id;
const STALE_MS = 3 * 3600000; // an older unfinished one is saved as it was instead of reopening
const READY = 3; // seconds to get into position before a hold is timed
const LOADED = ['db', 'kb', 'bb', 'ball', 'ankle', 'vest', 'machine', 'cable', 'sled'];

export const moveLogs = async id => (await entries('move')).filter(e => e.data.moveId === id);
// "30 seconds each side" → 30, "3 minutes" → 180; a version without a time ("knees bent") has no target.
export const goalOf = label => { const m = /(\d+)\s*(second|minute)/.exec(label || ''); return m ? +m[1] * (m[2] === 'minute' ? 60 : 1) : 0; };
// What to hold for: the version's own time or breaths, else the amount on the move's page ("Hold 20 to 30 seconds" is 20).
const perDose = t => { const m = /(\d+)(?:\s*to\s*\d+)?\s*-?(second|minute)/.exec(t || ''); return m ? +m[1] * (m[2] === 'minute' ? 60 : 1) : 0; };
export const breathsFor = (m, stage) => breathing(m.id) || goalOf(stage) ? 0 : breathsOf(stage) || (perDose(m.dose) ? 0 : breathsOf(m.dose));
export const goalFor = (m, stage) => goalOf(stage) || breathsFor(m, stage) * BREATH || perDose(m.dose);
export const secs = n => n < 60 ? `${n} s` : `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const amount = (d, s, p) => (d.mode === 'hold' ? secs(s.n) : `${s.n} rep${s.n === 1 ? '' : 's'}`) + (s.load ? ` at ${weight(s.load, p)} ${weightUnit(p)}` : '');
// The last time in one sentence, for Do It Again on Moves (2.51).
export function saidSets(d, p) {
  const best = d.sets.reduce((a, s) => s.n > a.n ? s : a), many = d.sets.length, m = Math.floor(best.n / 60), r = best.n % 60, say = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const held = [m && say(m, 'minute'), (r || !m) && say(r, 'second')].filter(Boolean).join(' '), load = best.load ? ` with ${weight(best.load, p)} ${weightUnit(p)}` : '';
  return d.mode === 'hold' ? (many > 1 ? `You held it ${many} times, up to ${held}${load}.` : `You held it ${held}${load}.`) : many > 1 ? `You did ${many} sets, up to ${best.n}${load}.` : `You did ${best.n}${load}.`;
}
export const setsText = (d, p) => d.sets.map(s => amount(d, s, p)).join(', ');

// Their last 7 times as bars, once they have done a move 3 times (2.45, review 77). One bar is the best set of that time.
function bars(logs, stage, mode) {
  const v = logs.map(l => Math.max(0, ...l.data.sets.filter(s => s.stage === stage).map(s => s.n))).filter(Boolean); if (v.length < 3) return '';
  const list = v.slice(-7), top = Math.max(...list), what = mode === 'hold' ? 'holds, in seconds' : 'times, best set';
  return `<div class="mbars" role="img" aria-label="Your last ${list.length} ${what}: ${list.join(', ')}">${list.map((n, i) => `<span${i === list.length - 1 ? ' class="now"' : ''}>${n}<i style="height:${Math.max(4, Math.round(n / top * 64))}px"></i></span>`).join('')}</div>
    <p class="sub" style="text-align:center">Your last ${list.length} ${what}.</p>`;
}
// "Last time" and "Best" for the move page. A best is compared within one version, the one used last.
export function moveNumbers(logs, p) {
  const last = logs.at(-1); if (!last?.data.sets.length) return '';
  const mode = last.data.mode, stage = last.data.sets.at(-1).stage; logs = logs.filter(l => l.data.mode === mode); // a move that changed from reps to time starts over
  const best = Math.max(...logs.flatMap(l => l.data.sets.filter(s => s.stage === stage).map(s => s.n)));
  return `<p class="sub mynums" data-raw>Last time, ${prettyDay(last.day)}: ${esc(setsText(last.data, p))}.<br>Best${stage ? ` (${esc(stage)})` : ''}: ${last.data.mode === 'hold' ? secs(best) : `${best} rep${best === 1 ? '' : 's'}`}.</p>${bars(logs, stage, mode)}`;
}

// History rows, each with Delete.
export const moveRows = (list, inDay, p) => list.map(e => `<li><span><span data-raw>${inDay ? '' : prettyDay(e.day) + ' · '}${esc(e.data.name)}</span><br><span class="chain" data-raw>${esc(setsText(e.data, p))}</span></span>
  <button class="cta2" data-mvdel="${esc(e.id)}" aria-label="Delete ${esc(e.data.name)} from ${prettyDay(e.day)}">Delete</button></li>`).join('');
export async function deleteMove(id) {
  if (!await ask('Delete this move?', 'Its sets are removed from History and from your best.', [{ label: 'Delete', value: true, danger: true }])) return false;
  await deleteEntry(id); window.goku.render(); return true;
}

async function store(run) {
  for (const { pid, sets } of peopleIn(run)) { // two people took turns: each one's sets go to their own profile
    const p = S.profiles.find(x => x.id === pid); if (!p || !sets.length) continue;
    // one fixed id for each run, so finishing it twice can't log it twice
    await saveEntry('move', { moveId: run.moveId, name: run.name, mode: run.mode, sets }, { p, id: `move-${p.id}-${run.startedAt}`, ts: run.startedAt, day: dayKey(run.startedAt, p.dayEndsAt, p.tz) });
  }
}
// ---------- Take turns (2.49, review 83) ----------
// run.sets, stage and load belong to the person whose turn it is (run.pid). run.mate holds the same for the one who rests.
const peopleIn = run => [{ pid: run.pid || profile().id, sets: run.sets }, ...(run.mate ? [{ pid: run.mate.pid, sets: run.mate.sets }] : [])];
const nameOf = pid => S.profiles.find(x => x.id === pid)?.name || '';
const logged = run => peopleIn(run).some(x => x.sets.length);
const swapTurn = run => { const { pid, sets, stage, load } = run.mate; Object.assign(run.mate, { pid: run.pid, sets: run.sets, stage: run.stage, load: run.load }); Object.assign(run, { pid, sets, stage, load, n: 0 }); };
const allText = (run, d = profile()) => run.mate?.sets.length || (run.mate && run.pid !== d.id) ? peopleIn(run).filter(x => x.sets.length).map(x => `${nameOf(x.pid)}: ${setsText({ ...run, sets: x.sets }, d)}`).join('. ') : setsText(run, d);
const withCurrent = run => run.n > 0 ? { ...run, sets: [...run.sets, { n: run.n, stage: run.stage, load: run.load }], n: 0 } : run;

export async function startMove(id) {
  const m = moveById(id); if (!m || window.goku.busy || document.getElementById('moverun')) return;
  window.goku.busy = true; // taken before the first wait, so a double tap opens one
  try {
    unlockAudio();
    const last = (await moveLogs(id)).at(-1)?.data.sets.at(-1), mine = await ownExercise(id);
    const list = versions(m, mine), stage = list.includes(last?.stage) ? last.stage : list.at(-1); // the version used last, else the easiest
    const run = { moveId: id, name: m.name, mode: m.mode, startedAt: Date.now(), stage, load: loadFor(mine, stage) ?? (last?.stage === stage ? last.load : null) ?? null, sets: [], n: 0, pid: profile().id };
    await db.setMeta(KEY(), run);
    openMove(run, m, mine, await careRead(id));
  } catch (e) { window.goku.busy = false; throw e; }
}

// Called when a profile opens: an unfinished move comes back with its sets. A hold that was being timed is dropped,
// because the clock can't know when you came down.
export async function resumeMove() {
  const run = await db.getMeta(KEY()); if (!run || window.goku.busy || document.getElementById('moverun')) return;
  const m = moveById(run.moveId);
  if (!m || Date.now() - run.startedAt > STALE_MS) { await store(withCurrent(run)); await db.setMeta(KEY(), null); return; }
  if (!logged(run) && !run.n) { await db.setMeta(KEY(), null); return; }
  run.pid ||= profile().id;
  window.goku.busy = true;
  try { openMove(run, m, await ownExercise(run.moveId), await careRead(run.moveId)); } catch (e) { window.goku.busy = false; throw e; }
}

const ownExercise = async id => { const { ownFor } = await import('./movepicker.js'); return ownFor(await entries('exercise'), id); };
// Their own versions when they have the move (they may have renamed them), else the built-in ones.
const versions = (m, mine) => { const own = mine?.data.stages.map(s => s.label).filter(Boolean); return own?.length ? own : m.chain; };
const loadFor = (ex, stage) => ex?.data.stages.find(s => s.label === stage)?.load ?? null;

// A safety note is open the first time and folded after it has been read once (2.45).
const CARE_KEY = () => 'careread:' + profile().id;
const careRead = async id => ((await db.getMeta(CARE_KEY())) || []).includes(id);

function openMove(run, m, mine, read = false) {
  const p = profile(), hold = run.mode === 'hold', art = artOf(m.id), listOf = () => run.pid === p.id ? versions(m, mine) : m.chain, list = listOf(), others = S.profiles.filter(x => x.id !== p.id && !kidOn(x)), loaded = LOADED.includes(m.equip) || !!run.load, circle = breathing(m.id), opened = Date.now(), steady = steadyNote(p, m.id);
  keepAwake(true);
  let left = false, phase = 'idle', from = 0, beeped = false, closed = false, saving = Promise.resolve(); // idle, ready (getting set), on (timing)
  const { el, close } = overlay(`<div class="row"><button class="cta2" id="mx" data-close>Close</button><button class="cta2" id="mdone">Finish</button></div>
    <div class="scroll mrun"><h1 data-raw>${esc(m.name)}</h1>
      ${others.length || run.mate ? `<p class="mturns">${dropWord('id="mturn"', 'Take Turns', 'Take turns with someone')}</p>` : ''}
      ${steady ? `<p class="scue" data-raw>${steadyMark(p, m.id) ? '<b>Ask first:</b> ' : ''}${esc(steady)}</p>` : ''}
      ${CARE[m.id] ? `<details class="care"${read ? '' : ' open'}><summary><b>Safety</b></summary><p>${esc(CARE[m.id])}</p></details>` : ''}
      ${art ? `<div class="mrunpic${art.one ? ' one' : ''}" aria-hidden="true">${art.one ? '' : `<img src="${art.start}" alt="">`}<img src="${art.end}" alt=""></div>` : ''}
      ${list.length > 1 ? `<p class="mverline">${dropWord('id="mver"', titleCase(run.stage), 'Version: ' + run.stage)}</p>` : ''}
      ${loaded ? `<div class="wrow" role="group" aria-label="Weight"><button class="cta2" id="mwd" aria-label="Less weight">−</button><b class="num" id="mwv"></b><button class="cta2" id="mwu" aria-label="More weight">+</button></div>` : ''}
      <button class="tap mtap${circle ? ' breathe' : ''}" id="mtap"><span>${circle ? CIRCLE : ''}<span class="reps num" id="mn" aria-live="polite">0</span><span class="sub" id="mhint" data-raw></span></span></button>
      <p class="sub" id="msets" role="status" style="text-align:center" data-raw></p></div>
    <div class="row runfoot"><button class="cta2" id="mless">−${hold ? '5 s' : '1'}</button><button class="cta" id="mset" data-raw>Set Done</button></div>`, { label: m.name, id: 'moverun' });
  const $ = s => el.querySelector(s);
  const save = () => { const snap = structuredClone(run); saving = saving.then(() => db.setMeta(KEY(), snap)).catch(() => toast("Couldn't save your last set. Keep the app open and tap Finish.")); return saving; };
  const put = (s, v) => { const n = $(s); if (n && n.textContent !== v) n.textContent = v; };
  const passed = () => Math.floor((Date.now() - from) / 1000);
  function draw() {
    const goal = hold ? goalFor(m, run.stage) : 0, breaths = hold ? breathsFor(m, run.stage) : 0, aim = breaths ? `${breaths} slow breath${breaths === 1 ? '' : 's'}` : secs(goal);
    let big = hold ? secs(run.n) : String(run.n), hint;
    if (phase === 'ready') { big = String(Math.max(1, READY - passed())); hint = 'Get into position.'; }
    else if (phase === 'on') { big = secs(passed()); const b = breathCount(passed());
      hint = breaths ? b.n <= breaths ? `Breath ${b.n} of ${breaths}. ${b.word}.` : `That was ${breaths} breaths. Tap when you stop.` : goal ? `Goal: ${aim}. Tap when you stop.` : 'Tap when you stop.'; }
    else if (left) hint = 'The timer stopped when you left the app. Tap to start again.';
    else if (hold) hint = run.n ? 'Tap Set Done, or tap here to time it again.' : `Tap to start the timer.${goal ? ` Goal: ${aim}.` : ''}`;
    else hint = run.n ? '' : 'Tap anywhere here to count.';
    const duo = run.mate && !run.mate.off, mate = duo ? nameOf(run.mate.pid) : '';
    if (duo && run.n && phase === 'idle') hint = `Tap Done and hand the phone to ${mate}.`;
    if ($('#mturn')) { const say = duo ? `${nameOf(run.pid)}, set ${run.sets.length + 1}. ${mate} is resting.` : 'Take Turns'; put('#mturn [data-raw]', say); $('#mturn').setAttribute('aria-label', duo ? `${say} Change it` : 'Take turns with someone'); $('#mturn').disabled = phase !== 'idle'; $('#mturn').classList.toggle('duo', !!duo); }
    put('#mset', duo ? `Done. ${mate}${/s$/i.test(mate) ? '’' : '’s'} Turn` : 'Set Done');
    put('#mn', big); put('#mhint', hint);
    $('#mn').setAttribute('aria-live', phase === 'idle' ? 'polite' : 'off');
    $('#mtap').setAttribute('aria-label', hold ? (phase === 'idle' ? 'Start the timer' : 'Stop the timer') : `Add one rep. ${run.n} so far`);
    put('#msets', run.sets.length ? run.sets.map((s, i) => `Set ${i + 1}: ${amount(run, s, p)}`).join(' · ') : '');
    if (loaded) { put('#mwv', run.load ? `${weight(run.load, p)} ${weightUnit(p)}` : 'No weight'); $('#mwd').disabled = !run.load; }
    if ($('#mver')) { put('#mver [data-raw]', titleCase(run.stage)); $('#mver').setAttribute('aria-label', 'Version: ' + run.stage); $('#mver').disabled = phase !== 'idle'; }
    $('#mless').disabled = !run.n || phase !== 'idle'; $('#mset').disabled = !run.n || phase !== 'idle';
  }
  const tick = setInterval(() => {
    if (phase === 'ready' && passed() >= READY) { phase = 'on'; from = Date.now(); beeped = false; beep(988, 160, 1); announce('Go'); }
    const goal = phase === 'on' ? goalFor(m, run.stage) : 0;
    if (goal && !beeped && passed() >= goal) { beeped = true; beep(1320, 160, 2); announce('Goal reached'); }
    if (phase !== 'idle') draw();
    // Breathing moves counted in rounds have the circle running the whole time; timed ones start it with the clock.
    if (circle) drawCircle(el, m.id, ((Date.now() - (hold ? from : opened)) / 1000), { stage: run.stage, still: hold && phase !== 'on' });
  }, 200);
  // 2.49 (review 83): leaving the app ends a timed hold without saving a time, because nobody can tell when they came down.
  // Cardio keeps counting, since a walk goes on with the phone in a pocket.
  const onHide = () => { if (document.visibilityState !== 'hidden' || phase === 'idle' || kindOf(m) === 'cardio') return; phase = 'idle'; run.n = 0; left = true; save(); draw(); };
  document.addEventListener('visibilitychange', onHide);
  async function end(keep) {
    if (closed) return; closed = true; clearInterval(tick); document.removeEventListener('visibilitychange', onHide); await saving;
    const done = withCurrent(run);
    try { if (keep) await store(done); await db.setMeta(KEY(), null); }
    finally { keepAwake(false); window.goku.busy = false; close(); window.goku.render(); window.goku.idle?.(); }
    if (CARE[m.id] && !read) await db.setMeta('careread:' + p.id, [...((await db.getMeta('careread:' + p.id)) || []), m.id]);
    if (keep && logged(done)) toast(`Saved: ${done.name}, ${allText(done, p)}`, 4000);
    document.querySelectorAll('.movepage').forEach(o => o.dispatchEvent(new Event('moved'))); // the page behind shows the new numbers
  }
  const stopHold = () => { if (phase === 'on') run.n = Math.min(36000, passed()); phase = 'idle'; save(); };
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b || closed) return;
    unlockAudio();
    if (b.id === 'mx') {
      if (phase !== 'idle') stopHold();
      if (!logged(run) && !run.n) return end(false);
      draw();
      const r = await ask('Save this move?', esc(allText(withCurrent(run), p)), [{ label: 'Save it', value: 'save' }, { label: "Don't save", value: 'drop' }]);
      return r === 'save' ? end(true) : r === 'drop' ? end(false) : undefined;
    }
    if (b.id === 'mdone') { if (phase !== 'idle') stopHold(); return end(true); }
    if (b.id !== 'mless') left = false;
    if (b.id === 'mtap') {
      if (!hold) run.n = Math.min(36000, run.n + 1);
      else if (phase === 'idle') { run.n = 0; phase = 'ready'; from = Date.now(); }
      else stopHold();
      b.classList.add('bump'); setTimeout(() => b.classList.remove('bump'), 120);
    }
    if (b.id === 'mless') run.n = Math.max(0, run.n - (hold ? 5 : 1));
    if (b.id === 'mset' && run.n) { if (run.sets.length >= 49) return toast('That is 49 sets. Tap Finish to save them.'); run.sets.push({ n: run.n, stage: run.stage, load: run.load }); announce(`Set ${run.sets.length} saved`); run.n = 0;
      if (run.mate && !run.mate.off) { swapTurn(run); announce(`${nameOf(run.pid)}, your turn`); } }
    if (b.id === 'mturn') { const duo = run.mate && !run.mate.off, first = run.pid === p.id;
      const opts = duo ? [['skip', `Skip ${nameOf(run.pid)}’s Turn`], ['solo', 'Stop Taking Turns']] : (run.mate?.sets.length ? others.filter(x => x.id === run.mate.pid) : others).map(x => [x.id, `With ${x.name}`]);
      return popout(b, opts, null, v => { if (phase !== 'idle') return;
        if (v === 'skip') swapTurn(run);
        else if (v === 'solo') { if (!first) swapTurn(run); if (run.mate.sets.length) run.mate.off = true; else delete run.mate; }
        else if (run.mate?.pid === v) delete run.mate.off;
        else run.mate = { pid: v, sets: [], stage: m.chain.at(-1), load: null };
        save(); draw(); }, { label: duo ? 'Taking turns' : 'Take turns', width: 230 }); }
    if (b.id === 'mver') return popout(b, listOf().map(c => [c, titleCase(c)]), run.stage, v => { if (v === run.stage || phase !== 'idle') return; run.stage = v; run.load = run.pid === p.id ? loadFor(mine, v) : run.load; save(); draw(); }, { label: 'Version', width: 240 }); // one line in place of a pile of buttons (2.49, review 83)
    if (b.id === 'mwu' || b.id === 'mwd') {
      run.load = stepLoad({ name: m.name, moveId: m.id }, run.load, b.id === 'mwu', p);
      // The weight belongs to the person: a move of theirs keeps it for next time and for circuits.
      // Read again first, so a change from another phone isn't overwritten; a deleted one stays deleted.
      const now = mine && run.pid === p.id && (await entries('exercise')).find(e => e.id === mine.id), own = now?.data.stages.find(s => s.label === run.stage);
      if (own) { own.load = run.load; mine = now; await saveEntry('exercise', now.data, { id: now.id, day: now.day, ts: now.ts }); }
    }
    save(); draw();
  }));
  draw();
}
