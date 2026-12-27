// Training calendar (2.3): a month grid in History. Each day shows what happened:
// trained, rest, something else logged, a new record (engine) or skill stage (gymnastics),
// and the days a Senzu bean saved the streak.
import { w, W } from './skins.js';
import { esc, GLY } from './ui.js';
import { addDays, weekStart, prettyDay } from './time.js';
import { streak, trainedOn, scoreOf, scoreKey } from './insights.js';
import { restAllowance } from './homecards.js';

let shown = null; // 'YYYY-MM' of the month on screen

const monthName = ym => new Date(ym + '-01T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shift = (ym, n) => { const d = new Date(ym + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };

// A day's record: any set that beat every earlier one for that exercise and stage.
function recordDays(all) {
  const best = {}, out = new Set();
  for (const s of all.filter(e => e.type === 'session' && e.data.sets).sort((a, b) => a.day.localeCompare(b.day) || a.ts - b.ts))
    for (const set of s.data.sets) for (const st of set.stages || []) {
      const k = scoreKey(set.exId, st), n = scoreOf(st);
      if (best[k] > 0 && n > best[k]) out.add(s.day); // a skipped version has no score to beat (2.49)
      if (best[k] == null || n > best[k]) best[k] = n;
    }
  return out;
}

function states(p, all, t, skills) {
  const by = {};
  const add = (d, k) => (by[d] ||= new Set()).add(k);
  for (const e of all) add(e.day, e.type === 'rest' ? 'rest' : 'log');
  for (const d of trainedOn(all)) add(d, 'train');
  for (const d of recordDays(all)) add(d, 'rec');
  for (const s of skills) for (const l of s.data.log || []) if (l.stage > 0) add(l.day, 'rec');
  for (const d of streak(all, t, restAllowance(p)).savedDays) add(d, 'bean');
  return by;
}

const words = (st, kind) => [st.has('train') && 'trained', st.has('rest') && !st.has('train') && 'rest day', st.has('log') && !st.has('train') && 'logged',
  st.has('rec') && (kind === 'perf' ? 'skill stage' : 'new record'), st.has('bean') && w('savedBy')].filter(Boolean);

function grid(p, by, t) {
  const ym = shown, first = ym + '-01', start = weekStart(first);
  const cells = [];
  for (let d = start, i = 0; i < 42; d = addDays(d, 1), i++) {
    if (i >= 35 && d.slice(0, 7) !== ym) break;
    const st = by[d] || new Set(), inMonth = d.slice(0, 7) === ym, w = words(st, p.kind);
    const cls = [st.has('train') ? 'tr' : st.has('rest') ? 'rs' : st.has('log') ? 'lg' : '', st.has('bean') ? 'bn' : '', d === t ? 'now' : '', inMonth ? '' : 'out', d > t ? 'fut' : ''].filter(Boolean).join(' ');
    cells.push(`<button class="cd ${cls}" data-cd="${d}" aria-label="${esc(prettyDay(d))}: ${w.length ? w.join(', ') : 'nothing logged'}"${inMonth ? '' : ' tabindex="-1"'}>
      <span class="num">${+d.slice(8)}</span>${st.has('rec') ? '<i class="rec" aria-hidden="true">★</i>' : ''}${st.has('bean') ? '<i class="bean" aria-hidden="true"></i>' : ''}</button>`);
  }
  const days = Object.keys(by).filter(d => d.startsWith(ym));
  const trained = days.filter(d => by[d].has('train')).length;
  return `<div class="row"><button class="cta2" data-cal="-1" aria-label="Previous month">${GLY.left}</button><h2 style="margin:0">${monthName(ym)}</h2>
      <button class="cta2" data-cal="1" aria-label="Next month"${ym >= t.slice(0, 7) ? ' disabled' : ''}>${GLY.right}</button></div>
    <div class="calgrid" role="group" aria-label="${monthName(ym)}">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<span class="cw" aria-hidden="true">${x}</span>`).join('')}${cells.join('')}</div>
    <p class="sub" id="calday" role="status" style="text-align:center">${trained} training day${trained === 1 ? '' : 's'} · ${days.length} day${days.length === 1 ? '' : 's'} with anything logged</p>`;
}

export function calendarCard(p, all, t, skills = []) {
  if (!shown || shown > t.slice(0, 7)) shown = t.slice(0, 7);
  const by = states(p, all, t, skills);
  return `<section class="card cal" id="cal" data-t="${t}">${grid(p, by, t)}
    <p class="calkey sub"><span class="ck"><span class="cd tr" aria-hidden="true"></span>trained</span> <span class="ck"><span class="cd rs" aria-hidden="true"></span>rest</span> <span class="ck"><span class="cd lg" aria-hidden="true"></span>logged</span>
      <span class="ck"><span class="reck" aria-hidden="true">★</span>${p.kind === 'perf' ? 'skill stage' : 'record'}</span> <span class="ck"><span class="cd bn" aria-hidden="true"><i class="bean"></i></span>${W('beanSave')}</span></p></section>`;
}

// History's lists follow the month on the calendar (2.20, review 10).
export const shownMonth = () => shown;
export const monthWord = ym => new Date(ym + '-01T12:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

// onMonth: the month changed (History redraws its lists). onDay: a day with something logged was tapped.
export function bindCalendar(root, p, all, t, skills = [], { onMonth, onDay } = {}) {
  const card = root.querySelector('#cal'); if (!card) return;
  const by = states(p, all, t, skills);
  card.addEventListener('click', e => {
    const nav = e.target.closest('[data-cal]');
    if (nav) {
      shown = shift(shown, +nav.dataset.cal);
      if (onMonth) return onMonth();
      const key = card.querySelector('.calkey').outerHTML; card.innerHTML = grid(p, by, t) + key; (card.querySelector(`[data-cal="${nav.dataset.cal}"]:not([disabled])`) || card.querySelector('[data-cal]:not([disabled])'))?.focus(); return; } // Chi-Chi 2: the arrow just pressed can be disabled at the current month
    const d = e.target.closest('[data-cd]'); if (!d) return;
    const w = words(by[d.dataset.cd] || new Set(), p.kind);
    if (onDay && by[d.dataset.cd]) return onDay(d.dataset.cd);
    card.querySelector('#calday').textContent = `${prettyDay(d.dataset.cd)}: ${w.length ? w.join(', ') : 'nothing logged'}`;
  });
}
