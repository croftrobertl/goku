// Home cards both profile types share: the streak with Senzu saves and the weekly arc recap.
import { starterOn } from './plan.js';
import { w, W, skinOf, art, hasArt } from './skins.js';
import { saveEntry, saveProfile, deleteEntry, profile, restAllowance } from './state.js';
import { esc, round, toast } from './ui.js';
import { prettyDay, weekday, minutesNow, clockOf } from './time.js';
import { trainedOn, streak, lastWeek, recapNumbers } from './insights.js';
import { whyBtn } from './why.js';
import { dayProtein, quickLog, quickWater, addFood, nowMeal, gutId } from './nutrition.js';
import { sumN } from './foods.js';
import { volume, volumeUnit } from './units.js';
import { fuelRanges } from './fuel.js';
import { readiness, sleepTargetFor } from './perf-score.js';
import { powerLevel } from './scouter.js';
import { row } from './homelayout.js';

// A Senzu bean, drawn small (2.5: no emoji in the interface).
// A Senzu bean (2.21): Rob's render.
const BEAN = () => skinOf(profile()) === 'plain' ? '<span class="pcheck" aria-hidden="true">✓</span>' // 2.36 (review 55): the Plain look shows a check, no Senzu bean
  : `<img class="sbean" src="${art('pose/senzu.png')}" alt="" aria-hidden="true" width="24" height="24">`;

export { restAllowance } from './state.js'; // kept with the profiles since 2.40
const offDay = d => d.gym + d.vault === 0;

// The last streak seen per profile, so the header can show the aura stage on any tab.
export const streakSeen = {};

// Rest day card (2.21, review 22). After a rest day is logged: Goku asleep on the Nimbus.
// Before, when today looks like a recovery day, Relax & Recharge with a button to log the rest.
//   Gymnastics: a planned rest day, or readiness under 50 in today's check-in.
//   Strength: today's check-in says energy 1–2 or soreness 4–5.
export function restCard(p, all, today) {
  const pic = (n, alt, px) => hasArt(p) ? `<img src="${art(`pose/${n}.png`)}" alt="${alt}"${alt ? '' : ' aria-hidden="true"'} width="${px}" height="${px}">` : ''; // 2.40 (review 61): the Plain look gets the card too, without a picture
  const day = all.filter(e => e.day === today), has = t => day.some(e => e.type === t);
  if (has('session') || has('activity')) return ''; // trained after all: no rest card
  if (has('rest')) return `<section class="card restcard">${pic('restday', 'Rest day', 220)}
    <p class="sub" style="text-align:center">Rest day logged. Recovery is training too.</p></section>`;
  const s = streak(all, today, restAllowance(p)); if (!s.restLeft) return '';
  const plan = p.kind === 'perf' ? p.settings.weekPlan || [] : [];
  const plannedRest = plan.length && !plan.every(offDay) && offDay(plan[weekday(today)]);
  const ci = day.find(e => e.type === 'checkin')?.data, g = day.find(e => e.type === 'gut')?.data;
  const tired = p.kind === 'perf' ? !!ci && readiness(ci, sleepTargetFor(p)) < 50 : !!g && (g.energy <= 2 || g.soreness >= 4);
  if (!plannedRest && !tired) return '';
  return `<section class="card restcard" data-lead>${pic('recharge', '', 200)}
    <p style="text-align:center;font-weight:700">${plannedRest ? 'Today is a planned rest day.' : 'Your check-in says your body could use a break.'}</p>
    <p class="sub" style="text-align:center">Relax and recharge. A rest day keeps your streak going.</p>
    <button class="cta2" data-restday style="margin-top:8px;width:100%">Log a rest day</button></section>`;
}

export function streakCard(p, all, today) {
  const s = streak(all, today, restAllowance(p));
  streakSeen[p.id] = s.days;
  const plan = p.kind === 'perf' ? p.settings.weekPlan || [] : [];
  const plannedRest = plan.length && !plan.every(offDay) && offDay(plan[weekday(today)]);
  return `<section class="card streak"><div class="row"><p class="lbl" style="margin:0">Streak</p>${whyBtn('streak', JSON.stringify(s))}</div>
    <div class="row" style="margin-top:4px"><span class="big num">${s.days}<span class="sub"> day${s.days === 1 ? '' : 's'}</span></span>
    ${s.beans ? `<span aria-label="${s.beans} ${s.beans === 1 ? w('bean') : w('beans')}" title="${esc(W('beans'))}">${BEAN().repeat(s.beans)}</span>` : `<span class="sub">no ${esc(w('beans'))} yet</span>`}</div>
    ${s.todayDone ? '<p class="sub">Today counts. ✓</p>' : s.restLeft ? `<p class="sub">${plannedRest ? 'Today is a planned rest day.' : 'Log anything today to keep it going.'}</p>
      <button class="cta2" data-restday style="margin-top:8px;width:100%">${plannedRest ? 'Log a rest day' : 'Log a rest day'}</button>`
      : `<p class="sub">This week's ${s.restPerWeek} rest day${s.restPerWeek === 1 ? ' is' : 's are'} used. Log training to keep it going.</p>`}</section>`;
}

// Streak at risk (2.3): from 6 PM in the profile's time zone, when nothing is logged yet today
// and there's a streak of 2+ days to protect. The day ends at dayEndsAt (3 AM by default).
export function riskCard(p, all, today) {
  const s = streak(all, today, restAllowance(p));
  const now = minutesNow(p.tz), late = now >= 18 * 60 || now < (p.dayEndsAt ?? 3) * 60; // after midnight still counts
  if (s.todayDone || s.days < 2 || !late) return '';
  const ends = clockOf((p.dayEndsAt ?? 3) * 60);
  return `<section class="card risk" role="status"><p class="lbl">Streak at risk</p>
    <h2>Your ${s.days}-day streak needs one log by ${ends}</h2>
    <p class="sub">${s.beans ? `A ${w('bean')} would save it, but logging anything keeps your ${s.beans === 1 ? w('bean') : w('beans')}.` : `No ${w('beans')} left to save it.`} Anything counts: food, water, training${s.restLeft ? ' or a rest day' : ''}.</p>
    <div class="qlog"><button class="cta2" data-qadd>Log food</button><button class="cta2" data-qwater>Log water</button>${s.restLeft ? '<button class="cta2" data-restday>Log a rest day</button>' : ''}</div></section>`;
}

// The Ki gauge (2.6): one ring for the day in place of the 2.5 status strip. The ring is
// training plus protein (when there's a target); tap it for the rows. On desktop the rows
// stay open in the scouter column.
let kiOpen = false;
export const toggleKi = () => { kiOpen = !kiOpen; return kiOpen; };
export function kiGauge(p, all, today) {
  const s = streak(all, today, restAllowance(p)); streakSeen[p.id] = s.days;
  const pl = powerLevel(p, all, today).total;
  const day = all.filter(e => e.day === today), of = t => day.find(e => e.type === t)?.data;
  const plan = p.kind === 'perf' ? p.settings.weekPlan || [] : [];
  const plannedRest = plan.length && !plan.every(offDay) && offDay(plan[weekday(today)]);
  // A rest day counts once it's marked with "Rest day" (2.8.1); a planned one alone used to fill half the ring.
  const trained = trainedOn(day).size > 0, rested = !trained && day.some(e => e.type === 'rest');
  const parts = [trained || rested ? 1 : 0], rows = [['Training', trained ? 'Done' : rested ? 'Rest day' : plannedRest ? 'Rest day planned · log it in Quick add' : 'Not yet']];
  if (p.modules?.nutrition !== false) {
    const food = of('food'), gut = of('gut'), prot = dayProtein(food, gut);
    // The same protein number the recap uses: your own daily target, else the bottom of the range.
    const target = (p.settings.proteinPer === 'meal' ? null : p.settings.proteinTarget) || fuelRanges(p, 0)?.aim;
    if (target) parts.push(Math.min(1, prot / target));
    rows.push(['Protein', target ? `${prot} of ${target} g` : `${prot} g`]);
    rows.push(['Water', `${volume(food?.water ?? gut?.fluidsOz ?? 0, p)} ${volumeUnit(p)}`]);
  }
  const pct = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length * 100);
  // The aura (2.7): the core is always lit; the inner aura fills to 50%, the outer from 50 to 100,
  // and at 100% the rays come out. At 0% it's a quiet ember.
  const inner = Math.min(1, pct / 50), outer = Math.max(0, (pct - 50) / 50);
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M32 -3.5v3.5" transform="rotate(${a} 32 32)"/>`).join('');
  const what = parts.length > 1 ? 'Training and protein' : 'Training';
  return `<section class="ki${kiOpen ? ' open' : ''}" aria-label="Today's ${esc(w('ki'))}">
    <button class="kibtn" data-ki aria-expanded="${kiOpen}" aria-controls="kirows">
      <svg class="kiring" viewBox="0 0 64 64" aria-hidden="true">
      ${outer ? `<circle class="a2" cx="32" cy="32" r="${25 + 6 * outer}" opacity="${(.3 * outer).toFixed(2)}"/>` : ''}
      ${inner ? `<circle class="a1" cx="32" cy="32" r="${20 + 5 * inner}" opacity="${(.2 + .3 * inner).toFixed(2)}"/>` : ''}
      ${pct >= 100 ? `<g class="rays">${rays}</g>` : ''}
      <circle class="core${pct ? '' : ' ember'}" cx="32" cy="32" r="19"/>
      <text x="32" y="36.5" text-anchor="middle"${pct >= 100 ? ' style="font-size:10.5px"' : ''}>${pct}%</text></svg>
      <span><b>Today's ${esc(w('ki'))}</b><span class="sub">${what} <span class="nw">today<span class="kitap"></span></span></span></span></button>
    <ul class="list kirows" id="kirows">${rows.map(([k, v]) => `<li><span>${esc(k)}</span><b class="num">${esc(v)}</b></li>`).join('')}
      <li><button class="link" data-hview="stats">Streak</button><b class="num">${s.days} day${s.days === 1 ? '' : 's'}${s.todayDone ? '' : ' · log today'}</b></li>
      <li><button class="link" data-go="saga">${esc(W('power'))} · ${esc(W('saga'))}</button><b class="num">${pl.toLocaleString('en-US')}</b></li></ul></section>`;
}

// Last week in numbers, and one thing to focus on next. 2.36 (review 55): the numbers show as tiles all week on Stats,
// and the focus is a Coach note (notes.js) instead of a card waiting for "Got it".
export function recapData(p, all, today) {
  const [from, to] = lastWeek(today);
  const n = recapNumbers(all, from, to);
  if (!n.days) return null;
  const rows = [], focus = [];
  if (p.kind === 'engine') {
    const reps = n.sessions.reduce((a, s) => a + s.data.sets.reduce((b, set) => b + set.stages.reduce((c, x) => c + x.reps, 0), 0), 0);
    const goal = +(p.about?.days || 0);
    rows.push(['Sessions', `${n.sessions.length}${goal ? ` of ${goal}` : ''}`], ['Total reps', reps]);
    if (n.activities.length) rows.push(['Other training', `${n.activities.reduce((a, x) => a + x.data.minutes, 0)} min`]);
    // The same protein number the Gut log shows: your own daily target, else the bottom of the range.
    const own = p.settings.proteinPer === 'meal' ? null : p.settings.proteinTarget;
    const target = own || fuelRanges(p, 0)?.aim;
    // Days with food logged (or older Gut logs with protein taps), protein from both.
    const byDay = {};
    for (const g of n.gut) (byDay[g.day] ||= {}).gut = g.data;
    for (const f of n.food) (byDay[f.day] ||= {}).food = f.data;
    const days = Object.values(byDay).filter(d => d.food?.items?.length || d.gut?.protein?.length);
    if (target && days.length) {
      const hit = days.filter(d => dayProtein(d.food, d.gut) >= target).length;
      rows.push([own ? 'Protein target hit' : 'Protein range hit', `${hit} of ${days.length} logged days`]);
      if (hit < Math.ceil(days.length / 2)) focus.push(`Reach ${target} g of protein on more days. Saved meals in Nutrition make it one tap.`);
    }
    if (goal && n.sessions.length < goal) focus.push(`Fit in ${goal} sessions. Short Easy or Medium days still count.`);
    // 2.36 (review 55): starter workouts have no levels or ghost; their next step is the routine's own rule (2.18).
    if (!focus.length) focus.push(starterOn(p) ? `Strong week. Reach 12 reps on every move twice in a row, and Goku offers another set.` : `Strong week. Try one level higher, or beat your ghost by a few reps.`);
  } else {
    const scores = n.checkins.map(c => readiness(c.data, sleepTargetFor(p)));
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    const sleep = n.checkins.length ? round(n.checkins.reduce((a, c) => a + c.data.sleepH, 0) / n.checkins.length, 1) : null;
    rows.push(['Check-ins', `${new Set(n.checkins.map(c => c.day)).size} of 7`]); // days, so an edited day never counts twice
    if (avg !== null) rows.push(['Average readiness', avg]);
    if (sleep !== null) rows.push(['Average sleep', sleep + ' h']);
    const mins = n.sessions.reduce((a, s) => a + (s.data.minutes || 0), 0);
    if (mins) rows.push(['Training logged', `${round(mins / 60, 1)} h`]);
    if (sleep !== null && sleep < sleepTargetFor(p)) focus.push(`Aim for about ${sleepTargetFor(p)} hours of sleep. It was ${sleep} h on average.`);
    if (avg !== null && avg < 55) focus.push('Readiness ran low. Worth a chat with your coach about the week ahead.');
    if (n.checkins.length < 4) focus.push('Check in on more days so readiness can spot patterns.');
    if (!focus.length) focus.push('Great week. Keep the same rhythm.');
  }
  // Nutrition for the week, on days something was eaten or drunk.
  if (p.modules?.nutrition !== false) {
    const fed = n.food.filter(f => f.data.items?.length), watered = n.food.filter(f => f.data.water);
    if (fed.length) rows.push(['Average calories', `${Math.round(fed.reduce((a, f) => a + sumN(f.data.items).kcal, 0) / fed.length).toLocaleString('en-US')} on ${fed.length} day${fed.length === 1 ? '' : 's'}`]);
    if (watered.length) rows.push(['Average water', `${volume(watered.reduce((a, f) => a + f.data.water, 0) / watered.length, p)} ${volumeUnit(p)}`]);
  }
  return { from, to, rows, focus: focus[0] };
}
// The week in tiles (2.36, review 55, from the "Bento Grid Productivity Dashboard" on Dribbble): a big number and its label.
export function recapCard(p, all, today) {
  const r = recapData(p, all, today); if (!r) return '';
  const tile = ([k, v], i) => { const m = String(v).match(/^([\d,.]+)\s*(.*)$/);
    return `<div class="rtile${i === 0 ? ' first' : ''}"><span class="rk">${esc(k)}</span><b class="num">${esc(m ? m[1] : v)}${m && m[2] ? ` <small>${esc(m[2])}</small>` : ''}</b></div>`; };
  // One line since 2.51 (review 86); a tap shows the tiles.
  const n = String(r.rows[0][1]), one = n === '1', what = p.kind === 'engine' ? 'workout' : 'check-in', line = `${n} ${what}${one || / of 1$/.test(n) ? '' : 's'}`;
  return row('recap', `<section class="card recap"><p class="sub" style="margin:0">${prettyDay(r.from)} – ${prettyDay(r.to)}</p>
    <div class="rtiles">${r.rows.map(tile).join('')}</div></section>`, ['Last Week:', line]);
}

// One-tap check-in (2.38, review 60, from the "Daily Check-In" shot on Dribbble): energy in one tap on Home, until today
// has an answer. It is the Energy answer in Nutrition's How you feel today, where sleep, soreness and the rest are.
const FACES = [['Drained', 'M13 28q7-6 14 0'], ['Low', 'M13 27q7-3 14 0'], ['Okay', 'M13 26h14'], ['Good', 'M13 25q7 4 14 0'], ['Great', 'M12 24q8 7 16 0']];
const face = m => `<svg viewBox="0 0 40 40" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle cx="14" cy="16" r="1.6" fill="currentColor"/><circle cx="26" cy="16" r="1.6" fill="currentColor"/><path d="${m}"/></svg>`;
export function quickFeelCard(p, all, today) {
  if (p.kind === 'perf' || p.modules?.gut === false || p.modules?.nutrition === false) return '';
  if (all.find(e => e.type === 'gut' && e.day === today)?.data?.energy != null) return '';
  return `<section class="card qfeel"><h2>How's your energy today?</h2><p class="sub">One tap. On a low day, Goku suggests rest.</p>
    <div class="qfaces" role="group" aria-label="Energy today">${FACES.map(([n, m], i) => `<button class="cta2" data-qfeel="${i + 1}" aria-label="${n}, ${i + 1} of 5">${face(m)}<span>${n}</span></button>`).join('')}</div>
    <button class="link" data-qmore>Add sleep, soreness and more</button></section>`;
}

export function bindShared(root, p, today) {
  root.querySelectorAll('[data-qfeel]').forEach(b => b.addEventListener('click', async () => {
    const id = gutId(p, today), old = (await (await import('./db.js')).get('entries', id))?.data;
    const g = old || { bloat: null, foods: [], supplements: [], fluidsOz: 0, protein: [], amWaist: null, pmWaist: null };
    await saveEntry('gut', { ...g, energy: +b.dataset.qfeel }, { id, day: today });
    toast('Saved. Add sleep, soreness and more in Nutrition.'); window.goku.render();
  }));
  root.querySelector('[data-qmore]')?.addEventListener('click', async () => {
    const c = await import('./coach.js'); if (!c.isOpen('symptoms')) c.flipChoice('symptoms'); window.goku.go('nutrition');
  });
  root.querySelectorAll('[data-restday]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    await saveEntry('rest', {}, { id: p.id + ':rest:' + today, day: today }); toast('Rest day logged. Recovery is training too.', 6000, ['Undo', async () => { await deleteEntry(p.id + ':rest:' + today); window.goku.render(); }]); window.goku.render();
  }));
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-qlog],[data-qwater],[data-qadd]'); if (!b || b.disabled) return;
    if (b.dataset.qadd !== undefined) return addFood(nowMeal(), today);
    b.disabled = true;
    if (b.dataset.qwater !== undefined) { await quickWater(p); toast('Glass of water logged'); } else await quickLog(b.dataset.qlog, p);
    window.goku.render();
  });
}
