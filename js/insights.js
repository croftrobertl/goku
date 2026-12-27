// Numbers worked out from the log: streak, weekly recap, recovery map, records, progression.
// All of it is recomputed from entries each time, so nothing here can drift out of date.
import * as db from './db.js';
import { addDays, weekStart, daysBetween } from './time.js';
import { activityGroups } from './activity.js';

// A day with one move on its own counts as trained (2.44), unless the person marked it as a rest day: a stretch is fine on one.
export const trainedOn = all => { const rest = new Set(all.filter(e => e.type === 'rest').map(e => e.day));
  return new Set(all.filter(e => e.type === 'session' || e.type === 'activity' || (e.type === 'move' && !rest.has(e.day))).map(e => e.day)); };
const LOGGED = ['session', 'activity', 'checkin', 'gut', 'rest', 'food', 'weigh', 'move']; // 2.40 (review 61): a weigh-in counts as logging something; 2.44: so does one move on its own
export async function loggedEntries(p) {
  return (await db.byIndex('entries', 'profile', p.id)).filter(e => LOGGED.includes(e.type));
}

// ---------- Streak with Senzu saves ----------
// A day counts when anything is logged. Rest days count too, up to restPerWeek in each
// Sunday-to-Saturday week, so a streak can't run on rest alone. Every 7 days in a row
// earns a Senzu bean (up to 3). A missed day spends a bean instead of ending the streak.
// Rest logged before the cap arrived (1.4.1, week of Oct 25 2026) always counts, so updating never costs a streak.
const REST_CAP_FROM = '2026-10-25';
// restPerWeek: a number, or a function from a day to the number that applied then (2.40).
export function streak(all, today, restRule = 2) {
  const allow = typeof restRule === 'function' ? restRule : () => restRule, restPerWeek = allow(today);
  const days = new Set(all.filter(e => e.type !== 'rest').map(e => e.day));
  const rest = new Set(all.filter(e => e.type === 'rest' && !days.has(e.day)).map(e => e.day));
  const thisWeek = weekStart(today);
  const restUsed = [...rest].filter(d => d >= thisWeek && d <= today).length;
  const restLeft = Math.max(0, restPerWeek - restUsed);
  if (!days.size && !rest.size) return { days: 0, beans: 0, todayDone: false, saved: 0, savedDays: [], restLeft, restPerWeek, reached: {} };
  const first = [...days, ...rest].sort()[0];
  let run = 0, beans = 0, saved = 0, week = null, used = 0;
  const savedDays = []; // days a bean was spent (2.3: shown on the History calendar)
  const reached = {}; // the first day a run hit 7 and 30 days, for milestones
  for (let d = first; d <= today; d = addDays(d, 1)) {
    const ws = weekStart(d); if (ws !== week) { week = ws; used = 0; }
    const counts = days.has(d) || (rest.has(d) && (d < REST_CAP_FROM || used++ < allow(d)));
    if (counts) { run++; if (run % 7 === 0 && beans < 3) beans++; for (const n of [7, 30]) if (run === n) reached[n] ||= d; }
    else if (d === today) break; // today isn't over yet
    else if (run > 0 && beans > 0) { beans--; saved++; savedDays.push(d); }
    else run = 0;
  }
  const todayDone = days.has(today) || (rest.has(today) && (today < REST_CAP_FROM || restUsed <= restPerWeek));
  return { days: run, beans, todayDone, saved, savedDays, restLeft, restPerWeek, reached };
}

// ---------- Recovery ("Senzu map") ----------
export const GROUPS = [['push', 'Push', 'chest, shoulders, triceps'], ['pull', 'Pull', 'back, biceps'], ['legs', 'Legs', 'quads, hamstrings, glutes'],
  ['core', 'Core', 'abs, obliques'], ['power', 'Power', 'jumps, sprints']];
export function recovery(sessions, activities, today) {
  const last = {};
  const mark = (g, day) => { if (!last[g] || day > last[g]) last[g] = day; };
  for (const s of sessions) for (const set of s.data.sets || []) mark(set.slot, s.day);
  for (const a of activities) for (const g of activityGroups(a.data.kind)) mark(g, a.day);
  return GROUPS.map(([id, name, detail]) => ({ id, name, detail, days: last[id] ? daysBetween(last[id], today) : null }));
}

// ---------- Records ("Power level records") ----------
// Best reps in one set, per exercise and drop stage; and the heaviest load used for it.
// A timed hold (2.49, review 83) keeps its seconds next to reps: 1, so it is compared by time and never with an old count of holds.
export const scoreOf = st => st.secs != null ? st.secs : st.reps;
export const scoreKey = (exId, st) => exId + '|' + st.label + (st.secs != null ? '|s' : '');
export function records(sessions) {
  const best = {};
  for (const s of sessions) for (const set of s.data.sets || []) for (const st of set.stages || []) {
    const k = scoreKey(set.exId, st), n = scoreOf(st);
    const b = best[k] ||= { reps: 0, load: null, day: s.day, name: set.name, stage: st.label, ...(st.secs != null ? { timed: true } : {}) };
    if (n > b.reps) Object.assign(b, { reps: n, day: s.day });
    if (st.load && (!b.load || st.load > b.load)) b.load = st.load;
  }
  return best;
}
export const recordFor = (best, exId, label) => best[exId + '|' + label]?.reps || 0;

// Weight × reps history (2.8.2): each session's heaviest set for one exercise, by estimated one-rep best.
// Epley B. Poundage chart. In: Boyd Epley Workout. Lincoln, NE: Body Enterprises; 1985:86.
export const epley = (load, reps) => load * (1 + reps / 30);
export function liftHistory(sessions, exId) {
  const out = [];
  for (const s of sessions) {
    let best = null;
    for (const set of s.data.sets || []) if (set.exId === exId) for (const st of set.stages || [])
      if (st.load > 0 && st.reps > 0 && (!best || epley(st.load, st.reps) > best.e1)) best = { day: s.day, load: st.load, reps: st.reps, e1: epley(st.load, st.reps) };
    if (best) out.push(best);
  }
  return out;
}

// ---------- Auto-progression ----------
// Beating the ghost (more total reps than the session before) twice running at one gravity.
const total = s => s.data.sets.reduce((a, set) => a + set.stages.reduce((b, x) => b + x.reps, 0), 0);
export function progression(sessions, g) {
  const at = sessions.filter(s => s.data.gravity === g && !s.data.starter); // Starter Workouts have no ghost to beat (2.49)
  if (at.length < 3) return null;
  const [a, b, c] = at.slice(-3).map(total);
  return b > a && c > b ? { latest: at[at.length - 1], reps: [a, b, c] } : null;
}

// ---------- Weekly recap ----------
export function lastWeek(today) { const ws = weekStart(today); return [addDays(ws, -7), addDays(ws, -1)]; }
export function recapNumbers(all, from, to) {
  const inWeek = all.filter(e => e.day >= from && e.day <= to);
  const of = t => inWeek.filter(e => e.type === t);
  return {
    sessions: of('session'), activities: of('activity'), checkins: of('checkin'), gut: of('gut'), food: of('food'), rest: of('rest'),
    days: new Set(inWeek.map(e => e.day)).size,
  };
}

// ---------- Pattern finder ----------
// For each answer in How You Feel Today (2.14: every answer, not only bloating), which foods and
// supplements show up more often on that answer's bad days than on other answered days. Each needs
// 14 answered days and 3 bad ones. A pattern, never a cause. Where last night's sleep was answered on
// 3+ bad and 3+ other days, the average for each is shown too.
export const HIGH_BLOAT = 6;
const answered = k => g => g.data[k] != null;
const anyFeel = g => g.data.bloat != null || ['heartburn', 'cramps', 'gas', 'nausea', 'lowEnergy'].some(k => g.data[k] != null);
export const OUTCOMES = [
  { k: 'bloat', bad: 'high-bloating days', rule: `bloating ${HIGH_BLOAT} or more`, has: answered('bloat'), isBad: g => g.data.bloat >= HIGH_BLOAT },
  { k: 'energy', bad: 'low-energy days', rule: 'energy 1 or 2', has: answered('energy'), isBad: g => g.data.energy <= 2 },
  { k: 'soreness', bad: 'very sore days', rule: 'soreness 4 or 5', has: answered('soreness'), isBad: g => g.data.soreness >= 4 },
  { k: 'stress', bad: 'high-stress days', rule: 'stress 4 or 5', has: answered('stress'), isBad: g => g.data.stress >= 4 },
  { k: 'mood', bad: 'low-mood days', rule: 'mood 1 or 2', has: answered('mood'), isBad: g => g.data.mood <= 2 },
  ...[['heartburn', 'heartburn'], ['cramps', 'cramps'], ['gas', 'gas'], ['nausea', 'nausea']].map(([k, w]) =>
    ({ k, bad: `${w} days`, rule: `${w} marked`, has: anyFeel, isBad: g => g.data[k] === true })),
];
function patternFor(guts, o) {
  const days = guts.filter(o.has);
  const high = days.filter(o.isBad), other = days.filter(g => !o.isBad(g));
  if (days.length < 14 || high.length < 3 || !other.length) return { ...o, ready: false, days: days.length, high: high.length };
  const names = {}, itemsOf = g => new Set([...(g.data.foods || []), ...(g.data.supplements || [])].map(x => {
    const k = String(x).trim().toLowerCase(); names[k] ||= String(x).trim(); return k;
  }));
  const highSets = high.map(itemsOf), otherSets = other.map(itemsOf);
  // Kept: on 3+ bad days and at least 20 points more often than other days, strongest first.
  const rows = [...new Set(highSets.flatMap(s => [...s]))].map(k => {
    const h = highSets.filter(s => s.has(k)).length, o2 = otherSets.filter(s => s.has(k)).length;
    return { name: names[k], h, o: o2, hr: h / high.length, or: o2 / other.length };
  }).filter(r => r.h >= 3 && r.hr - r.or >= 0.2).sort((a, b) => (b.hr - b.or) - (a.hr - a.or) || b.h - a.h).slice(0, 5);
  const avg = l => l.reduce((a, g) => a + g.data.sleepH, 0) / l.length;
  const sh = high.filter(g => g.data.sleepH != null), so = other.filter(g => g.data.sleepH != null);
  const sleep = o.k !== 'sleepH' && sh.length >= 3 && so.length >= 3 ? { bad: avg(sh), other: avg(so) } : null;
  return { ...o, ready: true, days: days.length, high: high.length, other: other.length, rows, sleep };
}
export const feelPatterns = guts => OUTCOMES.map(o => patternFor(guts, o)).filter(r => r.days > 0);
export const gutPatterns = guts => patternFor(guts, OUTCOMES[0]);
