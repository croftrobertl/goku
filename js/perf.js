// "Performance" profile: readiness, check-in, week planner, session load.
// Shows no weight, calorie-deficit or body-shape content.
import { w, W } from './skins.js';
import { profile, saveProfile, entries, saveEntry, deleteEntry, today, on, sessionNames } from './state.js';
import * as db from './db.js';
import { esc, ask, overlay, stepper, round, guard, toast, dayPicker } from './ui.js';
import { slider, dropLine, popout } from './compact.js';
import { DOW, addDays, weekStart, weekday, prettyDay, daysBetween } from './time.js';
import { AREAS } from './validate.js';
import { musclesReady } from './muscles.js';
import { coachCard, bindCoach, ageOf, choices } from './coach.js';
import { fuelCard, timingCard, fuelNowCard, hardMinutes } from './fuel.js';
import { loggedEntries } from './insights.js';
import { streakCard, recapCard, recapData, bindShared, riskCard, restCard, kiGauge } from './homecards.js';
import { trendCard, weeklyLoad } from './trend.js';
import { stretchHome, jointsCard, stretchClick } from './stretch.js';
import { scouterCard } from './scouter.js';
import { sagaCard, bindSaga, arcsOf } from './saga.js';
import { homeLayout, bindRows, workSwitch } from './homelayout.js';
import { moveRows, deleteMove } from './moverun.js';
import { duelCard } from './duel.js';
import { skillSummary, skillList } from './skills.js';
import { milestones, ballsCard, wishCard, bindWish } from './milestones.js';
import { whyBtn } from './why.js';
import { perfCompareCard, feelGrid, PERF_Q } from './compare.js';
import { calendarCard, bindCalendar, shownMonth, monthWord } from './calendar.js';
import { activityName, activityRows, editActivityById } from './activity.js';

// Check-in has no tab of its own (the big button and Home's readiness card open it), so five tabs fit.
// Session names come from the profile: Gymnastics and Vaulting, or a Custom profile's sports.
const kindName = (p, s) => { const n = sessionNames(p); return s.data.kind === 'vault' ? n[1] || 'Other' : n[0]; };

// 2.44 (review 72): Moves first (skills live there), then Workouts, which holds Today, Stats, Week and History.
export const tabs = p => [['moves', 'Moves'], ['home', 'Workouts'], ['week', 'Week', 'hidden'], ['checkin', 'Check-in', 'hidden'], ...(on(p, 'nutrition') ? [['nutrition', 'Nutrition']] : []), ['history', 'History', 'hidden'], ['settings', 'Settings'], ['saga', W('saga'), 'hidden']];

export { readiness, sleepTargetFor as sleepTarget } from './perf-score.js';
import { readiness, sleepTargetFor as sleepTarget } from './perf-score.js';
// Any "yes" to back pain, pain changing a skill, or dizziness overrides the number's word (2.8.2).
const word = (r, c = {}) => c.archPain || c.techPain || c.dizzy ? 'Talk to a parent or coach before training'
  : r >= 75 ? 'Good to go' : r >= 55 ? 'Take it steady' : 'Talk to your coach today';

// Red flags (only when the person has "Red flags and care checks" on).
// Any area sore in each of the last 3 check-ins, all within the last 7 days. Wrists were the
// original rule; the other areas are a draft awaiting the doctor's review (see README).
export async function careFlags() {
  const p = profile();
  if (!on(p, 'care')) return [];
  const t = today();
  const cs = (await entries('checkin')).filter(c => c.day >= addDays(t, -6) && c.day <= t);
  const last3 = cs.slice(-3);
  const flags = [];
  const repeated = last3.length === 3 ? AREAS.filter(a => last3.every(c => c.data.sore.includes(a))) : [];
  if (repeated.length) flags.push(`Sore in each of your last 3 check-ins: ${repeated.map(a => a.toLowerCase()).join(', ')}.`);
  const todayC = cs.find(c => c.day === t)?.data;
  if (todayC?.archPain) flags.push('Your back hurts when you arch.');
  if (todayC?.techPain) flags.push('Pain is changing how you do a skill.');
  if (todayC?.dizzy) flags.push('You felt dizzy or faint.');
  return flags;
}

// ---------- Home ----------
// The tab bar's center button on screens without their own action.
export async function mainAction() {
  const p = profile(), t = today();
  const c = (await db.get('entries', p.id + ':checkin:' + t))?.data;
  return c ? ['Log a session', () => logSession()] : ['Check in', () => openCheckin(t)];
}

// How much and when to eat today, for the Fuel Guide in Nutrition (2.51, review 86).
// Fuel follows the bigger of what's planned and what's been logged, so an extra practice counts.
function fuelCards(p, done) {
  if (!on(p, 'fuel')) return ['', ''];
  const d = p.settings.weekPlan[weekday(today(p))], plan = d.gym + d.vault, min = Math.max(plan, done.reduce((a, s) => a + s.data.minutes, 0));
  return [fuelCard(p, min, { title: min ? 'Fuel today' : 'Fuel · rest day', hard: Math.max(plan, hardMinutes(done)) }), timingCard(p, min)];
}
export async function fuelGuide(p) { const t = today(p); return fuelCards(p, [...await entries('session', p), ...await entries('activity', p)].filter(e => e.day === t)); }

export async function home() {
  const p = profile();
  const nm = sessionNames(p);
  const t = today();
  const c = (await db.get('entries', p.id + ':checkin:' + t))?.data;
  const r = readiness(c, sleepTarget(p));
  const len = 2 * Math.PI * 72;
  const plan = p.settings.weekPlan;
  const ws = weekStart(t);
  const weekEntries = await db.byIndexRange('entries', 'profileDay', [p.id, ws], [p.id, addDays(ws, 6)]);
  const sessions = weekEntries.filter(e => e.type === 'session');
  // Logged activities (Quick add → Activity) count as training on the Today card and the week strip (2.8.2).
  const trained = weekEntries.filter(e => e.type === 'session' || e.type === 'activity'), doneToday = trained.filter(s => s.day === t);
  const planned = plan[weekday(t)];
  const todays = sessions.filter(s => s.day === t);
  const weekMins = plan.reduce((a, d) => a + d.gym + d.vault, 0);
  const flags = await careFlags();
  const all = await loggedEntries(p);
  const skills = on(p, 'skills') ? await skillList() : [];
  const duel = await duelCard(p, t);
  const arcs = await arcsOf(p);
  const comp = p.about?.comp && p.about.comp >= t ? daysBetween(t, p.about.comp) : null;
  const coachHTML = coachCard(p, {});

  // My Goals beside Today's Progress on a desktop-wide screen (2.20); the phone has it on You.
  const goalsSide = matchMedia('(min-width: 900px)').matches ? await (await import('./settings.js')).goalsCard(p) : '';
  return {
    notes: { balls: milestones(p, all, t, skills), recap: recapData(p, all, t) }, // 2.36: for Coach notes
    cta: c ? ['Log a session', () => logSession()] : ['Check in · 30 s', () => openCheckin(t)], ctaShown: !c, // the scouter has its own Check in button
    html: homeLayout(p, [
      ['ready', scouterCard(p, all, t, { title: `Today's ${w('scouter').toLowerCase()}`, extra: c ? `<div class="scread">
          <h2 id="h-ready">Readiness ${r} · ${word(r, c)}</h2>
          <p>${whyBtn('readiness', JSON.stringify(c))} <button class="link" data-ci="${t}">Edit check-in</button></p></div>`
        : `<div class="scread"><h2 id="h-ready">No reading yet today</h2><p class="sub">Six quick questions about sleep, energy and how your body feels, about 30 seconds.</p>
          <button class="cta2" data-ci="${t}" style="margin-top:8px">Check in</button></div>` })],
      ['risk', riskCard(p, all, t)],
      ['restday', restCard(p, all, t)],
      ['joints', jointsCard(p, all, t)],
      ['stretch', stretchHome(p, all, t, () => null)],
      ['fuelnow', on(p, 'fuel') ? fuelNowCard(p, { at: planned.gym + planned.vault ? planned.at ?? null : null, // 2.40: no practice, nothing to eat for
        minutes: planned.gym + planned.vault, lastEnd: Math.max(0, ...todays.map(s => s.ts)) }) : ''],
      ['balls', ''], // 2.36 (review 55): new Dragon Balls are a Coach note now (notes.js)
      ['wish', wishCard(p, milestones(p, all, t, skills))],
      ['recap', `${recapCard(p, all, t)}`],
      ['coach', coachHTML],
      ['comp', `${comp !== null ? `<section class="card"><p class="lbl">Competition</p><p class="big num">${comp === 0 ? 'Today' : comp + (comp === 1 ? ' day' : ' days')}</p>
        <p class="sub">${comp === 0 ? 'Good luck. Trust your training.' : 'until your next competition.'}</p></section>` : ''}`],
      ['care', `${flags.length ? `<section class="card flag"><p class="lbl">Care check</p>
        <p>${flags.map(esc).join(' ')}</p>
        <p style="margin-top:6px">That's worth telling ${(ageOf(p) ?? 0) >= 18 ? 'your coach and your doctor' : 'a parent, your coach and your doctor'}.</p>
        <p class="note">Don't try to treat it yourself or push through it.</p></section>` : ''}`],
      ['week', `<section class="card">
        <div class="row"><h2>This week</h2><span class="num sub">${round(weekMins / 60, 1)} h planned</span></div>
        ${weekMins ? `<div class="week">${DOW.map((d, i) => {
          const key = addDays(ws, i), mins = plan[i].gym + plan[i].vault;
          const logged = trained.filter(s => s.day === key).reduce((a, s) => a + s.data.minutes, 0);
          // Dragon Radar: training days are glowing orbs sized by hours, rest days faint blips, a star once logged.
          const size = mins ? Math.round(16 + Math.min(mins, 300) / 300 * 14) : 8;
          return `<button class="day radar ${key === t ? 'today' : ''} ${mins === 0 ? 'rest' : ''}" data-day="${i}" aria-label="${d}: ${mins ? round(mins / 60, 1) + ' hours planned' : 'rest day'}${logged ? ', ' + logged + ' minutes logged' : ''}">
            ${d}<span class="orb ${logged ? 'done' : ''}" style="width:${size}px;height:${size}px" aria-hidden="true">${logged ? '★' : ''}</span>
            <span class="h num" aria-hidden="true">${mins ? round(mins / 60, 1) + 'h' : ''}</span></button>`;
        }).join('')}</div>`
        : '<div class="empty"><p>Add your usual training hours and Goku shows your week here, with rest days.</p><button class="cta2" data-day="0">Plan my week</button></div>'}
      </section>`],
      ['duel', duel],
      ['streak', `${streakCard(p, all, t)}`],
      ['today', `<section class="card"><p class="lbl">Today</p>
        ${planned.gym + planned.vault === 0 ? `<p>${doneToday.length ? 'Planned rest day, and you trained anyway.' : weekMins ? 'Rest day. Rest is part of training.' : 'No plan for today.'}</p>` :
          `<p>${planned.gym ? `${esc(nm[0])} ${round(planned.gym / 60, 1)} h` : ''}${planned.gym && planned.vault ? ' · ' : ''}${planned.vault ? `${esc(nm[1] || 'Other')} ${round(planned.vault / 60, 1)} h` : ''}</p>`}
        ${doneToday.length ? `<ul class="list" style="margin-top:8px">${doneToday.map(s => `<li><span>${esc(s.type === 'activity' ? activityName(s.data.kind, s.data.name) : kindName(p, s))} · ${esc(s.data.minutes)} min<br>
          <span class="chain">effort ${esc(s.data.effort)} · load ${(s.data.minutes * s.data.effort).toLocaleString('en-US')}</span></span>
          ${s.type === 'activity' ? `<button class="cta2" data-act="${esc(s.id)}" aria-label="Edit ${esc(activityName(s.data.kind, s.data.name))}">Edit</button>` : ''}</li>`).join('')}</ul>` : ''}
        <p class="note">Load = minutes × effort (0–10).</p>
      </section>`],
      ['skills', `${on(p, 'skills') ? skillSummary(skills) : ''}`],
      ['compare', perfCompareCard(p, all, t)],
      ['trend', `${trendCard(p, all, t)}`],
      ['feelgrid', feelGrid(all.filter(e => e.type === 'checkin'), t, { q: PERF_Q, sleepTarget: sleepTarget(p), attr: 'ci', where: 'as a check-in' })],
      ['fuel', on(p, 'nutrition') ? '' : fuelCards(p, doneToday)[0]],
      ['timing', on(p, 'nutrition') ? '' : fuelCards(p, doneToday)[1]],
      ['saga', sagaCard(arcs, t, { skills, all })],
      ['longday', `${on(p, 'fuel') && planned.gym + planned.vault >= 240 ? `<section class="card"><p class="lbl">Long day</p>
        <p>Pack a snack for the break, a water bottle, and something to eat soon after you finish.</p></section>` : ''}`]
    ], { strip: kiGauge(p, all, t), side: goalsSide, rows: {
      coach: ['Coach', /coachSetup/.test(coachHTML) ? 'Make Goku yours · about 3 minutes' : 'One quick question'],
      fuelnow: ['Fuel now'], fuel: ['Fuel', 'Ranges for today'], longday: ['Long day', 'A tip for today'] } }),
    bind(root) {
      bindRows(root);
      root.querySelector('.tgoals')?.addEventListener('click', async e => { const m = await import('./settings.js'); m.goalClick(e, p); });
      bindCoach(root, p, {}, async x => { await saveProfile(x); window.goku.render(); });
      bindShared(root, p, t); bindSaga(root, arcs, { all }); bindWish(root, p);
      root.addEventListener('click', e => {
        const st = e.target.closest('[data-st]'); if (st) return stretchClick(p, st);
        if (e.target.closest('[data-ci]')) return openCheckin(e.target.closest('[data-ci]').dataset.ci);
        if (e.target.closest('[data-act]')) return editActivityById(e.target.closest('[data-act]').dataset.act);
        if (e.target.closest('[data-day]') && !e.target.closest('.coach')) window.goku.go('week');
      });
    },
  };
}

// ---------- Check-in (any of the last 14 days) ----------
// 2.36 (review 55): a picked day belongs to one profile on one day. Opening Check-in later, or as someone else, starts on today
// (it used to reopen an old day and overwrite it).
let checkinDay = null, checkinFor = '', draft = null; // draft: answers not saved yet, kept through a redraw (2.40, review 61)
// 2.41 (review 63): unsaved answers last only while Check-in is open. Leaving drops them, and a newer saved check-in
// (from another phone) replaces them, so stale taps can never come back over newer answers.
export const forgetCheckinDraft = () => { draft = null; };
export const openCheckin = day => { checkinDay = day; checkinFor = profile().id + '|' + today(); window.goku.go('checkin'); };

// The body map (2.31, review 43): the Library's OpenStax drawing, front and back, with a ring to tap on each area.
// Without the drawing (offline before it was ever loaded) the list below still works.
const ZONES = [['Neck', 102, 63, 12, 7], ['Shoulders', 67, 90, 13, 11], ['Shoulders', 138, 90, 13, 11], ['Elbows', 53, 146, 10, 10], ['Elbows', 152, 146, 10, 10],
  ['Wrists', 33, 174, 10, 8], ['Wrists', 172, 174, 10, 8], ['Hips', 76, 163, 12, 11], ['Hips', 129, 163, 12, 11], ['Knees', 89, 245, 11, 11], ['Knees', 117, 245, 11, 11],
  ['Ankles', 89, 306, 9, 8], ['Ankles', 117, 306, 9, 8], ['Feet', 88, 330, 11, 8], ['Feet', 118, 330, 11, 8],
  ['Neck', 316, 56, 13, 8], ['Upper back', 316, 105, 36, 26], ['Lower back', 316, 150, 26, 14]];
const bodyMap = async sel => {
  try { await musclesReady(); } catch { return ''; }
  if (!document.getElementById('musbody')) return '';
  return `<svg class="body-map sore-map" viewBox="0 0 407 354" aria-label="Body map. Tap where it's sore.">
    <text x="102" y="10" text-anchor="middle" font-size="11" fill="var(--tx3)">Front</text>
    <text x="316" y="10" text-anchor="middle" font-size="11" fill="var(--tx3)">Back</text>
    <use href="#musbody"/>
    ${ZONES.map(([a, x, y, rx, ry]) => `<ellipse class="zone" role="button" tabindex="0" data-area="${a}" aria-label="${a}" aria-pressed="${sel.includes(a)}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`).join('')}
  </svg>`;
};

export async function checkinView() {
  const p = profile();
  const t = today();
  if (!checkinDay || checkinDay > t || checkinFor !== p.id + '|' + t) { checkinDay = t; checkinFor = p.id + '|' + t; }
  const day = checkinDay;
  const id = p.id + ':checkin:' + day;
  const saved = await db.get('entries', id), existing = saved?.data;
  const prev = (await entries('checkin')).filter(x => x.day < day).pop()?.data;
  const health = (await entries('sleep')).find(x => x.day === day)?.data.hours; // from the Scouter link, if used
  const key = p.id + '|' + day, base = saved?.updatedAt || 0;
  if (draft?.key !== key || draft.base !== base) draft = null;
  const c = draft ? draft.c : existing ? structuredClone(existing) : {
    sleepH: health ? Math.round(health * 2) / 2 : prev?.sleepH ?? 9, sleepQ: 3, fatigue: 3, stress: 2, mood: 3, fun: 3, sore: [],
    archPain: false, techPain: false, dizzy: false,
  };
  const care = on(p, 'care');
  const scale = (k, label, lo, hi) => `<div class="q"><p class="lbl">${label}</p>${slider(k, c[k], { label, lo, hi })}</div>`;
  const yn = (k, label) => `<div class="toggle"><span>${label}</span>
    <span class="seg" style="margin:0;flex:none"><button data-yn="${k}" data-v="0" aria-pressed="${!c[k]}">No</button><button data-yn="${k}" data-v="1" aria-pressed="${c[k]}">Yes</button></span></div>`;

  return {
    cta: [existing ? 'Update check-in' : 'Save check-in', guard(async () => {
      // 2.42 (review 65): sync can bring in this day's check-in from another phone while this screen is open, without
      // redrawing it. Saving would then replace the other phone's answers, so ask which to keep.
      const now = await db.get('entries', id);
      if ((now?.updatedAt || 0) !== base && now?.data) {
        const NAMES = { sleepH: 'Sleep', sleepQ: 'Sleep quality', fatigue: 'Tiredness', stress: 'Stress', mood: 'Mood', fun: 'Fun' };
        const diff = Object.keys(NAMES).filter(k => now.data[k] !== c[k]).slice(0, 3).map(k => `${NAMES[k]} ${now.data[k]}`);
        if (diff.length || ['sore', 'archPain', 'techPain', 'dizzy'].some(k => JSON.stringify(now.data[k]) !== JSON.stringify(c[k]))) {
          const keep = await ask('This check-in changed on another phone.', `${diff.length ? `It now says ${diff.length > 1 ? diff.slice(0, -1).join(', ') + ' and ' + diff.at(-1) : diff[0]}. ` : ''}Which answers should Goku keep?`,
            [{ label: 'Keep mine', value: 'mine' }, { label: "Keep the other phone's", value: 'theirs' }]);
          if (!keep) return;
          if (keep === 'theirs') { draft = null; toast("Kept the other phone's check-in"); return window.goku.render(); }
        }
      }
      await saveEntry('checkin', c, { id, day });
      toast(day === t ? 'Check-in saved' : 'Saved for ' + prettyDay(day));
      checkinDay = null; draft = null; window.goku.go('home');
    })],
    html: `<div class="row"><h1>Check-in</h1>${dayPicker(day, t, 'Check-in day')}</div>
    <p class="sub">${existing ? 'Already saved. Change anything and tap Update.' : 'About 30 seconds. There are no wrong answers.'}</p>
    <div class="cols"><div>
      <section class="card" style="margin-top:12px">
        <div class="q"><p class="lbl">Sleep the night before (hours)</p>${stepper('sleepH', c.sleepH, 'sleep')}</div>
        ${scale('sleepQ', 'Sleep quality', 'Awful', 'Great')}
        ${scale('fatigue', 'Tiredness', 'Fresh', 'Exhausted')}
        ${scale('stress', 'Stress', 'Calm', 'Very stressed')}
        ${scale('mood', 'Mood', 'Low', 'Great')}
        ${scale('fun', 'Fun at training lately', 'None', 'Loved it')}
      </section>
    </div><div>
      <section class="card"><p class="lbl">Anything sore? Tap the map or the list</p>
        ${await bodyMap(c.sore)}
        ${choices(AREAS.map(a => [a, a]), { attr: 'data-sore', sel: c.sore, multi: true, list: true, label: 'Sore areas' })}
      </section>
      ${care ? `<section class="card"><p class="lbl">Quick health check</p>
        ${yn('archPain', 'Back hurts when you arch?')}
        ${yn('techPain', 'Pain changing how you do a skill?')}
        ${yn('dizzy', 'Felt dizzy or faint?')}
        <p class="note">A "yes" shows a reminder to tell ${(ageOf(profile()) ?? 0) >= 18 ? 'your coach and your doctor' : 'a parent and your doctor'}. It never tells you to train through it.</p>
      </section>` : '<p class="note">Red flags and care checks are off. You can turn them on in Settings.</p>'}
    </div></div>`,
    bind(root) {
      const toggleSore = a => { c.sore = c.sore.includes(a) ? c.sore.filter(x => x !== a) : [...c.sore, a]; sync(); };
      function sync() {
        draft = { key, base, c };
        root.querySelectorAll('[data-area],[data-sore]').forEach(n => n.setAttribute('aria-pressed', c.sore.includes(n.dataset.area || n.dataset.sore)));
        root.querySelectorAll('[data-yn]').forEach(n => n.setAttribute('aria-pressed', !!c[n.dataset.yn] === !!+n.dataset.v));
        root.querySelector('[data-step="sleepH"] .num').textContent = c.sleepH;
      }
      root.addEventListener('input', e => { const k = e.target.dataset.sl; if (k) { c[k] = +e.target.value; sync(); } });
      root.addEventListener('click', e => {
        const area = e.target.closest('[data-area]'); if (area) return toggleSore(area.dataset.area);
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.dayshift) { checkinDay = addDays(day, +b.dataset.dayshift); if (checkinDay < addDays(t, -14)) checkinDay = addDays(t, -14); return window.goku.render(); }
        if (b.dataset.sore) toggleSore(b.dataset.sore);
        else if (b.dataset.yn) { c[b.dataset.yn] = !!+b.dataset.v; sync(); }
        else if (b.dataset.d && b.closest('[data-step="sleepH"]')) { c.sleepH = Math.min(14, Math.max(0, c.sleepH + +b.dataset.d * 0.5)); sync(); }
      });
      root.addEventListener('keydown', e => {
        const area = e.target.closest('[data-area]');
        if (area && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleSore(area.dataset.area); }
      });
    },
  };
}

// ---------- Week planner ----------
let weekPick = null; // the day open in the Week editor (0 = Sunday)
export async function weekView() {
  const p = profile();
  const nm = sessionNames(p);
  const plan = p.settings.weekPlan;
  const t = today(), ws = weekStart(t);
  if (weekPick === null) weekPick = weekday(t);
  const sessions = (await db.byIndexRange('entries', 'profileDay', [p.id, ws], [p.id, addDays(ws, 6)])).filter(e => e.type === 'session' || e.type === 'activity');
  const weekLoad = weeklyLoad(p, sessions, t).at(-1).value; // the same load as Stats (2.45)
  const h = m => round(m / 60, 2);
  const total = () => round(plan.reduce((a, d) => a + d.gym + d.vault, 0) / 60, 1);
  const dayH = i => plan[i].gym + plan[i].vault ? h(plan[i].gym + plan[i].vault) + 'h' : '–';
  // Week strip (2.2): tap a day, edit it below. Training days are filled, today is outlined.
  const strip = () => `<div class="wstrip" role="group" aria-label="Pick a day">${DOW.map((d, i) => `<button data-wd="${i}" class="${plan[i].gym + plan[i].vault ? 'train' : ''}${addDays(ws, i) === t ? ' now' : ''}"
      aria-pressed="${i === weekPick}" aria-label="${d}: ${plan[i].gym + plan[i].vault ? h(plan[i].gym + plan[i].vault) + ' hours' : 'rest day'}"><span>${d[0]}</span><b class="num">${dayH(i)}</b></button>`).join('')}</div>`;
  // Hours from one dropdown (2.45, review 80): every 15 minutes up to 4 hours. Anything longer gets − and + under the line.
  const LONG = 240, say = m => !m ? 'Rest day' : [m >= 60 ? `${Math.floor(m / 60)} hour${m < 120 ? '' : 's'}` : '', m % 60 ? `${m % 60} minutes` : ''].filter(Boolean).join(' ');
  const times = at => [...new Set([...Array.from({ length: LONG / 15 + 1 }, (_, i) => i * 15), at])].sort((a, b) => a - b).map(m => [m, say(m)]).concat(at > LONG ? [] : [['more', 'Longer than 4 hours…']]);
  const hours = (k, i, name) => `<p class="lbl" style="margin-top:10px">${esc(name)}</p>
      ${dropLine(`data-wh="${k}:${i}"`, say(plan[i][k]), { label: `${name} on ${DOW[i]}` })}
      ${plan[i][k] > LONG ? `<div class="row" style="margin-top:8px"><span class="sub">Change by 15 minutes</span>${stepper(k + ':' + i, h(plan[i][k]), name.toLowerCase() + ' on ' + DOW[i], ' h')}</div>` : ''}`;
  const editor = i => `<section class="card" id="wedit"><div class="row"><h2 style="margin:0">${DOW[i]}${addDays(ws, i) === t ? ' · today' : ''}</h2><span class="sub" id="rest">${plan[i].gym + plan[i].vault ? '' : 'Rest day'}</span></div>
      ${hours('gym', i, nm[0])}
      ${nm[1] || plan[i].vault ? hours('vault', i, nm[1] || 'Other') : ''}
      ${plan[i].gym + plan[i].vault ? `<label class="f" style="margin-top:8px"><span>Usually starts at (optional, for Fuel now)</span>
        <input type="time" id="wat" value="${plan[i].at != null ? String(Math.floor(plan[i].at / 60)).padStart(2, '0') + ':' + String(plan[i].at % 60).padStart(2, '0') : ''}"></label>` : ''}
      <p class="note">This is your usual week. It repeats.</p></section>`;
  return {
    cta: ['Log a session', () => logSession()],
    html: `${workSwitch(p, 'week')}<h1>Week</h1>
    <div class="grid" style="margin-top:12px">
      <section class="card"><p class="lbl">Planned</p><p class="big num" id="wtot" style="text-align:center">${total()} h</p></section>
      <section class="card"><p class="lbl">Load this week</p><p class="big num" style="text-align:center">${weekLoad.toLocaleString('en-US')}</p><p class="sub" style="text-align:center">minutes × effort</p></section>
    </div>
    <div id="wstrip">${strip()}</div>
    <div id="weditor">${editor(weekPick)}</div>`,
    bind(root) {
      const redraw = (i, focus) => { root.querySelector('#wtot').textContent = total() + ' h'; root.querySelector('#weditor').innerHTML = editor(i); root.querySelector('#wstrip').innerHTML = strip(); root.querySelector(focus)?.focus({ preventScroll: true }); };
      root.addEventListener('change', async e => {
        if (e.target.id !== 'wat') return;
        const m = /^(\d{2}):(\d{2})$/.exec(e.target.value);
        plan[weekPick].at = m ? +m[1] * 60 + +m[2] : null;
        await saveProfile(p); toast(m ? 'Start time saved' : 'Start time cleared');
      });
      root.addEventListener('click', guard(async e => {
        const pick = e.target.closest('[data-wd]');
        if (pick) { weekPick = +pick.dataset.wd; root.querySelector('#wstrip').innerHTML = strip(); root.querySelector('#weditor').innerHTML = editor(weekPick); return; }
        const chip = e.target.closest('[data-wh]');
        if (chip) {
          const [k, i] = chip.dataset.wh.split(':');
          return popout(chip, times(plan[+i][k]), plan[+i][k], async v => { plan[+i][k] = v === 'more' ? LONG + 15 : +v; await saveProfile(p); redraw(+i, `[data-wh="${k}:${i}"]`); }, { label: chip.getAttribute('aria-label') });
        }
        const b = e.target.closest('button[data-d]'); if (!b) return;
        const [k, i] = b.closest('[data-step]').dataset.step.split(':');
        plan[+i][k] = Math.min(600, Math.max(0, plan[+i][k] + +b.dataset.d * 15));
        await saveProfile(p);
        redraw(+i, plan[+i][k] > LONG ? `[data-step="${k}:${i}"] [data-d="${b.dataset.d}"]` : `[data-wh="${k}:${i}"]`);
      }));
    },
  };
}

// Log a new session, or edit an existing one (pass the entry).
const EFFORT = ['Rest', 'Very easy', 'Easy', 'Moderate', 'Somewhat hard', 'Hard', 'Hard', 'Very hard', 'Very hard', 'Very hard', 'Maximal']; // after Foster's 0-to-10 session scale
export function logSession(existing) {
  const p = profile();
  let day = existing?.day || today();
  const planned = p.settings.weekPlan[weekday(day)];
  const s = existing ? { ...existing.data } : { kind: planned.vault > planned.gym ? 'vault' : 'gym', minutes: planned.gym || planned.vault || 120, effort: 5 };
  const { el, close } = overlay(`<div class="row"><h1>${existing ? 'Edit session' : 'Log a session'}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="scroll">
      <div class="row" style="margin:8px 0"><span class="lbl" style="margin:0">Day</span><span id="dp"></span></div>
      ${sessionNames(p)[1] || s.kind === 'vault' ? `<div class="seg" role="group" aria-label="Session type"><button data-k="gym">${esc(sessionNames(p)[0])}</button><button data-k="vault">${esc(sessionNames(p)[1] || 'Other')}</button></div>` : ''}
      <div class="q"><p class="lbl">Minutes</p>${stepper('min', s.minutes, 'minutes')}</div>
      <div class="q"><p class="lbl">How hard was it overall?</p>
        ${slider('effort', s.effort, { min: 0, max: 10, label: 'Session effort', lo: '0 · Rest', hi: '10 · Maximal', words: EFFORT, show: true })}</div>
      <p class="sub" id="load"></p>
    </div>
    <button class="cta" id="save">Save</button>
    ${existing ? '<button class="cta2 danger" id="del" style="width:100%;margin-top:8px">Delete session</button>' : ''}`, { label: existing ? 'Edit session' : 'Log a session' });
  const draw = () => {
    el.querySelector('#dp').innerHTML = dayPicker(day, today(), 'Session day');
    el.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === s.kind));
    el.querySelector('[data-step="min"] .num').textContent = s.minutes;
    el.querySelector('#load').textContent = `Load: ${s.minutes} × ${s.effort} = ${s.minutes * s.effort}`;
  };
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.dataset.dayshift) { const nd = addDays(day, +b.dataset.dayshift); if (nd <= today() && nd >= addDays(today(), -60)) day = nd; }
    if (b.dataset.k) s.kind = b.dataset.k;
    if (b.dataset.d) s.minutes = Math.min(600, Math.max(15, Math.round((s.minutes + +b.dataset.d * 15) / 15) * 15));
    if (b.id === 'save') {
      await saveEntry('session', s, existing ? { id: existing.id, day, ts: existing.ts } : { day });
      close(); toast(existing ? 'Session updated' : 'Session saved'); window.goku.render(); return;
    }
    if (b.id === 'del' && await ask('Delete this session?', 'It will be removed from your training load.', [{ label: 'Delete', value: true, danger: true }])) {
      await deleteEntry(existing.id); close(); window.goku.render(); return;
    }
    draw();
  }));
  el.addEventListener('input', e => { if (e.target.dataset.sl === 'effort') { s.effort = +e.target.value; draw(); } });
  draw();
}

// ---------- History ----------
export async function historyView() {
  const cs = (await entries('checkin')).reverse();
  const ss = (await entries('session')).reverse();
  const acts = (await entries('activity')).reverse(); // logged through Quick Add or brought in from Health (2.15: listed here so they can be fixed)
  const p = profile(), all = await loggedEntries(p), t = today(), skills = on(p, 'skills') ? await skillList() : [];
  const balls = milestones(p, all, t, skills);
  const cal = calendarCard(p, all, t, skills), ym = shownMonth(), mon = monthWord(ym), inM = x => x.day.startsWith(ym); // the lists follow the calendar (2.20)
  const ciRows = (list, inDay) => list.map(c => `<li><span>${inDay ? 'Readiness' : prettyDay(c.day)}<br><span class="chain">${esc(c.data.sleepH)} h sleep${c.data.sore.length ? ' · sore: ' + c.data.sore.map(esc).join(', ') : ''}</span></span>
        <span class="row" style="gap:8px"><span class="num">${readiness(c.data, sleepTarget(p))}</span><button class="cta2" data-ci="${esc(c.day)}" aria-label="Edit check-in from ${prettyDay(c.day)}">Edit</button></span></li>`).join('');
  const ssRows = (list, inDay) => list.map(s => `<li><span>${inDay ? '' : prettyDay(s.day) + ' · '}${esc(kindName(p, s))}<br>
        <span class="chain">${esc(s.data.minutes)} min · effort ${esc(s.data.effort)}</span></span>
        <span class="row" style="gap:8px"><span class="num">${(s.data.minutes * s.data.effort).toLocaleString('en-US')}</span>
        <button class="cta2" data-edit="${esc(s.id)}" aria-label="Edit session from ${prettyDay(s.day)}">Edit</button></span></li>`).join('');
  const solo = all.filter(e => e.type === 'move').sort((a, b) => b.ts - a.ts), mM = solo.filter(inM);
  const mC = cs.filter(inM), mS = ss.filter(inM), mA = acts.filter(inM);
  const act = (b, close) => {
    if (b.dataset.ci) { close?.(); openCheckin(b.dataset.ci); }
    if (b.dataset.edit) { close?.(); logSession(ss.find(s => s.id === b.dataset.edit)); }
    if (b.dataset.act) { close?.(); editActivityById(b.dataset.act); }
    if (b.dataset.mvdel) deleteMove(b.dataset.mvdel).then(ok => ok && close?.());
    if (b.dataset.nday) { close?.(); import('./nutrition.js').then(m => m.openNutritionDay(b.dataset.nday)); }
  };
  // One day, everything together: training, food and the check-in.
  const openDay = day => {
    const dS = ss.filter(s => s.day === day), dA = acts.filter(a => a.day === day), dC = cs.filter(c => c.day === day), dM = solo.filter(e => e.day === day);
    const food = all.find(e => e.type === 'food' && e.day === day), n = food?.data.items?.length || 0;
    const { el, close } = overlay(`<div class="row"><h1>${prettyDay(day)}</h1><button class="cta2" data-close>Close</button></div>
      <div class="scroll"><section class="card"><p class="lbl">Training</p>${dS.length || dA.length || dM.length ? `<ul class="list">${ssRows(dS, true)}${moveRows(dM, true, p)}${activityRows(dA)}</ul>` : '<p class="sub">No training logged.</p>'}</section>
      ${on(p, 'nutrition') ? `<section class="card"><p class="lbl">Food</p><div class="row"><span class="${n ? '' : 'sub'}">${n ? `${n} food${n === 1 ? '' : 's'} logged` : 'No foods logged.'}</span><button class="cta2" data-nday="${esc(day)}" aria-label="Open nutrition for ${prettyDay(day)}">Open</button></div></section>` : ''}
      <section class="card"><p class="lbl">Check-In</p>${dC.length ? `<ul class="list">${ciRows(dC, true)}</ul>` : '<p class="sub">No check-in.</p>'}</section></div>`, { label: prettyDay(day) });
    el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) act(b, close); });
  };
  return {
    html: `${workSwitch(p, 'history')}<h1>History</h1>
    <div style="margin-top:12px">${cal}${ballsCard(balls)}</div>
    <section class="card"><p class="lbl">Check-ins · ${mon}</p>
      ${mC.length ? `<ul class="list">${ciRows(mC)}</ul>`
        : cs.length ? `<div class="empty"><p>No check-ins in ${mon}.</p></div>`
        : '<div class="empty"><h2>No check-ins yet</h2><p>Your daily check-ins show up here, with the readiness score for each day.</p></div>'}
    </section>
    <section class="card"><p class="lbl">Sessions · ${mon}</p>
      ${mS.length ? `<ul class="list">${ssRows(mS)}</ul>`
        : ss.length ? `<div class="empty"><p>No sessions in ${mon}.</p></div>`
        : '<div class="empty"><p>Log sessions with Quick Add or from Week. Each one adds to your training load.</p></div>'}
    </section>
    ${mA.length ? `<section class="card"><p class="lbl">Other training · ${mon}</p><ul class="list">${activityRows(mA)}</ul></section>` : ''}
    ${mM.length ? `<section class="card"><p class="lbl">Moves on their own · ${mon}</p><ul class="list">${moveRows(mM, false, p)}</ul></section>` : ''}
    <p class="note">Tap a day on the calendar to see everything from that day.</p>`,
    bind(root) {
      bindCalendar(root, p, all, t, skills, { onMonth: () => window.goku.render(), onDay: openDay });
      root.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('#cal')) act(b); });
    },
  };
}
