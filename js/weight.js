// Weight trend (2.10, review 6): every weigh-in is kept, and a smoothed trend line shows the
// direction, because day-to-day weight swings with water. Strength profiles only: the
// Gymnastics setup promises weight is never shown on any screen, chart or summary.
// Smoothing: John Walker, The Hacker's Diet, "Pencil and Paper" (fourmilab.ch/hackdiet):
// today's trend = yesterday's trend + a tenth of (today's weight − yesterday's trend);
// the first weigh-in starts the trend. A weigh-in after a gap of several days takes that many daily steps
// toward it (2.38, review 60: one step per weigh-in left the line far behind people who weigh in every few days).
import { esc, toast, overlay, sources, ask } from './ui.js';
import { profile, saveProfile, saveEntry, deleteEntry, entries, today, on } from './state.js';
import { weight, weightUnit, toLb } from './units.js';
import { addDays, prettyDay, daysBetween, dayKey, zoneOf } from './time.js';
import { isMinor } from './coach.js';

export const weightOn = p => p.kind === 'engine' && on(p, 'weight') && (!isMinor(p) || p.modules.weight === true);

// [{ day, lb, trend }] oldest first.
export function weightTrend(all) {
  const list = all.filter(e => e.type === 'weigh').sort((a, b) => a.day.localeCompare(b.day));
  let tr = null, last = null;
  return list.map(e => {
    const gap = last ? Math.max(1, daysBetween(last, e.day)) : 1; last = e.day;
    tr = tr == null ? e.data.lb : tr + (e.data.lb - tr) * (1 - 0.9 ** gap);
    return { day: e.day, lb: e.data.lb, trend: tr };
  });
}
// The trend on a day: the last value on or before it, else the first one after.
export const trendOn = (pts, day) => (pts.filter(x => x.day <= day).pop() || pts[0])?.trend ?? null;

const WEEKS = 4;
export function weightCard(p, all, t) {
  if (!weightOn(p)) return '';
  const pts = weightTrend(all), from = addDays(t, -7 * WEEKS + 1), shown = pts.filter(x => x.day >= from), u = weightUnit(p);
  const head = `<div class="row"><p class="lbl" style="margin:0">Weight trend</p><span class="sub">${WEEKS} weeks</span></div>`;
  const btns = `<div class="wtbtns"><button class="cta2" id="weighIn">+ Weigh-in</button><button class="cta2" id="weightHide">Hide</button></div>`;
  if (shown.length < 2) return `<section class="card wtrend">${head}
    <p class="sub" style="margin-top:8px">${pts.length ? 'One more weigh-in draws your trend line.' : 'Weigh in a few mornings a week, before eating, and the trend line shows where your weight is really heading.'}</p>${btns}</section>`;
  const W = 340, H = 130, P = 12, vals = shown.flatMap(x => [x.lb, x.trend]);
  const lo = Math.min(...vals) - 0.5, hi = Math.max(...vals) + 0.5;
  const X = d => P + (W - 2 * P) * daysBetween(from, d) / (7 * WEEKS - 1), Y = v => P + (H - 2 * P) * (hi - v) / (hi - lo);
  const dots = shown.map(x => `<circle cx="${X(x.day).toFixed(1)}" cy="${Y(x.lb).toFixed(1)}" r="3.5" class="wt-dot"/>`).join('');
  const line = shown.map((x, i) => `${i ? 'L' : 'M'}${X(x.day).toFixed(1)},${Y(x.trend).toFixed(1)}`).join(' ');
  const now = shown.at(-1).trend, then = shown[0].trend, diff = now - then;
  const change = Math.abs(diff) < 0.1 ? 'steady' : `${diff < 0 ? 'down' : 'up'} ${weight(Math.abs(diff), p)} ${u}`;
  const span = Math.max(1, Math.round(daysBetween(shown[0].day, t) / 7));
  // Where the trend points 4 weeks out (2.38, review 60, from the "Weight Tracking Mobile UX" shot on Dribbble):
  // only with a weigh-in in the last 7 days (2.40), 2+ weeks of weigh-ins, at least 4 of them, and a real change.
  const days = daysBetween(shown[0].day, shown.at(-1).day), ahead = addDays(t, 28);
  const pace = daysBetween(pts.at(-1).day, t) <= 7 && days >= 14 && shown.length >= 4 && Math.abs(diff) >= 0.1 ? now + (now - shown[0].trend) / days * daysBetween(shown.at(-1).day, ahead) : null;
  return `<section class="card wtrend">${head}
    <svg viewBox="0 0 ${W} ${H}" class="wtchart" role="img" aria-label="Weight trend ${change} over ${span} week${span === 1 ? '' : 's'}">${dots}<path d="${line}" class="wt-line"/></svg>
    <p style="margin:0"><b class="num">${weight(now, p)} ${u}</b> trend · ${change} in ${span} week${span === 1 ? '' : 's'}</p>
    ${pace != null ? `<p class="wtpace" style="margin:4px 0 0">At this pace: about <b class="num">${weight(pace, p)} ${u}</b> by ${prettyDay(ahead)}.</p>` : ''}
    <p class="sub" style="margin:4px 0 0">Dots are weigh-ins; the line is the trend. Daily ups and downs are mostly water. Last weigh-in: ${prettyDay(pts.at(-1).day)}.</p>
    ${btns}
    ${sources(['Trend: John Walker, <a href="https://www.fourmilab.ch/hackdiet/e4/pencilpaper.html" target="_blank" rel="noopener">The Hacker\'s Diet, “Pencil and Paper”</a> (each day moves the trend a tenth of the way to that day\'s weight; a gap of several days counts as that many days). The pace line assumes the last few weeks continue.'])}</section>`;
}

export function bindWeight(root, p, all) {
  root.querySelector('#weighIn')?.addEventListener('click', () => weighIn(p, all));
  root.querySelector('#weightHide')?.addEventListener('click', async () => {
    p.modules = { ...p.modules, weight: false }; await saveProfile(p);
    toast('Weight trend hidden. Turn it back on in Settings.'); window.goku.render();
  });
}

export function weighIn(p = profile(), all = []) {
  const last = weightTrend(all).at(-1)?.lb ?? p.about?.weightLb ?? null, t = today(p);
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Weigh-in</h1><button class="cta2" id="x" data-close>Close</button></div>
    <label class="f"><span>Today's weight (${weightUnit(p)})</span><input id="wv" inputmode="decimal" value="${last != null ? esc(weight(last, p)) : ''}"></label>
    <p class="note">Same time each day works best, like after waking up. A second weigh-in today replaces the first.</p>
    <p class="msg" id="wm" role="status"></p>
    <button class="cta" id="ok" style="margin-top:12px">Save</button>
    <div id="wpast"></div>`, { label: 'Weigh-in' });
  el.querySelector('#wv').focus();
  // Past weigh-ins (2.15): a wrong one can be fixed or deleted, so it doesn't bend the trend for weeks.
  entries('weigh', p).then(list => { const past = list.filter(e => e.day !== t).reverse().slice(0, 10); if (!past.length || !el.isConnected) return;
    el.querySelector('#wpast').innerHTML = `<p class="lbl" style="margin-top:20px;text-align:left">Earlier weigh-ins</p><ul class="list">${past.map(e => `<li><span>${prettyDay(e.day)}<br><span class="chain">${weight(e.data.lb, p)} ${weightUnit(p)}</span></span>
      <button class="cta2" data-fixw="${esc(e.id)}" aria-label="Edit weigh-in from ${prettyDay(e.day)}">Edit</button></li>`).join('')}</ul>`; });
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.dataset.fixw) { close(); return fixWeigh(p, b.dataset.fixw); }
    if (b.id !== 'ok') return;
    const lb = toLb(el.querySelector('#wv').value.replace(',', '.'), p);
    if (!(lb >= 30 && lb <= 800)) { el.querySelector('#wm').textContent = `That weight doesn't look right. Use ${weightUnit(p)}.`; return; }
    await logWeigh(p, lb, t);
    close(); toast('Weigh-in saved'); window.goku.render();
  });
}

// Fix or delete one earlier weigh-in (2.15). The profile's weight follows the newest weigh-in that is left.
async function fixWeigh(p, id) {
  const e = (await entries('weigh', p)).find(x => x.id === id); if (!e) return;
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Edit weigh-in</h1><button class="cta2" id="x" data-close>Close</button></div>
    <label class="f"><span>${prettyDay(e.day)} (${weightUnit(p)})</span><input id="wv" inputmode="decimal" value="${esc(weight(e.data.lb, p))}"></label>
    <p class="msg" id="wm" role="status"></p>
    <button class="cta" id="ok" style="margin-top:12px">Save</button>
    <button class="cta2 danger" id="del" style="width:100%;margin-top:8px">Delete</button>`, { label: 'Edit weigh-in' });
  const newest = async () => { const last = (await entries('weigh', p)).sort((a, b) => a.day < b.day ? -1 : 1).at(-1);
    // weightAt moves too, so the weight from setup is never turned back into the weigh-in that was just deleted
    if (last) p.about = { ...p.about, weightLb: last.data.lb, weightAt: last.ts }; else { const { weightAt, ...rest } = p.about || {}; p.about = rest; }
    await saveProfile(p); };
  el.addEventListener('click', async ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.id === 'del') { if (!await ask('Delete this weigh-in?', 'It leaves your weight trend.', [{ label: 'Delete', value: true, danger: true }])) return; await deleteEntry(e.id); await newest(); close(); toast('Weigh-in deleted'); return window.goku.render(); }
    if (b.id !== 'ok') return;
    const lb = toLb(el.querySelector('#wv').value.replace(',', '.'), p);
    if (!(lb >= 30 && lb <= 800)) { el.querySelector('#wm').textContent = `That weight doesn't look right. Use ${weightUnit(p)}.`; return; }
    await saveEntry('weigh', { lb: Math.round(lb * 10) / 10 }, { id: e.id, day: e.day, ts: e.ts }); await newest();
    close(); toast('Weigh-in saved'); window.goku.render();
  });
}

// One weigh-in per day; it also keeps the profile's weight current for the fuel ranges.
export async function logWeigh(p, lb, day = today(p)) {
  await saveEntry('weigh', { lb: Math.round(lb * 10) / 10 }, { id: p.id + ':weigh:' + day, day });
  p.about = { ...p.about, weightLb: Math.round(lb * 10) / 10, weightAt: Date.now() }; await saveProfile(p);
}

// A weight typed in setup or a coach question counts as a weigh-in too, once.
export async function syncWeigh(p, all) {
  const a = p.about || {};
  if (!weightOn(p) || !a.weightLb || !a.weightAt) return null;
  const day = dayKey(a.weightAt, p.dayEndsAt ?? 3, zoneOf(p));
  if (all.some(e => e.type === 'weigh' && (e.day === day || e.ts >= a.weightAt - 60000))) return null;
  return saveEntry('weigh', { lb: a.weightLb }, { id: p.id + ':weigh:' + day, day });
}
