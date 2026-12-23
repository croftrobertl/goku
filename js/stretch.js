// The stretching cards on Workouts (2.45, reviews 78 and 79): a cool down that matches today's workout, stretching days
// this week, and a monthly check. One card for all of it, and nothing here ever lowers a score.
import { saveProfile, today } from './state.js';
import { esc, round, overlay, ask, toast, guard, beep, unlockAudio, keepAwake } from './ui.js';
import { addDays, weekStart, daysBetween } from './time.js';
import { length, lengthUnit, toIn } from './units.js';
import { moveById, sidedOf, careParts } from './moves.js';
import { bodyWork } from './muscles.js';
import { playSet, setMinutes, hurtList } from './setrun.js';
import { ownSets, playOwn, openRoutine } from './sets.js';
import { stretchesFor } from './tight.js';
import { steadyOn, firstFor, fewerSets, jointsToday } from './steady.js';

const KINDS = ['stretch', 'yoga', 'pilates'], EASY = 'rt-easy-evening';
const isStretch = e => e.type === 'activity' && KINDS.includes(e.data.kind);
const trains = e => e.type === 'session' || (e.type === 'activity' && !isStretch(e));

// ---------- Cool down ----------
const PARTS = [['legs', ['quads', 'hamstrings', 'glutes', 'hips', 'adductors', 'calves', 'shins']], ['chest', ['chest']], ['back', ['upperback', 'lats', 'lowback']], ['shoulders', ['shoulders', 'traps']], ['arms', ['biceps', 'triceps', 'forearms']], ['belly', ['abs', 'obliques']]];
const WHOLE = ['hamstrings', 'hips', 'chest', 'calves'];
// Sessions logged by minutes (gymnastics practice) say nothing about muscles, so they get stretches for the whole body.
function coolDown(p, sessions, acts, moveOf, t) {
  const { week } = bodyWork(sessions.filter(s => s.data.sets), acts, moveOf, t, t), steady = steadyOn(p);
  const parts = PARTS.map(([n, rs]) => [n, rs.filter(r => week[r]).sort((a, b) => week[b] - week[a]), rs.reduce((a, r) => a + (week[r] || 0), 0)]).filter(x => x[2]).sort((a, b) => b[2] - a[2]).slice(0, 2);
  const regions = parts.length ? [...parts[0][1].slice(0, parts.length > 1 ? 2 : 3), ...(parts[1]?.[1].slice(0, 1) || [])] : WHOLE;
  const gear = new Set(['bw', 'wall', ...(p.about?.equipment || [])]), hurt = hurtList(p), items = [];
  const add = (id, x) => { if (!items.some(i => i.id === id)) items.push({ id, ...x, sides: sidedOf(moveById(id)) ? 2 : 1 }); };
  if (steady) { const id = firstFor(regions[0]).find(x => !hurt.includes(x)); if (id) { const m = moveById(id); add(id, m.mode === 'hold' ? { secs: 20 } : { reps: 8 }); } } // gentle work first
  const stretch = r => { const m = stretchesFor(p, [r], { fits: m => gear.has(m.equip) }).find(m => m.mode === 'hold' && m.level === 1 && !hurt.includes(m.id) && !items.some(i => i.id === m.id)); if (m) add(m.id, { secs: steady ? 20 : 30 }); return m; };
  if (regions.map(stretch).filter(Boolean).length < 2) for (const r of WHOLE) if (items.length < 4) stretch(r); // too few gentle ones there: the rest of the body joins in
  if (!items.length) return null;
  return { name: 'Cool down', kind: 'mobility', items, minutes: setMinutes(items), what: parts.map(x => x[0]).join(' and ') };
}
let cool = null; // the one on screen, for its Start button
function coolFor(p, all, moveOf, t) {
  if (p.settings.coolDown === false || p.settings.coolSkip === t) return null;
  const eased = Math.max(0, ...all.filter(e => isStretch(e) && e.day === t).map(e => e.ts)); // only what came after the last stretch
  const done = all.filter(e => e.day === t && trains(e) && (e.data.endedAt || e.ts) - 60000 > eased); if (!done.length) return null;
  return coolDown(p, done.filter(e => e.type === 'session'), done.filter(e => e.type === 'activity'), moveOf, t);
}
// Offered on the Workout Saved sheet too.
export const coolAfter = (p, session, moveOf) => p.settings.coolDown === false ? null : coolDown(p, [session], [], moveOf, session.day);
export const playCool = c => playSet(c);

// ---------- Monthly check ----------
const CHECK = { reach: ['Flexibility Check', 'Bend forward with straight legs. How far are your fingertips from the floor?', 'Measure Today'],
  steady: ['Steadiness Check', 'Stand on one foot by a wall with your knee soft. How long can you stay still?', 'Check Today'] };
const month = d => new Date(d + 'T12:00:00Z').toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const reach = (v, p) => reachText(length(v, p), p), reachText = (n, p) => { return p.units === 'metric' ? `${n} cm` : plural(n, 'inch').replace('inchs', 'inches'); };
const checksOf = p => { const k = steadyOn(p) ? 'steady' : 'reach'; return [k, (p.settings.stretchChecks || []).filter(c => c.k === k)]; };
// Only good news is compared: a shorter reach or balance just shows its number.
function checkText(p, k, list) {
  const now = list.at(-1), first = list[0], amount = k === 'steady' ? `${plural(now.v, 'second')} on your weaker side.` : now.v ? `${reach(now.v, p)} from the floor.` : 'Your fingertips touch the floor.';
  const gain = k === 'steady' ? now.v - first.v : round(length(first.v, p) - length(now.v, p), 2); // the difference of the two numbers shown
  if (list.length < 2 || gain <= 0) return amount;
  const when = month(first.day) + (first.day.slice(0, 4) === now.day.slice(0, 4) ? '' : ' ' + first.day.slice(0, 4));
  return `${amount} That is ${k === 'steady' ? `${plural(gain, 'second')} longer` : `${reachText(gain, p)} closer`} than in ${when}.`;
}
// Higher on the chart is always better: longer balance, or fingertips nearer the floor.
function checkChart(p, k, list) {
  const l = list.slice(-12); if (l.length < 2) return '';
  const vs = l.map(c => k === 'steady' ? c.v : -c.v), lo = Math.min(...vs), hi = Math.max(...vs), y = v => hi === lo ? 62 : 96 - (v - lo) / (hi - lo) * 66, x = i => 24 + i * 272 / (l.length - 1);
  const say = c => k === 'steady' ? `${c.v} s` : `${length(c.v, p)} ${lengthUnit(p)}`, short = d => month(d).slice(0, 3);
  return `<svg class="ckline" viewBox="0 0 320 130" role="img" aria-label="${esc(l.map(c => `${month(c.day)}: ${say(c)}`).join(', '))}"><polyline points="${vs.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>${vs.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4"/>`).join('')}
    <text x="24" y="${(y(vs[0]) - 12).toFixed(1)}" text-anchor="start">${say(l[0])}</text><text x="296" y="${(y(vs.at(-1)) - 12).toFixed(1)}" text-anchor="end">${say(l.at(-1))}</text><text x="24" y="126">${short(l[0].day)}</text><text x="296" y="126" text-anchor="end">${short(l.at(-1).day)}</text></svg>`;
}
async function keepCheck(p, k, v) {
  const t = today(p); p.settings.stretchChecks = [...(p.settings.stretchChecks || []).filter(c => !(c.k === k && c.day === t)), { day: t, k, v }].slice(-60);
  await saveProfile(p); window.goku.render(); toast('Saved. Goku will ask again in four weeks.');
}
function measureReach(p) {
  const { el, close } = overlay(`<div class="row mhead"><h1 style="text-align:left">Flexibility Check</h1><button class="cta2" data-close>Close</button></div>
    <div class="scroll"><ol class="steps"><li>Walk around for a few minutes first, so you are warm.</li><li>Stand with your feet together and your legs straight.</li><li>Bend forward slowly. Stop at the first strong pull, and never bounce.</li><li>Have someone measure from your fingertips to the floor. Come up slowly.</li></ol>
    <div class="care"><p><b>Safety:</b> ${esc(careParts('ragdoll')[0])}</p></div>
    <label class="f"><span>Fingertips to the floor, in ${p.units === 'metric' ? 'centimeters' : 'inches'}</span><input id="cm" inputmode="decimal" autocomplete="off" placeholder="e.g. ${p.units === 'metric' ? '10' : '4'}"></label>
    <button class="cta2" id="floor" style="width:100%;margin-top:10px">I Touch the Floor</button></div><button class="cta" id="keep" style="width:100%">Save</button>`, { label: 'Flexibility Check' });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'floor') { close(); return keepCheck(p, 'reach', 0); }
    if (b.id === 'keep') { const raw = el.querySelector('#cm').value.trim().replace(',', '.'), v = raw === '' ? null : toIn(raw, p); if (v === null || v < 0 || v > 60) return toast(`Type a number from 0 to ${p.units === 'metric' ? 150 : 60}.`); close(); return keepCheck(p, 'reach', Math.round(v * 100) / 100); }
  }));
}
function measureSteady(p) {
  const MAX = 60, got = []; let from = 0, timer = null;
  const { el, close } = overlay(`<div class="row mhead"><h1 style="text-align:left">Steadiness Check</h1><button class="cta2" data-close>Close</button></div>
    <div class="scroll mrun"><ol class="steps"><li>Stand next to a wall or a steady chair, so you can catch yourself.</li><li>Keep your knee soft, and lift one foot.</li><li>Tap the circle to start. Tap again when your foot comes down or you need the wall.</li></ol>
    <p class="sside" id="cside" role="status"></p><button class="tap mtap" id="ctap"><span><span class="reps num" id="cn">0</span><span class="sub" id="ch"></span></span></button>
    <div class="care"><p><b>Safety:</b> ${esc(careParts('single-leg-balance')[0])}</p></div></div>`, { label: 'Steadiness Check' });
  const $ = s => el.querySelector(s), stop = () => { clearInterval(timer); timer = null; }, off = () => { stop(); keepAwake(false); document.removeEventListener('visibilitychange', away); };
  const away = () => { if (document.hidden && timer) { stop(); draw(); } }; // nobody saw this side, so it starts over
  document.addEventListener('visibilitychange', away);
  const draw = () => { $('#cside').innerHTML = `<b>${got.length ? 'Second side' : 'First side'}</b>${got.length ? ` · First side: ${plural(got[0], 'second')}` : ''}`; $('#cn').textContent = timer ? Math.floor((Date.now() - from) / 1000) : 0; $('#ch').textContent = timer ? 'Tap when your foot comes down.' : 'Tap to start.'; };
  const land = async () => { const v = Math.min(MAX, Math.floor((Date.now() - from) / 1000)); stop(); got.push(v); beep(1046, 140, 2); if (got.length < 2) return draw(); off(); close(); return keepCheck(p, 'steady', Math.min(...got)); };
  el.addEventListener('shut', off); keepAwake(true); draw();
  el.addEventListener('click', guard(async e => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-close')) return off(); if (b.id !== 'ctap') return; unlockAudio();
    if (timer) return land(); from = Date.now(); timer = setInterval(() => { if (Date.now() - from >= MAX * 1000) land(); else draw(); }, 200); draw(); }));
}

// ---------- The card ----------
export function stretchHome(p, all, t, moveOf) {
  const out = [], set = p.settings;
  cool = coolFor(p, all, moveOf, t);
  if (cool) out.push(`<p class="lbl">Cool Down</p><p class="sub">${cool.what ? `You trained ${cool.what} today. These moves match.` : 'You trained today. These stretches cover the whole body.'} About ${plural(cool.minutes, 'minute')}.</p>
    <div class="row" style="gap:8px"><button class="cta" data-st="cool">Start</button><button class="cta2" data-st="skip">Not Today</button></div>`);
  if (set.stretchGoal) {
    const ws = weekStart(t), n = new Set(all.filter(e => isStretch(e) && e.day >= ws && e.day <= t).map(e => e.day)).size;
    out.push(`<p class="lbl">Stretch This Week</p><p class="stbig"><b>${n} of ${plural(set.stretchGoal, 'day')}</b></p>${n >= set.stretchGoal ? '<p class="sub">You reached your goal this week.</p>' : `<button class="${cool ? 'cta2' : 'cta'}" data-st="mine">${ownSets(p).length ? 'Start My Set' : 'Choose a Set'}</button>`}`);
  }
  if (set.stretchCheck === true) {
    const [k, list] = checksOf(p), [name, ask_, go] = CHECK[k], last = list.at(-1), due = !last || daysBetween(last.day, t) >= 28;
    out.push(due ? `<p class="lbl">${name}</p><p class="sub">${ask_}</p>${checkChart(p, k, list)}${last ? `<p class="stnow">Last time: ${esc(checkText(p, k, list))}</p>` : ''}<button class="cta2" data-st="check">${go}</button>`
      : `<details><summary class="lbl">${name}</summary>${checkChart(p, k, list)}<p class="stnow"><b>${esc(checkText(p, k, list))}</b></p><button class="cta2" data-st="check">Check Again</button></details>`);
  }
  return out.length ? `<section class="card stcard">${out.map(h => `<div>${h}</div>`).join('')}</section>` : '';
}

// The day after training, for people with Steady Joints on: one question, once. "Worse" makes today easy and the next workout shorter.
export function jointsCard(p, all, t) {
  if (!steadyOn(p)) return '';
  const a = jointsToday(p, t), y = addDays(t, -1);
  if (a) return a !== 'worse' ? '' : `<section class="card stcard"><div><p class="lbl">An Easy Day</p><p class="sub">Let your joints rest today.${p.kind === 'engine' && fewerSets(p) ? ' Your next workout has one set fewer, and never less than one.' : ''} See a doctor if a joint is swollen, or if the pain does not go away.</p><button class="cta2" data-st="easy">Open Easy Evening</button></div></section>`;
  if (!all.some(e => e.day === y && (trains(e) || e.type === 'move'))) return '';
  return `<section class="card stcard"><div><p class="lbl">After Yesterday</p><p class="stbig"><b>How do your joints feel today?</b></p><div class="pills" role="group" aria-label="How do your joints feel today?">${[['fine', 'Fine'], ['sore', 'A little sore'], ['worse', 'Worse']].map(([k, n]) => `<button data-st="j-${k}">${n}</button>`).join('')}</div>
    <p class="sub">If you pick Worse, today becomes an easy day${p.kind === 'engine' ? ', and the next workout drops one set' : ''}.</p></div></section>`;
}

// True when the tap was for one of these cards.
export async function stretchClick(p, b) {
  const k = b.dataset.st; if (!k) return false;
  if (k === 'cool') { if (cool) playCool(cool); }
  if (k === 'skip') { p.settings.coolSkip = today(p); await saveProfile(p); window.goku.render(); }
  if (k === 'mine') { const sets = ownSets(p);
    if (!sets.length) { const { setMoveFilter } = await import('./movesview.js'); setMoveFilter('stretches'); window.goku.go('moves'); }
    else { const s = sets.length === 1 ? sets[0] : await ask('Which set?', '', sets.map(x => ({ label: x.name, value: x }))); if (s) playOwn(s); } }
  if (k === 'check') steadyOn(p) ? measureSteady(p) : measureReach(p);
  if (k === 'easy') openRoutine(EASY);
  if (k.startsWith('j-')) { const a = k.slice(2); p.settings.joints = { day: today(p), a, ...(a === 'worse' || fewerSets(p) ? { less: true } : {}) }; await saveProfile(p); window.goku.render(); if (k !== 'j-worse') toast(k === 'j-fine' ? 'Good to hear.' : 'Noted. Take it easy where it is sore.'); }
  return true;
}
