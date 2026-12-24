// Stretch sets and ready-made sets (2.45, review 77): stretches, yoga and Pilates played one after another.
// Each side is timed, moves done in reps wait for a tap, and what was done is logged as one activity.
// Review 78: a big picture, seconds left, the second side turned around, a voice. Review 79: This Hurts.
import { profile, saveEntry, saveProfile, today } from './state.js';
import { esc, overlay, ask, toast, guard, beep, unlockAudio, keepAwake, announce, speak, hush } from './ui.js';
import { CARE, moveById, nameIn } from './moves.js';
import { SRC } from './library.js';
import { artOf, stretches } from './muscles.js';
import { stepPics } from './steppics.js';
import { secs } from './moverun.js';
import { breathing, cycleSecs, breathAt, drawCircle, CIRCLE } from './breath.js';
import { steadyOn, steadyNote, steadyMark, asIs, CUE } from './steady.js';

const GAP = 8, REP = 5; // seconds to change position, and a rough length for one rep, only used to estimate minutes
const KIND = { mobility: ['stretch', 'Stretching', 2, 'Stretch'], yoga: ['yoga', 'Yoga', 3, 'Pose'], pilates: ['pilates', 'Pilates', 4, 'Exercise'] }; // activity, its name, effort, what one move is called
export const srcLinks = list => (list || []).map(i => SRC[i]).filter(Boolean).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`);

// Step pictures (2.46): each step is a button. A tap shows that step's drawing in the move's picture spot; a second tap brings the normal drawing back.
// The move page uses these too. cap is the line under the drawing that says what is shown.
export const stepList = (list, pics) => `<ol class="steps tapsteps">${list.map((t, i) => `<li><button class="stepb" data-step="${i}" data-pic="${esc(pics[i])}" aria-pressed="false" aria-label="Step ${i + 1}: show its picture. ${esc(t)}">${esc(t)}</button></li>`).join('')}</ol>`;
export function stepTap(root, b, img, cap = null) {
  const list = [...root.querySelectorAll('.stepb')], on = b.getAttribute('aria-pressed') !== 'true', box = img.closest('.figs, .mrunpic');
  const put = i => { list.forEach((x, k) => x.setAttribute('aria-pressed', k === i));
    img.dataset.own ??= img.getAttribute('src'); img.dataset.alt ??= img.alt; if (cap) cap.dataset.own ??= cap.textContent;
    img.onerror = i < 0 ? null : () => put(-1); // not fetched yet and offline: the normal drawing comes back
    img.src = i < 0 ? img.dataset.own : list[i].dataset.pic; if (img.dataset.alt) img.alt = i < 0 ? img.dataset.alt : `${img.dataset.alt.split(':')[0]}: step ${i + 1}`;
    if (cap) cap.textContent = i < 0 ? cap.dataset.own : `Step ${i + 1} of ${list.length}.`;
    box.classList.toggle('stepon', i >= 0); };
  put(on ? list.indexOf(b) : -1);
  if (on) box.scrollIntoView({ block: 'nearest' }); // the drawing may be above the screen when the list is long
}

// A breathing move done in rounds runs on the clock, so nobody has to tap with their eyes closed.
const timed = x => x.secs || (breathing(x.id) ? x.reps * cycleSecs(x.id) : 0);
const itemSecs = x => (timed(x) || x.reps * REP) * (x.sides || 1);
// flow: one lead-in before the first pose, and none between poses.
export const setSecs = (items, flow = false) => items.reduce((a, x) => a + itemSecs(x) + (flow ? 0 : GAP * (x.sides || 1)), flow ? GAP : 0);
export const setMinutes = items => Math.max(1, Math.round(setSecs(items) / 60));
const long = n => n >= 60 && n % 60 === 0 ? `${n / 60} minute${n === 60 ? '' : 's'}` : `${n} seconds`;
export const amount = x => (x.secs ? long(x.secs) : breathing(x.id) ? `${x.reps} breaths` : `${x.reps} times`) + (x.sides === 2 ? ' each side' : '');
// One entry per side, in order.
const stepsOf = items => items.flatMap((x, i) => Array.from({ length: x.sides || 1 }, (_, s) => ({ ...x, i, side: x.sides === 2 ? s + 1 : 0 }))).filter(x => moveById(x.id));

// ---------- Moves that hurt ----------
export const hurtList = p => p.settings.hurt || [];
async function setHurt(p, ids) { if (ids.length) p.settings.hurt = ids.slice(-60); else delete p.settings.hurt; await saveProfile(p); }
// Asks once, before the set, about every move that hurt last time. Returns the moves to play, or null to stay out.
async function askHurt(p, items, kind) {
  const bad = [...new Set(items.map(x => x.id).filter(id => hurtList(p).includes(id)))]; if (!bad.length) return items;
  const names = bad.map(id => nameIn(moveById(id), kind)), one = bad.length === 1;
  const r = await ask(one ? `${names[0]} hurt last time` : `${bad.length} moves hurt last time`, one ? 'Do you want to leave it out today?' : `${esc(names.join(', '))}. Do you want to leave them out today?`,
    [{ label: one ? 'Leave It Out' : 'Leave Them Out', value: 'out' }, { label: one ? 'Keep It This Time' : 'Keep Them This Time', value: 'keep' }, { label: one ? 'It Is Fine Now' : 'They Are Fine Now', value: 'fine' }]);
  if (!r) return null;
  if (r === 'fine') await setHurt(p, hurtList(p).filter(id => !bad.includes(id)));
  return r === 'out' ? items.filter(x => !bad.includes(x.id)) : items;
}

// ---------- Playing a set ----------
// rounds: a sun salutation says which round this is. flow: breath by breath, with a lead-in only before the first pose.
// after: { name, open } for the set that follows this one well (2.46). It is named once, when this set is saved.
export async function playSet({ name, kind = 'mobility', items, flow = false, rounds = 0, after = null }) {
  const can = () => !window.goku.busy && !document.getElementById('moverun');
  if (!items.length || !can()) return;
  const p = profile(), play = await askHurt(p, items, kind); if (!play || !can() || profile()?.id !== p.id) return;
  const steps = stepsOf(play); if (!steps.length) return toast('Every move in this set is left out.');
  window.goku.busy = true; unlockAudio(); keepAwake(true);
  const [act, , effort, word] = KIND[kind], total = play.length, startedAt = Date.now(), steady = steadyOn(p), per = rounds ? (items.length - 1) / rounds : 0;
  let at = 0, phase = 'ready', from = Date.now(), held = 0, worked = 0, closed = false, voice = p.settings.setVoice === true, letGo = false; // ready, on, paused, tap (waiting for reps)
  const done = new Set(); // the items finished, not skipped
  const { el, close } = overlay(`<div class="row"><button class="cta2" id="mx" data-close>Close</button><button class="cta2" id="svoice"></button><button class="cta2" id="mdone">Finish</button></div>
    <div class="scroll mrun" id="sbody"></div>
    <div class="row runfoot"><button class="cta2" id="sback">Back</button><button class="cta2" id="sskip">Skip</button><button class="cta2" id="shurt">This Hurts</button></div>`, { label: name, id: 'moverun' });
  el.classList.add('setrun');
  const $ = s => el.querySelector(s), put = (s, v) => { const n = $(s); if (n && n.textContent !== v) n.textContent = v; };
  const cur = () => steps[at], passed = () => held + (phase === 'paused' ? 0 : (Date.now() - from) / 1000), gap = () => flow && at ? 0 : GAP;
  const say = text => { if (voice) speak(text); };
  const drawVoice = () => { put('#svoice', voice ? 'Voice: On' : 'Voice: Off'); $('#svoice').setAttribute('aria-pressed', voice); };
  // "Round 1 of 3": the first standing pose belongs to the first round. A pose left out because it hurt ends the count.
  const where = s => { if (!rounds || total !== items.length) return `${word} ${s.i + 1} of ${total}`;
    const r = s.i ? Math.ceil(s.i / per) : 1; return `Round ${r} of ${rounds} · ${word} ${r === 1 ? s.i + 1 : s.i - (r - 1) * per} of ${r === 1 ? per + 1 : per}`; };
  let was = 'on';
  function show() { // a new move or side
    const s = cur(), m = moveById(s.id), art = s.pic ? { end: s.pic, one: true } : artOf(m.id), next = steps[at + 1], title = nameIn(m, kind), circle = breathing(m.id);
    const cue = steady ? (steadyMark(p, m.id) ? 'Ask first. ' + CUE : steadyNote(p, m.id) || (stretches(m.id) && !asIs(m.id) ? CUE : '')) : '';
    const sp = art ? stepPics(m.id) : null; // 2.46: with a drawing on screen, a step shows its own picture there
    const how = `<details class="show"${art || flow || circle ? '' : ' open'}><summary><b>How to do it</b></summary>${sp ? stepList(m.steps, sp) : `<ol class="steps">${m.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`}</details>`;
    $('#sbody').innerHTML = `<p class="sub scount" data-raw>${where(s)}</p><h1 data-raw>${esc(title)}</h1>
      ${s.side ? `<p class="sside"><b>${s.side === 1 ? 'First side' : 'Second side'}</b></p>` : ''}
      ${s.note ? `<p class="snote" data-raw>${esc(s.note)}</p>` : ''}${cue ? `<p class="scue" data-raw>${esc(cue)}</p>` : ''}
      ${art ? `<div class="mrunpic${art.one ? ' one' : ''}${s.side === 2 ? ' flip' : ''}" aria-hidden="true">${art.one ? '' : `<img src="${art.start}" alt="">`}<img src="${art.end}" alt=""></div>` : how}
      <button class="tap mtap${circle ? ' breathe' : ''}" id="mtap"><span>${circle ? CIRCLE : ''}<span class="reps num" id="mn"></span><span class="sub" id="mhint" data-raw></span></span></button>
      <p class="sub snext" id="snext" data-raw>${next ? next.i === s.i ? 'Next: the other side' : `Next: ${esc(nameIn(moveById(next.id), kind))}` : 'This is the last one.'}</p>
      ${CARE[m.id] ? `<details class="care"><summary><b>Safety</b></summary><p>${esc(CARE[m.id])}</p></details>` : ''}${art ? how : ''}`;
    $('#sback').disabled = at === 0; $('.mrun').scrollTop = 0;
    const side = s.side ? s.side === 1 ? ', first side' : ', second side' : '', text = `${title}${side}. ${amount({ ...s, sides: 1 })}.`;
    announce(text); say(flow && at ? title : `${letGo ? 'Gently let go. ' : ''}${at ? 'Next: ' : ''}${text}`); letGo = false;
    draw();
  }
  const clock = n => n < 60 ? String(n) : secs(n);
  function draw() {
    const s = cur(), t = passed(), circle = breathing(s.id); let big, hint;
    const left = () => Math.max(1, Math.ceil(timed(s) - (phase === 'paused' ? held : t))), unit = n => n < 60 ? `second${n === 1 ? '' : 's'} left` : 'left';
    if (phase === 'tap') { big = String(s.reps); hint = `Do ${s.reps}${s.side ? ' on this side' : ''}. Tap here when you are done.`; }
    else if (phase === 'ready') { big = String(Math.max(1, Math.ceil(gap() - t))); hint = s.side === 2 ? 'Switch sides.' : 'Get into position.'; }
    else if (phase === 'on') { big = clock(left()); hint = circle && !s.secs ? `${unit(left())}. Breath ${breathAt(s.id, t).round} of ${s.reps}. Tap to pause.` : `${unit(left())}. Tap to pause.`; }
    else { big = was === 'on' ? clock(left()) : String(Math.max(1, Math.ceil(gap() - held))); hint = 'Paused. Tap to go on.'; }
    put('#mn', big); put('#mhint', hint);
    if (circle && phase !== 'paused') drawCircle(el, s.id, t, { still: phase !== 'on' });
    $('#mtap').setAttribute('aria-label', phase === 'tap' ? `Done with ${s.reps}` : phase === 'paused' ? 'Go on' : 'Pause');
    $('#mtap').classList.toggle('waiting', phase === 'ready' || phase === 'paused');
  }
  function begin() { const s = cur(); held = 0; from = Date.now(); phase = timed(s) ? 'on' : 'tap'; beep(988, 160, 1); if (!flow || !at) say('Begin.'); draw(); }
  function arrive() { held = 0; from = Date.now(); phase = 'ready'; show(); if (!gap()) begin(); }
  function next(finished) {
    const s = cur();
    if (finished) { worked += timed(s) || s.reps * REP; if (!steps.some((x, i) => i > at && x.i === s.i)) done.add(s.i); }
    if (at === steps.length - 1) return end(true);
    letGo = finished && !!timed(s); at++; arrive();
  }
  function leaveOut() { const i = cur().i; while (at < steps.length - 1 && steps[at].i === i) at++; return steps[at].i === i ? end(true) : arrive(); } // the whole move, both sides
  const pause = () => { if (phase !== 'on' && phase !== 'ready') return; held = passed(); was = phase; phase = 'paused'; hush(); draw(); };
  const tick = setInterval(() => {
    if (closed) return;
    if (phase === 'ready' && passed() >= gap()) begin();
    else if (phase === 'on' && passed() >= timed(cur())) { beep(1320, 160, 2); next(true); }
    if (!closed && (phase === 'ready' || phase === 'on')) draw();
  }, 200);
  const hidden = () => { if (document.hidden) pause(); }; // the clock can't know what happened while the phone was away
  document.addEventListener('visibilitychange', hidden);
  el.addEventListener('shut', () => { closed = true; clearInterval(tick); hush(); document.removeEventListener('visibilitychange', hidden); }); // someone switched profiles
  async function end(keep) {
    if (closed) return; closed = true; clearInterval(tick); document.removeEventListener('visibilitychange', hidden);
    const mins = Math.max(1, Math.round(Math.min((Date.now() - startedAt) / 60000, (worked + GAP * (flow ? 1 : steps.length)) / 60 || 1)));
    const saving = keep && worked > 0;
    try { if (saving) await saveEntry('activity', { kind: act, name: name.slice(0, 40), minutes: mins, effort }, { id: `set-${p.id}-${startedAt}`, day: today(), ts: startedAt }); }
    finally { hush(); keepAwake(false); window.goku.busy = false; close(); window.goku.render(); window.goku.idle?.(); }
    if (saving) { say('You are done. Well done.'); toast(`Saved: ${name}, ${done.size} of ${total} done, ${mins} minute${mins === 1 ? '' : 's'}.${after ? ` Do this next: ${after.name}.` : ''}`, after ? 12000 : 5000, after ? ['Open It', after.open] : null); }
  }
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b || closed) return; unlockAudio();
    if (b.dataset.step) return stepTap(el, b, $('.mrunpic img:last-child'));
    if (b.id === 'mtap') { if (phase === 'tap') return next(true); if (phase === 'paused') { from = Date.now(); phase = was; return draw(); } return pause(); }
    if (b.id === 'svoice') { voice = !voice; drawVoice(); if (voice) speak('The voice is on.'); else hush(); if (voice) p.settings.setVoice = true; else delete p.settings.setVoice; return saveProfile(p); }
    if (b.id === 'sback' && at) { at--; return arrive(); }
    if (b.id === 'sskip') return leaveOut();
    if (b.id === 'shurt') {
      const id = cur().id, m = moveById(id); pause(); hush();
      await setHurt(p, [...hurtList(p).filter(x => x !== id), id]); if (closed) return;
      for (let i = steps.length - 1; i > at; i--) if (steps[i].id === id && steps[i].i !== cur().i) steps.splice(i, 1); // later rounds leave it out too
      toast(`Stopped. Goku will ask before it shows ${nameIn(m, kind)} again. See a doctor if the pain is strong or does not go away.`, 6000);
      return leaveOut();
    }
    if (b.id === 'mdone') return end(true);
    if (b.id === 'mx') {
      if (!worked) return end(false);
      pause();
      const r = await ask('Save what you did?', `You did ${done.size} of ${total}.`, [{ label: 'Save it', value: 'save' }, { label: "Don't save", value: 'drop' }]);
      return r === 'save' ? end(true) : r === 'drop' ? end(false) : undefined;
    }
  }));
  drawVoice(); arrive();
}
