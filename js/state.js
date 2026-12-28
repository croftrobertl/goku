// App state: the list of profiles and which one is open.
import { ACTIVITIES } from './activity.js';
import * as db from './db.js';
import { dayKey, zoneOf } from './time.js';
import { joins, stampDay } from './daymerge.js';
import { changedParts, partOf, setPart, joinProfile } from './profmerge.js';

export const KINDS = {
  engine: { label: 'Strength and conditioning', theme: 'Gravity chamber', accent: '#5ea4ff', initial: 'D' },
  perf: { label: 'Gymnastics and vaulting', theme: 'Performance', accent: '#b18cff', initial: 'P' },
};

// [key, name, description, soon?]. "soon" modules are listed as coming, never as dead toggles.
export const MODULES = {
  engine: [
    ['nutrition', 'Nutrition', 'Log meals from over 125,000 foods and 36 restaurant chains with calories, protein, carbs and fat. Barcode scanning and saved meals.'],
    ['gut', 'Symptom check-ins', 'A 20-second daily check-in in Nutrition (energy, sleep, soreness, stress and mood) plus stomach questions, with a pattern finder for what lines up with bad days.'],
    ['hypertrophy', 'Hard sets on the body map', 'Tap a muscle to see its hard sets this week.'],
    ['shuffle', 'Shuffle', 'A fresh circuit from your moves on demand.'],
    ['soccer', 'Soccer engine pack', 'Adds explosive-power and joint-armor exercises to circuits.'],
    ['fuel', 'Fuel ranges', 'Protein and carbohydrate ranges for your weight and training, with sources.'],
    ['weight', 'Weight trend', 'Log weigh-ins and see a smoothed trend line. A weight goal can track itself.'],
    ['skills', 'Playset skill unlocks', 'Bodyweight skill ladders.', true],
  ],
  perf: [
    ['nutrition', 'Nutrition', 'Log meals from over 125,000 foods and 36 restaurant chains with calories, protein, carbs and fat. Barcode scanning and saved meals.'],
    ['gut', 'Symptom check-ins', 'Bloating, heartburn, cramps, gas, nausea and low energy in Nutrition, with a pattern finder for foods that line up with bad days.'],
    ['care', 'Red flags and care checks', 'Health questions in the check-in, and a reminder to talk to a parent, coach or doctor when something needs attention.'],
    ['fuel', 'Fuel ranges and tips', 'Protein and carbohydrate ranges for each training day, with sources, plus snack and water tips.'],
    ['skills', 'Skill tree', 'Each skill climbs Learning, With spot, Solo and Competition-ready, with dates.'],
    ['strength', 'Strength for skills', 'Hollow holds, handstand holds and coach circuits.', true],
    ['vaulting', 'Vaulting practice', 'Compulsory moves on horse or barrel.', true],
    ['growth', 'Growth-aware recovery', 'Monthly height; flags growth spurts.', true],
    ['coach', 'Coach summary', 'A weekly summary you choose to share.', true],
  ],
};

// Custom profiles (1.7) are built from these answers on top of one of the two presets:
// guided workouts use the strength engine, logged practices use the performance engine.
export const SPORTS = [['strength', 'Strength or gym'], ['run', 'Running'], ['soccer', 'Soccer'], ['swim', 'Swimming'], ['bike', 'Cycling'],
  ['dance', 'Dance'], ['martial', 'Martial arts'], ['gymnastics', 'Gymnastics'], ['team', 'Team sport'], ['yoga', 'Yoga or flexibility'],
  ['fitness', 'General fitness'], ['other', 'Something else']];
export const STYLES = [['guided', 'Guided workouts', 'Follow timed circuits on your phone, with rest timers and a ghost to race.'],
  ['sessions', 'Log my practices', "Log what you did and how hard it was, check in on how you feel, and plan your week."],
  ['both', 'Both', 'Guided circuits, plus logging your other sports and practices.']];
const sportName = id => SPORTS.find(s => s[0] === id)?.[1] || ACTIVITIES.find(a => a[0] === id)?.[1]; // 2.18: setup's sport search offers every sport Log Activity knows
const join = list => list.length > 2 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list.join(' and ');
export const kindLabel = p => p.custom?.sports?.length ? join(p.custom.sports.slice(0, 3).map(sportName).filter(Boolean).map((n, i) => i ? n.toLowerCase() : n)) + (p.custom.sports.length > 3 ? ' and more' : '')
  : p.custom ? 'Custom' : KINDS[p.kind].label;
// The two session types a practice-log profile tracks: [first, second or null].
export function sessionNames(p) {
  if (!p.custom) return ['Gymnastics', 'Vaulting'];
  const named = (p.custom.sports || []).filter(s => !['strength', 'fitness', 'other'].includes(s)).map(sportName);
  return named.length ? [named[0], named[1] || null] : ['Training', null];
}
// Starting features for a Custom profile from its sports.
export function presetModules(kind, sports) {
  const has = (...ids) => ids.some(id => sports.includes(id));
  return kind === 'engine'
    ? { nutrition: true, gut: false, hypertrophy: has('strength', 'fitness'), shuffle: true, soccer: has('soccer', 'team'), fuel: true }
    : { nutrition: true, gut: false, care: true, fuel: true, skills: has('gymnastics', 'dance', 'martial', 'yoga') };
}

export const liveModules = kind => MODULES[kind].filter(m => !m[3]);
export const soonModules = kind => MODULES[kind].filter(m => m[3]);
export const on = (p, key) => p.modules[key] !== false;

export const S = { profiles: [], current: null };

// Rest days that count each week: the days you don't plan to train (at least 1; 2 with no plan).
export function restNow(p) {
  if (p.kind === 'engine') return p.about?.days ? Math.max(1, 7 - +p.about.days) : 2;
  const plan = p.settings?.weekPlan || [], off = plan.filter(d => d.gym + d.vault === 0).length;
  return !plan.length || off === 7 ? 2 : Math.max(1, off);
}
// 2.40 (review 61): when that number changes, the day it changed is kept, so past weeks keep the rule they were earned
// under and the streak doesn't jump. p.restLog = [{ from: first day, n }], starting with from ''.
function noteRest(p) {
  const n = restNow(p), log = p.restLog?.length ? p.restLog : (p.restLog = [{ from: '', n }]), last = log.at(-1);
  if (last.n === n) return;
  const t = today(p);
  if (last.from !== t) log.push({ from: t, n }); else if (log.at(-2)?.n === n) log.pop(); else last.n = n;
}
export function restAllowance(p) {
  const t = today(p), log = p.restLog || [];
  return day => day >= t ? restNow(p) : log.findLast(x => x.from <= day)?.n ?? restNow(p);
}

export async function loadProfiles() {
  S.profiles = (await db.all('profiles')).sort((a, b) => a.createdAt - b.createdAt);
  // Symptom check-ins (1.9) start off for practice-log profiles made before they existed.
  for (const p of S.profiles) if (p.kind === 'perf' && p.modules && !('gut' in p.modules)) { p.modules.gut = false; await db.put('profiles', p); }
  for (const p of S.profiles) if (!p.restLog) { noteRest(p); await db.put('profiles', p); } // 2.40: today's rule covers everything so far
  S.profiles.forEach(noteAgreed);
  return S.profiles;
}

export const profile = () => S.profiles.find(p => p.id === S.current) || null;

// 2.36 (review 55): passcode changes and tries stay on this phone and never sync, so they save without counting as an
// edit. Stamping them as edits made an unlock refuse, then overwrite, a newer change from another phone.
export const saveLock = p => writeProfile(p, false);
export const saveProfile = p => { noteRest(p); return writeProfile(p, true); };

// 2.49 (review 83): each window remembers the copy it last read or wrote. A save changes only the parts that differ from it,
// so a second window, or a change that just came from another phone, is never put back to what this window had.
const agreed = new Map();
export const noteAgreed = p => { agreed.set(p.id, structuredClone(p)); };
function keepInList(p) { const i = S.profiles.findIndex(x => x.id === p.id); if (i >= 0) S.profiles[i] = p; else S.profiles.push(p); }
// What is stored now, brought into p without touching what p changed and hasn't saved. Returns the parts p changed.
function catchUp(p, disk) {
  const was = agreed.get(p.id) || disk; if (!was || !disk) return [];
  const mine = changedParts(was, p), held = new Set(mine);
  for (const k of changedParts(p, disk)) if (!held.has(k)) { const v = partOf(disk, k); setPart(p, k, v === undefined ? undefined : structuredClone(v)); }
  if (JSON.stringify(p.lock) === JSON.stringify(was.lock) && disk.lock) p.lock = structuredClone(disk.lock);
  if (disk.pt) p.pt = { ...disk.pt }; else delete p.pt;
  p.updatedAt = Math.max(p.updatedAt || 0, disk.updatedAt || 0);
  return mine;
}
async function writeProfile(p, edit) {
  let copy;
  await db.putProfile(p.id, disk => {
    const mine = catchUp(p, disk), now = Math.max(Date.now(), (p.updatedAt || 0) + 1); // 2.45: always newer than the copy it changes, even when another phone's clock runs ahead
    if (mine.length) { p.pt ||= {}; for (const k of mine) p.pt[k] = Math.max(now, (p.pt[k] || 0) + 1); }
    if (edit || mine.length) p.updatedAt = now;
    return copy = structuredClone(p);
  });
  agreed.set(p.id, copy); keepInList(p);
}
// Another window may have saved since: its changes come in before this one syncs or is shown again. True when something was new.
export async function freshProfile(pid) {
  const p = S.profiles.find(x => x.id === pid), disk = p && await db.get('profiles', pid); if (!disk) return false;
  const was = JSON.stringify(p); catchUp(p, disk);
  agreed.set(pid, structuredClone(disk)); // parts changed here and not saved yet still differ from it, so the next save stamps them
  return JSON.stringify(p) !== was;
}
// A copy from the cloud, joined into this phone's. Returns { got, more } (profmerge.js).
export async function joinCloud(pid, other, theirs) {
  const p = S.profiles.find(x => x.id === pid); let out = { got: false, more: false }, copy;
  await db.putProfile(pid, disk => {
    const mine = catchUp(p, disk);
    if (mine.length) { const now = Date.now(); p.pt ||= {}; for (const k of mine) p.pt[k] = now; }
    out = joinProfile(p, other, theirs);
    p.updatedAt = Math.max(p.updatedAt || 0, other.updatedAt || 0) + (out.more ? 1 : 0);
    return copy = structuredClone(p);
  });
  agreed.set(pid, copy); return out;
}

// Names start with a capital letter (2.8.2): "rob" is saved as "Rob".
export const capName = s => { const t = String(s).trim(); return t.charAt(0).toLocaleUpperCase('en-US') + t.slice(1); };

export function newProfile(kind, name, accent) {
  const mods = {};
  for (const [k] of liveModules(kind)) mods[k] = true;
  return {
    id: db.uid(), kind, name, accent: accent || KINDS[kind].accent,
    units: 'imperial', dayEndsAt: 3, createdAt: Date.now(), updatedAt: Date.now(),
    lastBackupAt: 0, modules: mods,
    settings: kind === 'engine'
      ? { gravity: 50, shuffleSeed: 0, proteinTarget: null, proteinPer: 'day' }
      : { weekPlan: Array.from({ length: 7 }, () => ({ gym: 0, vault: 0 })), sharing: false },
    lock: { pin: null, remember: 7, until: 0, fails: 0, waitUntil: 0, needsNewPin: false },
  };
}

export const today = p => { const x = p || profile(); return dayKey(Date.now(), x?.dayEndsAt ?? 3, zoneOf(x)); };

export async function entries(type, p = profile()) {
  return [...await db.byIndex('entries', 'profileType', [p.id, type])].sort( // a copy: the read is shared while a screen is drawn
    (a, b) => a.ts - b.ts);
}

// A short name for this phone, so its water taps add up apart from the other phones'.
let phone = null;
const phoneId = () => { try { phone ||= localStorage.getItem('goku-phone') || null; if (!phone) localStorage.setItem('goku-phone', phone = Math.random().toString(36).slice(2, 8)); } catch { phone ||= Math.random().toString(36).slice(2, 8); } return phone; };
export async function saveEntry(type, data, { id, day, ts, p = profile() } = {}) { // p: for work that must stay with the person it began for
  const now = Date.now(); id ||= db.uid();
  return db.putEntry(id, p.id, (was, goneAt) => {
    const at = Math.max(now, (was?.updatedAt || 0) + 1, goneAt + 1); // never older than what it replaces, so another phone's fast clock can't win
    if (joins(type)) stampDay(type, was?.data, data, at, phoneId(), goneAt);
    return { id, profileId: p.id, type, day: day || today(p), ts: ts || now, updatedAt: at, data };
  });
}

export const deleteEntry = id => db.del('entries', id);
