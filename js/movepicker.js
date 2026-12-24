// Library helpers (1.8): the "?" explanation for any exercise, and a searchable picker that
// adds catalog exercises to the person's circuit library.
import { MOVES, GROUPS, EQUIP, LEVELS, moveById, searchMoves, suggestMoves, CARE, careParts, VARIATIONS, stageEvent, PATHS } from './moves.js';
import { GEAR_NOTE, VEST_MINOR, MOVE_SRC } from './gear.js';
import { isMinor } from './coach.js';
import { artOf, muscleMap, muscleLine } from './muscles.js';
import { profile, saveEntry, entries } from './state.js';
import { dropLine, setDrop, popout } from './compact.js';
import { movesOn } from './plan.js';
import { routineOn } from './routine.js';
import { stagesFor, skillFor, setMoveStage } from './skills.js';
import { startMove, moveLogs, moveNumbers } from './moverun.js';
import { videosFor } from './videos.js';
import { srcLinks, stepList, stepTap } from './setrun.js';
import { stepPics } from './steppics.js';
import { steadyNote, steadyMark } from './steady.js';
import { esc, overlay, guard, toast, sources, ask } from './ui.js';

// Circuit groups for each catalog group.
const SLOT = { push: 'push', pull: 'pull', legs: 'legs', core: 'core', power: 'power', cardio: 'power', mobility: 'joints', yoga: 'joints', pilates: 'joints' };
// The starter library's names, so its exercises get a "?" too. Names from before 2.46 stay, so older profiles and history still match.
const ALIAS = { 'perfect pushup': 'pushup', 'push-up': 'pushup', 'trx row': 'trx-row', 'db goblet squat': 'goblet-squat', 'hanging leg raise': 'hanging-leg-raise',
  'db push press': 'db-push-press', 'playset pull-up': 'pullup', 'trx chest press': 'trx-chest-press', 'db row': 'db-row',
  'db reverse lunge': 'reverse-lunge', 'pike pushup': 'pike-pushup', 'pike push-up': 'pike-pushup', 'headstand at the wall': 'tripod-headstand', 'prone y-t-w raise': 'ytw', 'bodyweight squat': 'bw-squat',
  'split squat': 'split-squat', 'dead bug': 'dead-bug', 'broad jump': 'broad-jump', 'copenhagen plank': 'copenhagen' };
// An old "Bridge (back bend)" was saved under the id that is the hip lift now (2.45): its name says which one it is.
export const moveFor = ex => ex?.moveId === 'bridge-pose' && /back ?bend/i.test(ex.name || '') ? moveById('wheel') : moveById(ex?.moveId) || moveById(ALIAS[String(ex?.name || '').trim().toLowerCase()])
  || MOVES.find(m => m.name.toLowerCase() === String(ex?.name || '').trim().toLowerCase()) || null;

// ---------- Saved moves and circuits (2.44, review 72) ----------
// Every move is open to everyone. Save only keeps it on the person's own Saved list; it never changes a workout.
// Moves added before 2.44 count as saved and stay in the circuits. Starter moves and the routine's are in circuits, not saved.
export const isSaved = e => e.data.saved ?? (e.data.order === 999 && !e.id.startsWith('routine-'));
export const inCircuit = e => e.data.circuit !== false && !CARE[moveFor(e.data)?.id]; // 2.45 (review 77): never one with a safety note
// Moves with a safety note (headstands, forearm stand, crow) are not offered for circuits: they don't belong in a timed, tired round.
const SLOTS = ['push', 'pull', 'legs', 'core'];
// When someone has two copies of a move, every screen picks the same one: a saved one first, then their order.
export const byChoice = (a, b) => isSaved(b) - isSaved(a) || (a.data.order ?? 999) - (b.data.order ?? 999) || a.data.name.localeCompare(b.data.name) || a.id.localeCompare(b.id);
const copiesOf = (lib, id) => lib.filter(e => moveFor(e.data)?.id === id).sort(byChoice);
export const ownFor = (lib, id) => copiesOf(lib, id)[0] || null;
const keepOwn = (e, change) => saveEntry('exercise', { ...e.data, ...change }, { id: e.id, day: e.day, ts: e.ts });
async function setOwn(m, change) {
  const e = ownFor(await entries('exercise'), m.id);
  return e ? keepOwn(e, change) : saveEntry('exercise', { ...moveData(m), saved: false, circuit: false, ...change }, { day: '1970-01-01' });
}

// Off takes every copy of the move out of the circuits; on puts their own one in.
async function setCircuit(m, on) {
  if (on) return setOwn(m, { circuit: true });
  for (const e of copiesOf(await entries('exercise'), m.id)) if (inCircuit(e)) await keepOwn(e, { circuit: false });
}

export const equipName = k => EQUIP.find(e => e[0] === k)?.[1] || k;
const groupName = k => GROUPS.find(g => g[0] === k)?.[1] || k;
export const howBtn = (id, name) => `<button class="how" data-how="${esc(id)}" aria-label="How to do ${esc(name)}">?</button>`;

// What comes before and after a skill (2.45, review 77). Links only: they set no goal and never say to move up.
const pathLinks = id => { const at = PATHS.filter(l => l.includes(id)); if (!at.length) return '';
  const card = (m, word) => m ? `<button class="cta2 pathcard" data-path="${m.id}">${artOf(m.id) ? `<img src="${artOf(m.id).end}" alt="">` : ''}<span><small>${word}</small>${esc(m.name)}</span></button>` : '';
  const near = d => [...new Set(at.map(l => l[l.indexOf(id) + d]).filter(Boolean))].map(moveById).filter(Boolean)[0];
  return `<div class="paths">${card(near(-1), 'Comes before')}${card(near(1), 'Comes after')}</div>`; };

// Who should skip a move, in one line; the rest folds behind More (2.45, review 78).
const safety = id => { const [lead, more] = careParts(id); return !lead ? '' : `<div class="care"><p><b>Safety:</b> ${esc(lead)}</p>${more ? `<details><summary>More</summary><p>${esc(more)}</p></details>` : ''}</div>`; };
// The same page can be named twice, once by hand and once by the library: each address shows once.
const onceEach = list => { const seen = new Set(); return list.filter(h => { const u = /href="([^"]+)"/.exec(h)?.[1]?.replace(/\/$/, '') || h; return !seen.has(u) && seen.add(u); }); };

// The "?" popup (2.4): the drawings first, then the muscles it works, then the steps.
// Details (level, equipment, the drawings' credits) sit last, in small print.
export function showMove(id, { onAdd = null, added = false, onEdit = null, extra = '', addWord = 'Add to my library' } = {}) {
  const m = moveById(id); if (!m) return;
  const art = artOf(m.id), sp = art ? stepPics(m.id) : null; // 2.46: a tap on a step shows that step's drawing
  const steps = list => `<ol class="steps">${list.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`;
  const pic = (src, alt) => `<img src="${src}" alt="${esc(alt)}" loading="lazy">`;
  const p = profile(), full = movesOn(p) && !added && !onAdd, busy = window.goku?.busy; // Lennon's grown-up side keeps the page as it was
  const vids = full ? videosFor(m.id) : [], event = full ? stageEvent(m) : null;
  const { el, close } = overlay(`<div class="row mhead"><h1 style="text-align:left" data-raw>${esc(m.name)}</h1><button class="cta2" id="x" data-close>Close</button></div>
    ${full && !busy ? `<div class="mactions"><button class="cta" id="mvStart">Start</button>${vids.length ? '<button class="cta2" id="mvWatch">Watch the video</button>' : ''}<button class="cta2" id="mvSave" aria-pressed="false">Save</button></div>` : ''}
    <div class="scroll">
      ${/* 2.9: real drawings only; without one, the muscle map and steps carry the how-to */ ''}${art?.one ? `<div class="figs art one"><figure>${pic(art.end, `${m.name}: the position`)}${sp ? '<figcaption class="stepcap"></figcaption>' : ''}</figure></div>` : art ? `<div class="figs art">
        <figure>${pic(art.start, `${m.name}: start position`)}<figcaption>1 · Start</figcaption></figure>
        <figure>${pic(art.end, `${m.name}: finish position`)}<figcaption${sp ? ' class="stepcap"' : ''}>2 · Finish</figcaption></figure></div>` : ''}
      ${art?.note ? `<p class="note" style="text-align:center">${esc(art.note)}</p>` : ''}
      ${full ? pathLinks(m.id) : ''}
      ${full ? '<div id="mvNums"></div>' : ''}
      ${event ? `<div class="mstage">${dropLine('id="mvStage"', 'Not set yet', { lead: 'Where am I?' })}</div>` : ''}
      ${steadyNote(p, m.id) ? `<p class="easy" data-raw><b>${steadyMark(p, m.id) || 'Go easy'}:</b> ${esc(steadyNote(p, m.id))}</p>` : ''}
      ${safety(m.id)}
      ${m.dose ? `<p class="dose" data-raw><b>How much:</b> ${esc(m.dose)}.${m.extra ? `<br><b>Handy to have:</b> ${esc(m.extra)}.${/block/.test(m.extra) && !/book/.test(m.extra) ? ' Thick books work as blocks.' : ''}` : ''}</p>` : ''}
      ${sp ? stepList(m.steps, sp) : steps(m.steps)}
      <p class="tipline"><b>Tip:</b> ${esc(m.tip)}</p>
      <div class="musmap" id="musmap"></div>
      ${muscleLine(m.id)}
      ${GEAR_NOTE[m.equip] ? `<p class="note">${esc(GEAR_NOTE[m.equip])}${m.equip === 'vest' && profile() && (isMinor(profile()) || profile().who === 'lennon') ? ' ' + esc(VEST_MINOR) : ''}</p>` : ''}
      ${(VARIATIONS[m.id] || []).map(v => `<section class="mvar"><h2 data-raw>Harder: ${esc(v.name)}</h2><p><b>${esc(v.note)}</b></p>
        <div class="figs art one"><figure>${pic(v.pic, `${v.name}: finish position`)}</figure></div>${steps(v.steps)}</section>`).join('')}
      ${extra}${full ? '<div id="mvHist"></div><div id="mvOwn"></div>' : ''}
      ${m.mode === 'hold' ? `<p class="note">${['cardio', 'power'].includes(m.group) ? 'Done for time' : 'Held for time'}, not counted in reps.</p>` : ''}
      <p class="note">${esc(LEVELS[m.level])} · ${esc(equipName(m.equip))}. Start light and slow. Sore muscles are normal; sharp pain means stop.</p>
      ${sources([...onceEach([...(MOVE_SRC[m.id] || []), ...srcLinks(m.src)]), ...(art && !art.start.includes('/gpt/') ? ['Drawings: <a href="https://github.com/everkinetic/data" target="_blank" rel="noopener">Everkinetic</a>, CC BY-SA 4.0.'] : []),
        'Muscle map: OpenStax, T. Kebert and umimeto.org, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>, recolored.'])}
    </div>
    ${onAdd ? `<button class="cta" id="addMove" ${added ? 'disabled' : ''}>${added ? 'In your library' : addWord}</button>` : ''}
    ${onEdit ? '<button class="cta2" id="editMove" style="width:100%">Edit weights and versions</button>' : ''}`, { label: m.name });
  if (full) el.classList.add('movepage');
  // The person's own part of the page: Saved or not, their stage, their numbers, and whether circuits use it.
  let own = null, skill = null;
  const fill = async () => {
    const [lib, logs, sk] = await Promise.all([entries('exercise'), moveLogs(m.id), event ? skillFor(m.id) : null]);
    if (!el.isConnected || profile()?.id !== p.id) return;
    own = ownFor(lib, m.id); skill = sk;
    const inC = copiesOf(lib, m.id).some(inCircuit);
    const save = el.querySelector('#mvSave'), on = !!own && isSaved(own);
    if (save) { save.textContent = on ? 'Saved' : 'Save'; save.setAttribute('aria-pressed', on); }
    if (event) setDrop(el.querySelector('#mvStage'), stagesFor(event)[skill?.data.stage] || 'Not set yet');
    el.querySelector('#mvNums').innerHTML = moveNumbers(logs, p);
    el.querySelector('#mvOwn').innerHTML = busy ? '' : `${p.kind === 'engine' && !routineOn(p) && SLOTS.includes(SLOT[m.group]) && (!CARE[m.id] || inC) ? `<label class="toggle"><span>Use in my circuits</span><input type="checkbox" id="mvCirc" ${inC ? 'checked' : ''}></label>` : ''}
      ${own ? '<button class="cta2" id="mvEdit" style="width:100%">Edit weights and versions</button>' : ''}`;
    if (own && p.kind === 'engine') { const { historyFor } = await import('./engine.js'), h = await historyFor(own); if (el.isConnected) el.querySelector('#mvHist').innerHTML = h; }
  };
  if (full) { fill(); el.addEventListener('moved', fill); }
  let changed = false;
  const leave = () => { close(); if (changed && !window.goku.busy) window.goku.render(); };
  el.addEventListener('change', guard(async e => {
    if (e.target.id !== 'mvCirc') return;
    await setCircuit(m, e.target.checked); changed = true;
    toast(e.target.checked ? 'Your circuits can use it now.' : 'Your circuits leave it out now.'); await fill();
    el.querySelector('#mvCirc')?.focus({ preventScroll: true });
  }));
  muscleMap(m.id).then(svg => { const box = el.querySelector('#musmap'); if (box) { box.innerHTML = svg; box.hidden = !svg; } });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') leave();
    if (b.dataset.step) return stepTap(el, b, el.querySelector('.stepcap').previousElementSibling, el.querySelector('.stepcap'));
    if (b.id === 'mvStart') return startMove(m.id);
    if (b.dataset.path) { leave(); return showMove(b.dataset.path); }
    if (b.id === 'mvWatch') {
      if (navigator.onLine === false) return toast('The video needs the internet. Try again when you are online.');
      const v = vids.length === 1 ? vids[0][1] : await ask('Which video?', '', vids.map(([label, value]) => ({ label, value })));
      if (v) window.open('https://www.youtube.com/watch?v=' + v, '_blank', 'noopener');
      return;
    }
    if (b.id === 'mvSave') {
      const on = !(own && isSaved(own)); await setOwn(m, { saved: on }); changed = true; await fill();
      return toast(on ? 'Saved. Find it at the top of Moves.' : 'Taken off your Saved list. Your weights and records stay.');
    }
    if (b.id === 'mvStage') { const at = skill?.data.stage ?? 'none';
      return popout(b, [['none', 'Not set yet'], ...stagesFor(event).map((s, i) => [i, s])], at, async v => { if (v === String(at)) return; // "Not set yet" clears it, after asking
        if (await setMoveStage(m, event, v === 'none' ? at : +v, skill)) { changed = true; await fill(); } }, { label: 'Where am I?' }); }
    if (b.id === 'mvEdit') { const { editExercise } = await import('./engine.js'); leave(); return editExercise(own); }
    if (b.id === 'addMove') { await onAdd(m); close(); }
    if (b.id === 'editMove') { close(); onEdit(); }
  }));
}

export const moveData = m => ({ name: m.name.slice(0, 40), slot: SLOT[m.group] || 'core', module: null, order: 999, mode: m.mode,
  moveId: m.id, stages: m.chain.map(label => ({ label, load: null })) });
export async function addMove(m) {
  // Added to a past workout (2.44): the workout needs its own copy, which is neither saved nor put in circuits.
  if (movesOn(profile())) return setOwn(m, {});
  const e = await saveEntry('exercise', moveData(m), { day: '1970-01-01' });
  // Circuits draw from push, pull, legs and core; the rest are warm-up and cool-down moves.
  toast(['push', 'pull', 'legs', 'core'].includes(m.group) ? `${m.name} added to your library` : `${m.name} added. Circuits use push, pull, legs and core, so use it to warm up or cool down.`, 4000);
  return e;
}

// The picker: a search box, group and equipment drop-downs, and results grouped into
// collapsible sections until you type.
// With onPick (2.8.1, Edit session's "Add an exercise"), Add hands the move back instead of only saving it to the library.
export function pickMove({ onCustom, have = [], onPick = null } = {}) {
  const p = profile();
  const owned = ['bw', 'wall', 'bench', ...(p.about?.equipment || [])];
  const f = { q: '', group: '', equip: '' };
  if (onPick) have = [];
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">${onPick ? 'Add to this session' : 'Add exercise'}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <label class="f"><span>Search</span><input id="q" type="search" placeholder="e.g. squat, chest, band" autocomplete="off" enterkeyhint="search"></label>
    <div class="pills sugg" id="sugg" aria-label="Suggestions"></div>
    <div class="row" style="gap:8px;margin-top:8px">
      <label class="f" style="flex:1;margin:0"><span>Group</span><select id="grp"><option value="">All groups</option>${GROUPS.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
      <label class="f" style="flex:1;margin:0"><span>Equipment</span><select id="eq"><option value="">Any</option>${p.about?.equipment ? '<option value="have">What I have (from setup)</option>' : ''}${EQUIP.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
    </div>
    <p class="sub" id="count" role="status" style="margin-top:8px"></p>
    <div class="scroll" id="res"></div>
    ${onPick ? '' : '<button class="cta2" id="custom" style="width:100%;margin-top:8px">Create your own exercise</button>'}`, { label: 'Add exercise' });
  const row = m => `<li><span><b>${esc(m.name)}</b><br><span class="chain">${esc(LEVELS[m.level])} · ${esc(equipName(m.equip))}${have.includes(m.id) ? ' · in your library' : ''}</span></span>
    <span class="row" style="gap:6px">${howBtn(m.id, m.name)}<button class="cta2" data-add="${m.id}" ${have.includes(m.id) ? 'disabled' : ''} aria-label="Add ${esc(m.name)}">${have.includes(m.id) ? 'Added' : 'Add'}</button></span></li>`;
  const draw = () => {
    const list = searchMoves({ q: f.q, group: f.group, equip: f.equip === 'have' ? '' : f.equip, have: f.equip === 'have' ? owned : null });
    if (!f.q.trim()) list.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name)); // typed searches keep best-match order
    el.querySelector('#sugg').innerHTML = [...(list.suggest ? [[`Did you mean ${list.suggest}?`, list.suggest]] : []), ...suggestMoves(f.q).map(s => [s, s])]
      .map(([label, s]) => `<button data-sugg="${esc(s)}">${esc(label)}</button>`).join('');
    el.querySelector('#count').textContent = `${list.length} of ${MOVES.length} exercises`;
    el.querySelector('#res').innerHTML = !list.length ? '<div class="empty"><p>Nothing matches. Try another word or set Equipment to Any.</p></div>'
      : f.q || f.group ? `<ul class="list">${list.map(row).join('')}</ul>`
      : GROUPS.map(([k, n]) => { const g = list.filter(m => m.group === k); return g.length ? `<details class="card fold grp"><summary class="lbl">${esc(n)} · ${g.length}</summary><ul class="list">${g.map(row).join('')}</ul></details>` : ''; }).join('');
  };
  el.addEventListener('input', e => { if (e.target.id === 'q') { f.q = e.target.value; draw(); } });
  // Only the drop-downs redraw on change (2.8.2): the search box's change fires as the keyboard closes and
  // redrew the list under the finger, so the first tap on Add was lost.
  el.addEventListener('change', e => { if (e.target.id !== 'grp' && e.target.id !== 'eq') return; if (e.target.id === 'grp') f.group = e.target.value; if (e.target.id === 'eq') f.equip = e.target.value; draw(); });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') { close(); return onPick ? null : window.goku.render(); }
    if (onPick && b.dataset.add) { close(); return onPick(moveById(b.dataset.add)); }
    if (b.id === 'custom') { close(); return onCustom?.(); }
    if (b.dataset.sugg) { f.q = b.dataset.sugg + ' '; const i = el.querySelector('#q'); i.value = f.q; i.focus(); return draw(); }
    if (b.dataset.how && onPick) return showMove(b.dataset.how, { addWord: 'Add to this session', onAdd: m => { close(); return onPick(m); } });
    if (b.dataset.how) return showMove(b.dataset.how, { added: have.includes(b.dataset.how), onAdd: async m => { await addMove(m); have.push(m.id); draw(); el.querySelector(`[data-how="${m.id}"]`)?.focus(); } });
    if (b.dataset.add && !have.includes(b.dataset.add)) { await addMove(moveById(b.dataset.add)); have.push(b.dataset.add); draw(); el.querySelector(`[data-how="${b.dataset.add}"]`)?.focus(); }
  }));
  draw();
  return { close };
}

export { groupName };
