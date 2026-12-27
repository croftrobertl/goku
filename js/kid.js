// Lennon's kid mode (2.32, reviews 44 and 45). He is 7: five body-weight moves, one round of about 10 minutes,
// a star for each finished move, one Dragon Ball per finished workout, and a wish (a prize a grown-up picks) at seven.
// The prize list is shared with Alice's encore (rewards.js, 2.33).
// Grown-ups reach everything else with the profile's passcode.
// Sources: KidsHealth "Strength Training" (body-weight moves, close supervision), AAP HealthyChildren "Strength Training"
// ("Stop lifting at once if pain is felt") and mealtime tips (food is not a reward), FitnessGram curl-up (instead of sit-ups),
// CDC children's guidelines (push-ups count as muscle-strengthening). Tips simplified from Cleveland Clinic form pages.
import { profile, saveProfile, today } from './state.js';
import { art } from './skins.js';
import { artOf } from './muscles.js';
import { overlay, esc, beep, unlockAudio, ask, keepAwake, speak } from './ui.js';
import { showLock } from './lock.js';
import { choices, flipChoice, shutChoice, keepFocus } from './coach.js';
import { prizesOf, prizeName, editPrizes } from './rewards.js';

export const kidOn = p => p?.who === 'lennon';
const grown = new Set(); // profiles a grown-up has opened this session (in memory, so a reload is kid mode again)
export const grownUp = p => grown.has(p.id);
export const backToKid = p => { grown.delete(p.id); };

const REPS = 8, HOLD = 20;
// Each step: [library id or null, name in a sentence, title, tip]. Push-ups and the plank have easier versions a grown-up picks.
const PUSH = [['wall-pushup', 'wall push-ups', 'Wall Push-ups'], ['knee-pushup', 'knee push-ups', 'Knee Push-ups'], ['pushup', 'push-ups', 'Push-ups']];
const PLANK = [['knee-plank', 'a knee plank', 'Knee Plank'], ['plank', 'a plank', 'Plank']];
const TIP = {
  push: 'Keep your body straight like a board.',
  curl: 'Lie on your back with your knees bent. Slide your hands forward, then lie back down.',
  squat: 'Point your knees at your toes, and keep your chest up.',
  plank: "Keep your body straight, and don't let your bottom sag.",
  jump: 'Jump up and spread out like a star, then land with your feet together.',
  dome: 'Stand on the middle of the dome and look at one spot. Hold a grown-up\'s hand if you wobble.',
  legs: 'Lie on your side with the ankle weights on. Lift your top leg 8 times, then roll over and do the other leg.',
  wheel: 'Kneel with your knees two big steps from a wall. Roll the wheel until it touches the wall. Then roll it back to you.',
  bars: 'Ask a grown-up to hold the bars still. Sit between them, push down, and lift your bottom up. Keep your feet on the floor.',
  vest: 'Ask a grown-up to help you put on the vest. Walk around until the circle reaches 0.',
};
// 2.37 (review 56): moves for the gear Lennon has, each only while it's on his equipment list.
const GEAR_STEPS = [
  ['dome', { key: 'dome', id: 'dome-balance', name: 'dome balance', title: 'Dome Balance', hold: HOLD, say: 'Balance on the dome' }],
  ['ankle', { key: 'legs', id: 'aw-side-leg-lift', name: 'leg lifts', title: 'Leg Lifts', reps: REPS * 2, per: REPS }],
  ['wheel', { key: 'wheel', id: 'ab-wheel', name: 'ab wheel rolls', title: 'Ab Wheel Rolls', reps: 6 }],
  ['pbars', { key: 'bars', id: 'bar-support', name: 'bar hold', verb: 'Do a', title: 'Bar Hold', hold: 10 }], // 2.48
  ['vest', { key: 'vest', id: 'vest-walk', name: 'vest walk', title: 'Vest Walk', hold: 120, walk: true }],
];
// The prize list lives in rewards.js (2.33, review 48); a grown-up picks one for the next wish.
const prizeText = (p, k) => k?.own || prizeName(p, k?.pick);

// Older profiles and new ones both get the same starting point, once.
export function ensureKid(p) {
  if (!kidOn(p) || p.kid) return false;
  p.kid = { balls: 0, push: 0, plank: 0, rounds: 1, prize: null, days: [] };
  p.lock.remember = 90; // review 45: the tablet remembers the passcode for 90 days
  return true;
}

function steps(p) {
  const k = p.kid, push = PUSH[k.push] || PUSH[0], plank = PLANK[k.plank] || PLANK[0];
  const one = [
    { key: 'jump', id: 'star-jump', name: 'star jumps', title: 'Star Jumps', reps: REPS }, // first, as the warm-up
    { key: 'push', id: push[0], name: push[1], title: push[2], reps: REPS },
    { key: 'curl', id: 'curl-up', name: 'curl-ups', title: 'Curl-ups', reps: REPS },
    { key: 'squat', id: 'bw-squat', name: 'squats', title: 'Squats', reps: REPS },
    { key: 'plank', id: plank[0], name: plank[1], title: plank[2], hold: HOLD },
    ...GEAR_STEPS.filter(([g]) => (p.about?.equipment || []).includes(g)).map(([, x]) => x),
  ];
  return k.rounds === 2 ? [...one, ...one] : one;
}
const line = s => s.walk ? `Do a ${s.hold / 60}-minute ${s.name}. ${TIP[s.key]}` : s.hold ? `${s.say || `${s.verb || 'Hold'} ${s.name}`} for ${s.hold} seconds. ${TIP[s.key]}`
  : s.per ? `Do ${s.per} ${s.name} with each leg. ${TIP[s.key]}` : `Do ${s.reps} ${s.name}. ${TIP[s.key]}`;
// About 2 minutes a move (five moves took about 10 minutes, review 44).
export const roundMinutes = p => 2 * steps({ ...p, kid: { ...p.kid, rounds: 1 } }).length;

// The tablet's own voice (no internet). It follows the app's sound setting.
function say(p, text) {
  if (p.settings?.sound !== false) speak(text);
}

const ball = (n, lit, px) => `<img src="${art(`balls/${lit ? 'lit' : 'dim'}-${n}.png`)}" alt="" width="${px}" height="${px}">`;
const row7 = n => `<div class="kballs" role="img" aria-label="${n} of 7 Dragon Balls">${[1, 2, 3, 4, 5, 6, 7].map(i => ball(i, i <= n, 40)).join('')}</div>`;
const stars = (got, of) => `<p class="kstars" role="img" aria-label="${got} of ${of} stars">${Array.from({ length: Math.ceil(of / (of > 7 ? 5 : 7)) }, (_, r) => { const w = of > 7 ? 5 : 7, n = Math.min(w, of - r * w), on = Math.max(0, Math.min(n, got - r * w));
  return `<span class="strow">${'★'.repeat(on)}<span class="off">${'★'.repeat(n - on)}</span></span>`; }).join('')}</p>`; // 2.49 (review 83): rows of five, so ten stars fit
const SAFE = '<p class="ksafe sub">A grown-up should be nearby. If anything hurts, stop and tell them.</p>';

// Home (review 45: Goku and one big button).
export function kidHome(p) {
  const k = p.kid;
  return { html: `<div class="kid">${k.balls >= 7 ? wishHTML(p)
    : `<img class="kpose big kcards-on" src="${art('pose/letstrain.png')}" alt="" width="240" height="240">${moveCards(p)}
    ${ballLine(p)}<button class="cta kgo" id="kidGo">${starsToday(p) ? 'Keep Going!' : "Let's train!"}</button>${row7(k.balls)}${stretchTime(p)}`}
    <p class="kgrown"><button class="link" id="kidGrown">Grown-ups</button></p></div>`,
  bind: root => {
    root.querySelector('#kidGo')?.addEventListener('click', () => kidRun(p));
    root.querySelector('#kidStretch')?.addEventListener('click', () => kidStretch(p));
    root.querySelector('#kidAgain')?.addEventListener('click', () => collectAgain(p));
    root.querySelector('#kidGrown').addEventListener('click', () => grownUps(p));
  } };
}

// Stretch Time (2.45, review 78): five easy stretches after the moves. They are extra, so no star or Dragon Ball waits for them.
const STRETCH = [['mountain-pose', 'Tall Mountain', 15, 'Stand tall like a mountain. Reach the top of your head up to the sky.'],
  ['knees-to-chest', 'Egg Hug', 15, 'Lie on your back. Hug your knees and make a round egg.'],
  ['lying-knee-rocks', 'Windshield Wipers', 20, 'Lie on your back with your knees bent. Rock your knees slowly from side to side.'],
  ['sphinx-pose', 'Sphinx', 15, 'Lie on your belly and lean on your arms. Lift your chest a little and look forward.'],
  ['final-rest', 'Sleeping Cat', 30, 'Lie on your back and close your eyes. Breathe slowly, like a sleeping cat.']];
const stretchTime = p => `<section class="card kstretch"><p class="lbl">Stretch Time</p><p class="sub">${p.kid.stretch === today(p) ? 'You did your stretches today. Great job!' : 'You can do five easy stretches after your moves.'}</p>
  <div class="kcards" role="list" aria-label="Stretches">${STRETCH.map(([id, n]) => `<div class="kcard" role="listitem">${artOf(id) ? `<img src="${artOf(id).end}" alt="" loading="lazy">` : ''}<b>${esc(n)}</b></div>`).join('')}</div>
  <button class="cta2" id="kidStretch" style="width:100%">${p.kid.stretch === today(p) ? 'Stretch again' : 'Start stretching'}</button></section>`;
async function kidStretch(p) {
  await unlockAudio(); if (document.getElementById('kidrun')) return; // a double tap
  keepAwake(true);
  let i = 0, left = 0, timer = null, over = false;
  const { el, close } = overlay('', { label: 'Stretch Time', id: 'kidrun' }); el.classList.add('kidrun');
  const inner = el.querySelector('.inner'), stop = () => { clearInterval(timer); timer = null; try { speechSynthesis.cancel(); } catch { /* none */ } };
  const done = () => { stop(); keepAwake(false); close(); window.goku.render(); };
  el.addEventListener('shut', () => { stop(); keepAwake(false); });
  const line = () => `${STRETCH[i][1]}. ${STRETCH[i][3]}`;
  function draw() {
    const [id, title, n, tip] = STRETCH[i], a = artOf(id);
    inner.innerHTML = over ? `<div class="kid"><img class="kpose" src="${art('pose/cheer.png')}" alt="" width="190" height="190"><h1>You did all five stretches!</h1><p class="sub">Your body feels loose and calm now.</p><button class="cta kgo" id="kYay">Yay!</button></div>`
      : `<div class="kid ksplit"><div><p class="kwhere">Stretch ${i + 1} of ${STRETCH.length}</p><h1>${esc(title)}</h1>${a ? `<div class="kfig"><img src="${a.end}" alt=""></div>` : ''}<p class="ktip">${esc(tip)}</p></div>
      <div><button class="kring" id="kTap" aria-label="${timer ? `${left} seconds left` : 'Start the stretch'}">${timer ? left : '▶'}</button>
      <p class="sub">${timer ? 'Keep breathing until the circle reaches 0.' : `Get into position, then tap the circle. Stretch for ${n} seconds.`}</p>
      <p><button class="link" id="kSay">🔊 Hear it again</button></p>${SAFE}<p><button class="link" id="kStop" data-close>Stop for today</button></p></div></div>`;
    inner.querySelector('#kTap')?.addEventListener('click', go);
    inner.querySelector('#kSay')?.addEventListener('click', () => say(p, line()));
    inner.querySelector('#kStop')?.addEventListener('click', done); inner.querySelector('#kYay')?.addEventListener('click', done);
    inner.querySelector('#kTap, #kYay')?.focus({ preventScroll: true });
  }
  function go() {
    if (timer) return; left = STRETCH[i][2];
    timer = setInterval(() => { left--; if (left <= 0) return next(); const r = inner.querySelector('#kTap'); if (r) { r.textContent = left; r.setAttribute('aria-label', `${left} seconds left`); } }, 1000);
    draw();
  }
  function next() {
    stop(); beep(1046, 140, 2);
    if (i + 1 < STRETCH.length) { i++; draw(); return say(p, line()); }
    over = true; p.kid = { ...p.kid, stretch: today(p) }; saveProfile(p); draw(); say(p, 'You did all five stretches. Great job!');
  }
  draw(); say(p, line());
}

// Today's moves as big picture cards (2.36, review 55, from the kids' design app on Dribbble). After today's workout they
// turn gold, each with a star. 2.38 (review 60): all of them at once as a sticker sheet, with a count above.
// 2.40 (review 61): today's stars are kept, so stopping and coming back picks up at the next move. A new day starts fresh.
const starsToday = p => p.kid.today?.day === today(p) ? Math.min(p.kid.today.done, steps(p).length) : 0;
const NUMBER = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'];
// The next Dragon Ball, counting down today's moves (2.40, review 61).
function ballLine(p) {
  const n = p.kid.balls, left = steps(p).length - starsToday(p), name = `${NUMBER[n]}-star Dragon Ball`;
  return `<div class="kroad">${ball(n + 1, true, 64)}<span>${left ? `${left} more move${left === 1 ? '' : 's'} to your<br>${name}!` : `Your ${name}<br>is ready!`}</span></div>`;
}
function moveCards(p) {
  const done = (p.kid.days || []).includes(today(p));
  const one = steps({ ...p, kid: { ...p.kid, rounds: 1 } }), got = starsToday(p), all = steps(p).length;
  return `<p class="kcount">${done && !got ? `All ${one.length} moves done today!` : `Today's moves: ${got} of ${all} done.`}</p><div class="kcards${one.length % 3 === 1 ? ' four' : ''}" role="list" aria-label="${done && !got ? "Today's moves, all done" : "Today's moves"}">${one.map((s, n) => { const a = s.id && artOf(s.id);
    return `<div class="kcard${(done && !got) || n < got ? ' done' : ''}" role="listitem">${a ? `<img src="${a.end}" alt="" loading="lazy">` : ''}<b>${esc(s.title)}</b><span class="kcs" aria-hidden="true">★</span></div>`; }).join('')}</div>`;
}

function wishHTML(p) {
  const prize = prizeText(p, p.kid.prize);
  return `<img class="kpose" src="${art('pose/shenron.png')}" alt="Shenron rises from the seven Dragon Balls" width="200" height="298">
    <h1>You found all seven! Shenron is here.</h1>
    ${prize ? `<p class="sub">Your wish is:</p><p class="kprize">${esc(prize)}</p><p class="sub">Show this to a grown-up.</p>`
      : '<p class="kprize">Ask a grown-up to choose your prize.</p>'}
    <button class="cta kgo" id="kidAgain">Collect them again</button>`;
}

// 2.36 (review 55): starting over asks first, so one tap can't erase the wish before a grown-up has seen it.
async function collectAgain(p) {
  const prize = prizeText(p, p.kid.prize);
  const go = await ask('Start a new set of seven?', prize ? `Your wish, ${esc(prize)}, goes away. Did a grown-up see it?` : 'Your seven Dragon Balls go away, and you start again.',
    [{ label: 'Yes, start again', value: 'yes' }]);
  if (go !== 'yes') return;
  p.kid = { ...p.kid, balls: 0, prize: null };
  await saveProfile(p); window.goku.render();
}

// The workout: one move per screen, a tap for each rep, a big star after each move, a Dragon Ball at the end.
async function kidRun(p) {
  await unlockAudio(); if (document.getElementById('kidrun')) return; // a double tap
  const list = steps(p);
  let got = starsToday(p), i = Math.min(got, list.length - 1), count = 0, phase = got >= list.length ? 'star' : 'move', timer = null, left = 0;
  keepAwake(true); // the screen stays on through the vest walk and the holds (2.40, review 61)
  const { el, close } = overlay('', { label: 'Workout', id: 'kidrun' });
  el.classList.add('kidrun');
  const inner = el.querySelector('.inner');
  const stop = () => { clearInterval(timer); timer = null; try { speechSynthesis.cancel(); } catch { /* none */ } };
  const done = () => { stop(); keepAwake(false); close(); window.goku.render(); };
  el.addEventListener('shut', () => { stop(); keepAwake(false); }); // someone switched profiles
  function draw() {
    const s = list[i], a = s && s.id && artOf(s.id);
    if (phase === 'move') inner.innerHTML = `<div class="kid ksplit"><div>
      <p class="kwhere">Move ${i + 1} of ${list.length}</p><h1>${esc(s.title)}</h1>
      ${a ? `<div class="kfig"><img src="${a.end}" alt=""></div>` : ''}
      <p class="ktip">${esc(TIP[s.key])}</p></div>
      <div><button class="kring" id="kTap" aria-label="${s.hold ? (timer ? `${left} seconds left` : 'Start the hold') : `Count one. ${count} of ${s.reps} so far`}">${s.hold ? (timer ? left : '▶') : count}</button>
      <p class="sub">${s.walk ? (timer ? 'Keep walking until the circle reaches 0.' : `Put on the vest, then tap the circle. Walk for ${s.hold / 60} minutes.`) : s.hold ? (timer ? 'Hold it until the circle reaches 0.' : `Get into position, then tap the circle. Hold for ${s.hold} seconds.`) : `Tap the circle after each one. You get a star at ${s.reps}.`}</p>
      <p><button class="link" id="kSay">🔊 Hear it again</button></p>${SAFE}
      <p><button class="link" id="kStop">Stop for today</button></p></div></div>`;
    else if (phase === 'star') inner.innerHTML = `<div class="kid">
      <p class="kwhere">Move ${i + 1} of ${list.length}</p><p class="kbigstar" aria-hidden="true">★</p><h1>You earned a star!</h1>
      <p class="sub">You finished the ${esc(s.key === 'plank' ? 'plank' : s.name)}.</p>${stars(got, list.length)}
      <button class="cta kgo" id="kNext">${i + 1 < list.length ? `Next: ${esc(list[i + 1].title)}` : 'Finish'}</button></div>`;
    else inner.innerHTML = `<div class="kid">
      <img class="kpose" src="${art('pose/cheer.png')}" alt="" width="190" height="190">${stars(got, list.length)}
      ${ball(p.kid.balls, true, 120)}<h1>You found the <span class="nw">${p.kid.balls}-star</span> Dragon Ball!</h1>${row7(p.kid.balls)}
      <p class="sub">${p.kid.balls >= 7 ? 'You have all seven. It is time for your wish!' : `Find ${7 - p.kid.balls} more to make a wish.`}</p>
      <button class="cta kgo" id="kYay">Yay!</button></div>`;
    inner.querySelector('#kTap')?.addEventListener('click', tap);
    inner.querySelector('#kSay')?.addEventListener('click', () => say(p, line(s)));
    inner.querySelector('#kStop')?.addEventListener('click', done);
    inner.querySelector('#kNext')?.addEventListener('click', next);
    inner.querySelector('#kYay')?.addEventListener('click', done);
    inner.querySelector('#kTap, #kNext, #kYay')?.focus({ preventScroll: true });
  }
  function star() { stop(); got++; phase = 'star'; p.kid = { ...p.kid, today: { day: today(p), done: got } }; saveProfile(p); beep(1046, 140, 2); draw(); }
  function tap() {
    const s = list[i];
    if (s.hold) {
      if (timer) return;
      left = s.hold;
      timer = setInterval(() => { left--; if (left <= 0) star(); else { const r = inner.querySelector('#kTap'); if (r) { r.textContent = left; r.setAttribute('aria-label', `${left} seconds left`); } } }, 1000);
      draw(); return;
    }
    count++; beep(660, 60);
    if (count >= s.reps) star(); else { const r = inner.querySelector('#kTap'); r.textContent = count; r.setAttribute('aria-label', `Count one. ${count} of ${s.reps} so far`); }
  }
  let finished = false; // 2.36 (review 55): a fast double tap on Finish counts once
  async function next() {
    if (i + 1 < list.length) { i++; count = 0; phase = 'move'; draw(); say(p, line(list[i])); return; }
    if (finished) return; finished = true;
    const { today: _, ...kid } = p.kid; // the day's stars became a Dragon Ball
    p.kid = { ...kid, balls: Math.min(7, p.kid.balls + 1), days: [...(p.kid.days || []), today(p)].slice(-200) };
    await saveProfile(p); phase = 'ball'; beep(880, 180, 3); draw();
  }
  draw(); if (phase === 'move') say(p, line(list[i]));
}

// Grown-ups: the passcode, then the prize, the levels and the full app.
async function grownUps(p) {
  const ok = await showLock(p, { mode: p.lock.pin ? 'verify' : 'create', cancellable: true, noLater: true });
  if (!ok || !p.lock.pin) return; // "Add a passcode later" doesn't open the grown-up area
  const k = p.kid;
  const sel = { prize: k.prize?.pick || '', push: String(k.push), plank: String(k.plank), rounds: String(k.rounds) };
  const { el, close } = overlay('', { label: 'Grown-ups', id: 'kidgrown' });
  const inner = el.querySelector('.inner');
  const draw = () => { inner.innerHTML = `<h1>Grown-ups</h1>
    <p class="lbl">Prize for the next wish</p><p class="sub">${esc(p.name)} sees it only when all seven Dragon Balls are gathered.</p>
    ${choices(prizesOf(p).map(x => [x.id, x.name]), { attr: 'data-prize', sel: [sel.prize], list: true, label: 'Prize' })}
    <p style="text-align:center"><button class="link" id="kgEdit">Edit the prize list</button></p>
    <p class="lbl" style="margin-top:16px">Push-ups</p>${choices([['0', 'Against a wall'], ['1', 'On the knees'], ['2', 'Full push-ups']], { id: 'kpush', attr: 'data-kpush', sel: [sel.push], label: 'Push-ups' })}
    <p class="lbl">Plank</p>${choices([['0', 'On the knees'], ['1', 'On the toes']], { id: 'kplank', attr: 'data-kplank', sel: [sel.plank], label: 'Plank' })}
    <p class="lbl">Rounds</p>${choices([['1', `One round, about ${roundMinutes(p)} minutes`], ['2', `Two rounds, about ${2 * roundMinutes(p)} minutes`]], { id: 'krounds', attr: 'data-krounds', sel: [sel.rounds], label: 'Rounds' })}
    <button class="cta" id="kgSave" style="margin-top:16px">Save</button>
    <button class="cta2" id="kgFull" style="margin-top:10px">Open the full app</button>
    <p style="text-align:center"><button class="link" data-close>Close</button></p>`; };
  draw();
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-close')) return close();
    if (b.id === 'kgEdit') { if (await editPrizes(p, () => saveProfile(p))) { if (!prizesOf(p).some(x => x.id === sel.prize)) sel.prize = ''; draw(); } inner.querySelector('#kgEdit')?.focus(); return; }
    if (b.dataset.open) { flipChoice(b.dataset.open); return keepFocus(inner, draw); }
    for (const [key, at] of [['prize', 'prize'], ['push', 'kpush'], ['plank', 'kplank'], ['rounds', 'krounds']]) {
      const v = b.dataset[at]; if (v === undefined) continue;
      sel[key] = v; if (key !== 'prize') shutChoice('k' + key);
      keepFocus(inner, draw);
      return;
    }
    if (b.id === 'kgSave' || b.id === 'kgFull') {
      const prize = sel.prize ? { pick: sel.prize } : null;
      p.kid = { ...p.kid, prize, push: +sel.push, plank: +sel.plank, rounds: +sel.rounds };
      await saveProfile(p);
      if (b.id === 'kgFull') grown.add(p.id);
      close(); window.goku.render();
    }
  });
}
