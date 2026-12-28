// Erica's routine (2.30, review 40): two whole-body workouts that take turns on the Starter plan. One set, then two,
// then one exercise at a time gets its next version. The exercises live in the library like any other.
import { planId, starterOn, starterSets, SRC, fullSet } from './plan.js';
import { moveById } from './moves.js';
import { moveFor, moveData, howBtn } from './movepicker.js';
import { VEST_SRC } from './gear.js';
import { saveEntry, saveProfile } from './state.js';
import { weight, weightUnit } from './units.js';
import { esc, sources } from './ui.js';
import { setsToday } from './steady.js';

// [move, stage to start on, amount shown, options]. each: one side is counted, then the other side is done.
// Amounts show the library's own weight when there is one.
// 2.45 (review 79): new moves. Seven each, on the floor or by a chair or wall.
const A = [['box-squat', 'higher chair', 'No weight'], ['wall-pushup', 'feet close', 'Hands on a wall'], ['one-arm-row', 'light', 'each side, one hand on a chair', { load: 5, each: true }],
  ['glute-bridge', 'two legs', 'Two legs'], ['db-squeeze-press', 'light', 'each hand', { load: 5 }], ['aw-side-leg-lift', 'no weight', 'Each side, to hip height', { each: true }], ['dead-bug', 'bent knees', 'Bent knees']];
const B = [['kb-deadlift', 'light', 'kettlebell, from thick books', { load: 15 }], ['db-floor-press', 'light', 'each hand', { load: 5 }], ['pil-dart', 'arms only', 'Arms only'],
  ['db-row', 'light', 'each hand', { load: 5 }], ['reverse-lunge', 'bodyweight', 'Each side, short step, holding a chair', { each: true }], ['shoulder-turn', 'no weight', 'Each side, no weight', { each: true }], ['bird-dog', 'standard', 'Each side', { each: true }]];
const LISTS = { A, B };
const PLAIN = { 'DB row': 'Bent-over dumbbell row', 'DB reverse lunge': 'Reverse lunge' }; // older library names, said as this workout does them
export const BEND = 'Keep a small bend in your elbows and knees.';
// After two sets, one step at a time, with no heavier dumbbells: they jump from 5 to 10 lb, too much to suggest for arms.
// [move, new stage, amount shown, how the offer reads, and for a swap, the exercise that takes its place and its options]
export const STEPS = [['aw-side-leg-lift', 'no weight', 'Each side, hold 2 seconds at the top', 'hold the side-lying leg lift for 2 seconds at the top'],
  ['box-squat', 'lower chair', 'Lower chair', 'use a lower chair for the chair squat'],
  ['reverse-lunge', 'bodyweight', 'Each side, short step', 'do the reverse lunge without the chair, with a short step'],
  ['dead-bug', 'straight legs', 'Straight legs', 'do the dead bug with straight legs'],
  ['wall-pushup', 'low surface', 'Hands on a sturdy chair seat', 'do push-ups with your hands on a sturdy chair seat instead of the wall', 'incline-pushup'],
  ['pil-dart', 'light', 'each hand', 'press light dumbbells overhead in place of the dart', 'db-shoulder-press', { load: 5 }],
  ['shoulder-turn', 'light', 'one dumbbell, arms stop beside your ears', 'do the floor pullover in place of the shoulder turn', 'db-floor-pullover', { load: 5 }]];
const stepsTaken = p => Math.min(STEPS.length, Math.max(0, Math.round(p.plan?.step || 0)));
export const MAX_SETS = 2;

export const routineOn = p => p?.who === 'erica' && starterOn(p) && planId(p) === 'starter';
export const routineSets = p => Math.min(MAX_SETS, starterSets(p));
export const routineDays = p => parseInt(p.about?.days, 10) || 3;
// Profiles made before 2.30 switch to the routine once. What someone changes afterward stays changed.
export function addRoutine(p) {
  if (p?.who !== 'erica' || p.kind !== 'engine' || p.settings?.routine) return false;
  p.plan = { id: 'starter', sets: 1, ...(p.plan?.hold ? { hold: true } : {}) };
  p.settings.routine = true;
  return true;
}

const find = (lib, id) => lib.find(e => moveFor(e.data)?.id === id);
// Adds what the library lacks, once; an exercise deleted later stays deleted. Fixed ids, so two phones add the same ones.
// 2.45: routineSix adds review 79's moves once to a library stocked before them.
const put = async (p, out, [id, stage, o = {}]) => {
  const have = find(out, id), st = have?.data.stages.find(s => s.label === stage);
  if (have) { if (o.load && st && !st.load) { st.load = o.load; await saveEntry('exercise', have.data, { id: have.id, day: have.day, ts: have.ts }); } return; }
  const data = moveData(moveById(id));
  if (o.load) data.stages = data.stages.map(s => s.label === stage ? { ...s, load: o.load } : s);
  out.push(await saveEntry('exercise', data, { id: `routine-${p.id}-${id}`, day: '1970-01-01' }));
};
const NEW = ['wall-pushup', 'one-arm-row', 'pil-dart', 'reverse-lunge', 'shoulder-turn'];
async function stock(p, lib) {
  if (p.settings.routineLib && p.settings.routineSix) return lib;
  const out = [...lib];
  for (const [id, stage, , o] of [...A, ...B].filter(x => !p.settings.routineLib || NEW.includes(x[0]) || (!p.settings.routineChest && x[0] === 'db-squeeze-press'))) await put(p, out, [id, stage, o]);
  p.settings.routineLib = true; p.settings.routineChest = true; p.settings.routineSix = true;
  await saveProfile(p);
  return out;
}

let shown = null; // the workout picked with the A and B buttons; cleared once a workout starts
export const showRoutine = k => { shown = k; };
const done = sessions => sessions.filter(s => s.data.starter && s.data.routine);
export const nextUp = sessions => done(sessions).at(-1)?.data.routine === 'A' ? 'B' : 'A';
export const routineShown = sessions => shown || nextUp(sessions);

// The workout as circuit entries: copies with the one stage to do, and the amount to show.
export async function routineCircuit(p, lib, key) {
  const all = await stock(p, lib), taken = STEPS.slice(0, stepsTaken(p));
  // A step that swaps in another exercise adds it to the library when she takes it, unless it is there already.
  for (const s of taken) if (s[4] && !find(all, s[4])) await put(p, all, [s[4], s[1], s[5]]);
  return LISTS[key].map(([id, stage, amount, o = {}]) => {
    const step = taken.find(s => s[0] === id), e = find(all, step?.[4] || id); if (!e) return null;
    const own = step?.[4] ? step[5] || {} : o, st = e.data.stages.find(s => s.label === (step?.[1] || stage)) || e.data.stages.at(-1) || { label: '', load: null };
    return { ...e, data: { ...e.data, name: PLAIN[e.data.name] || e.data.name, stages: [st] }, amount: step?.[2] || amount, weighted: !!own.load, each: !!own.each };
  }).filter(Boolean);
}
export const amountText = (x, load, p) => !x.weighted ? x.amount + (load ? `, ${weight(load, p)} ${weightUnit(p)}` : '')
  : load ? `${weight(load, p)} ${weightUnit(p)} ${x.amount}` : 'No weight';

// A swapped-in move someone already had, saved without a weight, gets its starting weight once, when the step is taken.
export async function fillStep(p, lib) { const s = STEPS[stepsTaken(p) - 1]; if (s?.[4]) await put(p, [...lib], [s[4], s[1], s[5]]); }

// Twelve on every exercise, at the current sets and step, in A and then B (or B and then A): ready for the next step.
export function routineReady(p, sessions) {
  const last = done(sessions).filter(s => s.ts > (p.plan?.stepAt || 0)).slice(-2), sets = routineSets(p);
  return last.length === 2 && last[0].data.routine !== last[1].data.routine
    && last.every(s => s.data.sets.length >= LISTS[s.data.routine].length * sets && s.data.sets.every(x => fullSet(x.stages[0])));
}
// One step: a second set, then the next harder version. Returns the toast, or null when there is none left.
export function routineStep(p) {
  if (routineSets(p) < MAX_SETS) { p.plan = { ...p.plan, sets: routineSets(p) + 1, stepAt: Date.now() }; return `${routineSets(p)} sets from now on`; }
  const s = STEPS[stepsTaken(p)]; if (!s) return null;
  p.plan = { ...p.plan, step: stepsTaken(p) + 1, stepAt: Date.now() };
  return s[4] ? `${moveById(s[4]).name} from now on` : `${moveById(s[0]).name}: ${s[2].replace(/^Each side, /, '').toLowerCase()} from now on`;
}
// The vest is 12 lb and Harvard's limit is 10% of body weight, so a known weight under 120 lb gets a plain walk.
const walkLine = p => p.about?.weightLb && p.about.weightLb < 120
  ? 'Once a week, on a day off: a 15-minute walk. The 12 lb vest is more than 10% of your body weight, the most Harvard Health advises.'
  : 'Once a week, on a day off: a 15-minute vest walk if 120 lb or more (Harvard Health: no more than 10% of body weight). Henry Ford Health starts at 3% or less; a plain walk is fine too.';

export function routineCard(p, circuit, sessions, weekCount, key) {
  const sets = routineSets(p), shownSets = setsToday(p, sets), days = routineDays(p), step = STEPS[stepsTaken(p)], ready = routineReady(p, sessions) && (sets < MAX_SETS || step);
  return `<section class="card chamber"><p class="lbl">Today's workout</p><h1>${esc(p.name)}'s workout</h1>
    <div class="seg" role="group" aria-label="Workout" style="margin-top:10px">${['A', 'B'].map(k => `<button data-routine="${k}" aria-pressed="${k === key}">Workout ${k}</button>`).join('')}</div>
    <p class="sub" style="text-align:center;margin-top:8px">${shownSets} set${shownSets === 1 ? '' : 's'} of 8 to 12 reps · ${circuit.length} move${circuit.length === 1 ? '' : 's'} · no timer</p>
    <p class="sub" style="text-align:center">Warm up first: walk for 5 to 10 minutes. ${BEND}</p>
    ${circuit.length ? '<button class="cta" id="startStarter" style="margin-top:12px">Start workout</button>' : ''}
    <div style="margin-top:14px">${circuit.map(e => `<div class="row" style="padding:7px 0;border-top:1px solid var(--line);text-align:left"><b style="font-weight:650">${esc(e.data.name)}</b><span class="sub" style="text-align:right">${esc(amountText(e, e.data.stages[0].load, p))}</span></div>`).join('')}</div>
    ${circuit.length ? '<p class="shufline"><button class="link" id="howToday">See How to Do Each Move</button></p>' : ''}
    <p class="sub" style="text-align:center">This week: <b class="num">${weekCount}</b> of ${days} workout${days === 1 ? '' : 's'}${weekCount >= days ? ' · goal met' : ''}</p>
    ${ready ? `<div class="ghost">You reached 12 on every move in both workouts. ${sets < MAX_SETS ? `Ready for ${sets + 1} sets?` : `Ready for one step up: ${esc(step[3])}?`}
      <button class="cta2" id="moreSets" style="width:100%;margin-top:8px">${sets < MAX_SETS ? `Yes, ${sets + 1} sets` : 'Yes, step up'}</button></div>` : ''}
    <div class="row" style="margin-top:12px;text-align:left"><span class="note" style="margin:0">${walkLine(p)}</span>${howBtn('vest-walk', 'Weighted vest walk')}</div>
    ${sources([SRC.cdcCounts, SRC.cdcAdults, SRC.harvard7, ...VEST_SRC])}</section>`;
}
