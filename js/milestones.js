// Dragon Ball milestones: seven orbs, one to seven stars, each for a real achievement.
// Worked out from the log every time (nothing to drift); only "already celebrated" is saved.
import { w, W, skinOf, themeName, art, hasArt } from './skins.js';
import { THEMES } from './themes.js';
import { saveProfile, profile } from './state.js';
import { esc, toast } from './ui.js';
import { choices } from './coach.js';
import { prizesOf, prizeName, inSentence } from './rewards.js';
import { weekStart, prettyDay } from './time.js';
import { streak } from './insights.js';
import { restAllowance } from './homecards.js';

// [stars, title, how to earn]
const LIST = {
  engine: [[1, 'First session', 'Finish your first circuit.'], [2, '7 days in a row', 'Keep the streak going for a week.'],
    [3, () => `First ${w('power').toLowerCase()} record`, 'Beat your best reps on any exercise.'], [4, 'Weekly goal met', 'Train as many days as your weekly goal in one week.'],
    [5, '25 sessions', 'Finish 25 circuits.'], [6, '30 days in a row', 'Keep the streak going for 30 days.'], [7, '100 days logged', 'Log something on 100 different days.']],
  perf: [[1, 'First check-in', 'Do your first daily check-in.'], [2, '7 days in a row', 'Keep the streak going for a week.'],
    [3, 'First skill moved up', 'Move any skill up a stage.'], [4, 'Check-in week', 'Check in on 5 days in one week.'],
    [5, 'First competition-ready skill', 'Get a skill to competition-ready.'], [6, '30 days in a row', 'Keep the streak going for 30 days.'],
    [7, '100 days logged', 'Log something on 100 different days.']],
};

const nth = (list, n) => list.length >= n ? list[n - 1] : null;
// The first day some Sunday-to-Saturday week reached n items (pass distinct days to count days).
const firstWeekWith = (days, n) => {
  const per = {};
  for (const d of [...days].sort()) { const w = weekStart(d); if ((per[w] = (per[w] || 0) + 1) === n) return d; }
  return null;
};

// The first session that beat a best from an earlier session (rounds within one session don't count).
function firstRecord(sessions) {
  const best = {};
  for (const s of sessions) {
    const mine = {};
    for (const set of s.data.sets || []) for (const st of set.stages || []) {
      const k = set.exId + '|' + st.label;
      mine[k] = Math.max(mine[k] ?? 0, st.reps);
    }
    if (Object.entries(mine).some(([k, r]) => k in best && r > best[k])) return s.day;
    for (const [k, r] of Object.entries(mine)) best[k] = Math.max(best[k] ?? 0, r);
  }
  return null;
}

// A skill "moved up" only when a log entry follows a lower one; the starting stage isn't a move.
const firstMove = skills => skills.flatMap(k => (k.data.log || []).filter((l, i, log) => i > 0 && l.stage > log[i - 1].stage).map(l => l.day)).sort()[0] || null;

// Returns [{ stars, title, how, day }] with day = when it was earned, or null.
export function milestones(p, all, today, skills = []) {
  const days = [...new Set(all.map(e => e.day))].sort();
  const s = streak(all, today, restAllowance(p));
  const of = t => all.filter(e => e.type === t).sort((a, b) => a.day.localeCompare(b.day) || a.ts - b.ts);
  let got;
  if (p.kind === 'engine') {
    const sessions = of('session');
    // Counted in sessions, the same way Home's "This week: N of goal" counts them; no goal, no ball yet.
    got = [sessions[0]?.day, s.reached[7], firstRecord(sessions), p.about?.days ? firstWeekWith(sessions.map(x => x.day), +p.about.days) : null,
      nth(sessions, 25)?.day, s.reached[30], nth(days, 100)];
  } else {
    const checkins = of('checkin');
    const ready = skills.filter(k => k.data.event !== 'flex').flatMap(k => (k.data.log || []).filter(l => l.stage === 3).map(l => l.day)).sort()[0] || null;
    got = [checkins[0]?.day, s.reached[7], firstMove(skills), firstWeekWith(new Set(checkins.map(x => x.day)), 5), ready, s.reached[30], nth(days, 100)];
  }
  // A ball once celebrated stays gathered, even if what earned it (a skill, say) is later deleted.
  const kept = new Set(p.coach?.balls || []);
  return LIST[p.kind].map(([stars, title, how], i) => ({ stars, title: typeof title === 'function' ? title() : title, how, day: got[i] || null, earned: !!got[i] || kept.has(stars) }));
}

// Star layouts inside a 40×40 orb, one to seven stars.
const SPOTS = [[[20, 21]], [[14, 21], [26, 21]], [[20, 14], [14, 25], [26, 25]], [[14, 15], [26, 15], [14, 26], [26, 26]],
  [[20, 12], [12, 19], [28, 19], [15, 29], [25, 29]], [[13, 13], [20, 13], [27, 13], [13, 26], [20, 26], [27, 26]],
  [[20, 11], [12, 16], [28, 16], [20, 21], [12, 27], [28, 27], [20, 31]]];
const star = (x, y, r) => {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 5 * i - Math.PI / 2, d = i % 2 ? r * .45 : r; return `${(x + d * Math.cos(a)).toFixed(1)},${(y + d * Math.sin(a)).toFixed(1)}`; });
  return `<polygon points="${pts.join(' ')}"/>`;
};
// Dragon Balls (2.21): Rob's renders, glossy orange with red stars, or frosted grey until gathered.
export function ballSVG(stars, lit, px = 40) {
  // 2.36 (review 55): the Plain look shows numbered badges, no Dragon Balls.
  if (skinOf(profile()) === 'plain') return `<span class="pball${lit ? ' lit' : ''}" aria-hidden="true" style="width:${px}px;height:${px}px;font-size:${Math.round(px * .42)}px">${stars}</span>`;
  return `<img class="gball ${lit ? 'lit' : ''}" src="${art(`balls/${lit ? 'lit' : 'dim'}-${stars}.png`)}" alt="" aria-hidden="true" width="${px}" height="${px}">`;
}

export function ballsCard(list) {
  const n = list.filter(m => m.earned).length;
  return `<section class="card balls"><div class="row"><p class="lbl" style="margin:0">${esc(W('balls'))}</p><span class="num sub">${n} of 7</span></div>
    <div class="ballrow" role="img" aria-label="${n} of 7 ${esc(w('balls'))} gathered">${list.map(m => ballSVG(m.stars, m.earned, 36)).join('')}</div>
    <details class="fold"><summary class="sub">See all seven</summary><ul class="list">${list.map(m => `<li><span>${m.stars}★ ${esc(m.title)}<br><span class="chain">${m.day ? 'Gathered ' + prettyDay(m.day) : m.earned ? 'Gathered' : esc(m.how)}</span></span>
      ${m.earned ? '<b aria-label="gathered">✓</b>' : ''}</li>`).join('')}</ul></details>
    ${n === 7 ? '<p class="note">All seven gathered. Make a wish, then go set a new record.</p>' : ''}</section>`;
}

// Home: a one-time card for balls gathered since the last visit.
export function newBallsCard(p, list) {
  const seen = new Set(p.coach?.balls || []);
  const fresh = list.filter(m => m.earned && !seen.has(m.stars));
  if (!fresh.length) return '';
  return `<section class="card coachnote"><p class="lbl">${esc(W(fresh.length > 1 ? 'balls' : 'ball'))} gathered</p>
    <div class="ballrow">${fresh.map(m => ballSVG(m.stars, true, 44)).join('')}</div>
    <p>${fresh.map(m => `<b>${skinOf(profile()) === 'dbz' ? `${m.stars}-star ball` : `${W('ball')} ${m.stars}`}:</b> ${esc(m.title)}.`).join(' ')}</p>
    <button class="cta2" id="ballsSeen" data-stars="${fresh.map(m => m.stars).join(',')}" style="margin-top:10px;width:100%">Nice</button></section>`;
}

export function bindBalls(root, p) {
  root.querySelector('#ballsSeen')?.addEventListener('click', async e => {
    const add = e.target.dataset.stars.split(',').map(Number);
    p.coach = { ...(p.coach || {}), balls: [...new Set([...(p.coach?.balls || []), ...add])].sort() };
    await saveProfile(p); window.goku.render();
  });
}

// Shenron's wish (2.2): with all seven balls gathered, one wish, once. The wish is a reward
// inside the app: a hidden theme, an eternal aura, or a title beside your name.
export const WISHES = [['theme', 'A new theme', () => `Unlock the ${themeName("eternal", THEMES.eternal)} theme: emerald and wish gold.`], ['aura', 'An eternal aura', 'Your avatar keeps a shimmering aura every day.'],
  ['title', 'A title', '"Dragon Ball master" beside your name.']];
// The title wish follows the skin ("Headliner" under Encore).
const wishText = (k, d) => k === 'title' ? `"${W('master')}" beside your name.` : typeof d === 'function' ? d() : d;
// Alice's encore prize (2.33, reviews 47 and 48): at the finale she picks one real prize from the list a grown-up
// approved, then still makes her wish in the app. One encore, ever. Her claimed prize stays on Home for 14 days.
const encoreOn = p => p.who === 'alice' && !!p.encore;
let encSel = '';
function encoreHTML(p) {
  const e = p.encore;
  if (e.claimed) return `<div class="encore"><p class="lbl">Encore prize</p><p class="kprize">${esc(e.claimed.name)}</p>
    <p class="sub">Your encore prize is ${esc(inSentence(e.claimed.name))}. Show this to a grown-up.</p></div>`;
  const ok = prizesOf(p).filter(x => e.ok.includes(x.id));
  if (!ok.some(x => x.id === encSel)) encSel = '';
  return `<div class="encore"><h2>Your tour sold out!</h2>${ok.length
    ? `<p class="sub">Pick your encore prize. A grown-up approved these.</p>${choices(ok.map(x => [x.id, x.name]), { attr: 'data-pz', sel: [encSel], list: true, label: 'Encore prize' })}
      <button class="cta" id="encClaim">Claim this prize</button>`
    : '<p class="sub">Ask a grown-up to approve your encore prizes in Settings.</p>'}</div>`;
}
const recentClaim = p => encoreOn(p) && p.encore.claimed && Date.now() - p.encore.claimed.at < 14 * 86400000;
export function wishCard(p, list) {
  // 2.36 (review 55): after the wish, an unclaimed encore stays on the card until she claims it (it used to disappear for good).
  if (p.coach?.wish && (recentClaim(p) || (encoreOn(p) && !p.encore.claimed))) return `<section class="card wish">${hasArt(profile()) ? `<img class="shenron" src="${art('pose/shenron.png')}" alt="" width="240" height="240">` : ''}${encoreHTML(p)}</section>`;
  if (p.coach?.wish || list.filter(m => m.earned).length < 7) return '';
  // Shenron rises (2.21, Rob's render) in the Dragon Ball skin; other skins keep the row of charms.
  // The Eras look (2.28): the finale snake rises from the seven bracelets.
  const dbz = skinOf(profile()) === 'dbz', drawn = hasArt(profile());
  return `<section class="card wish"><p class="lbl">All seven ${esc(w('balls'))}</p>
    ${drawn ? `<img class="shenron" src="${art('pose/shenron.png')}" alt="${dbz ? 'Shenron rises from the seven Dragon Balls' : `${esc(W('wisher'))} rises from the seven ${esc(w('balls'))}`}" width="240" height="${dbz ? 358 : 240}">`
      : `<div class="ballrow" style="justify-content:center">${list.map(m => ballSVG(m.stars, true, 32)).join('')}</div>`}
    ${encoreOn(p) ? `${encoreHTML(p)}<p class="orwish">Then make a wish in the app.</p>` : `<p style="text-align:center;font-weight:700">${esc(W('wisher'))} ${skinOf(profile()) === 'dbz' ? 'appears' : 'is here'}. Make one wish.</p>`}
    <div class="moregrid">${WISHES.map(([k, n, d]) => `<button class="card pick" data-wish="${k}"><span><b>${n}</b><br><span class="sub">${esc(wishText(k, d))}</span></span></button>`).join('')}</div></section>`;
}
export function bindWish(root, p) {
  root.querySelectorAll('[data-pz]').forEach(b => b.addEventListener('click', () => {
    encSel = b.dataset.pz;
    root.querySelectorAll('[data-pz]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.pz === encSel)));
  }));
  root.querySelector('#encClaim')?.addEventListener('click', async () => {
    if (!encSel) return toast('Pick a prize first.');
    p.encore = { ...p.encore, claimed: { id: encSel, name: prizeName(p, encSel), at: Date.now() } };
    encSel = ''; await saveProfile(p); window.goku.render();
  });
  root.querySelectorAll('[data-wish]').forEach(b => b.addEventListener('click', async () => {
    p.coach = { ...(p.coach || {}), wish: b.dataset.wish };
    if (b.dataset.wish === 'theme') { p.settings.theme = 'eternal'; p.accent = '#e9c13b'; }
    await saveProfile(p); window.goku.render();
  }));
}
