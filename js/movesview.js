// Moves, the first screen (2.44, review 72): one list of every exercise, skill and stretch, the same for everyone.
// 2.51 (review 86): it opens on six pictures, one for each kind, with the last three moves done above them. A list opens under
// each picture, or under a muscle on the body map, and any list can show pictures only.
import { profile, entries, saveProfile, today } from './state.js';
import { addDays, prettyDay } from './time.js';
import { esc, guard, overlay, toast, GLY } from './ui.js';
import { dropLine, dropWord, popout, setDrop, pickRows } from './compact.js';
import * as db from './db.js';
import { art } from './skins.js';
import { weight, weightUnit } from './units.js';
import { MOVES, GROUPS, LEVELS, SKILL_IDS, areaOf, kindOf, moveById, searchMoves, suggestMoves } from './moves.js';
import { artOf, miniMap, musclesReady, musclesOf, bodyMap, hitLayer, REGIONS } from './muscles.js';
import { steadyOn, askFirst } from './steady.js';
import { saidSets } from './moverun.js';
import { moveFor, isSaved, byChoice, showMove, equipName } from './movepicker.js';
import { ownSkills, editSkill, stageName, pips, skillList } from './skills.js';
import { videosFor } from './videos.js';
import { AREAS } from './library.js';
import { WANTS, LENGTHS, setsThatFit, setsCard, setClick, openRoutine, routineRows, routineRow, mark } from './sets.js';
import { talk, partLists, stretchesFor, tightCard, setsById, setsNamed } from './tight.js';
import { library, editExercise, historyFor } from './engine.js';

const KINDS = [['all', 'All'], ['strength', 'Strength'], ['skills', 'Skills'], ['stretches', 'Stretches'], ['yoga', 'Yoga'], ['pilates', 'Pilates'], ['cardio', 'Cardio'], ['saved', 'Saved'], ['body', 'By body part']];
// The six pictures on All, each a move of its own kind.
const TILES = [['skills', 'tripod-headstand'], ['stretches', 'child-pose'], ['yoga', 'warrior-2'], ['pilates', 'pil-teaser'], ['strength', 'pushup'], ['cardio', 'jumping-jack']];
const FIRST = 3; // ready-made sets shown before "Show all"
const MOST = 8; // moves shown for a body part before "Show all"
let f = { who: '', kind: 'all', q: '' }, allSets = false, tight = { open: false, at: '' }, part = { who: '', at: '', kind: 'stretches', all: false }, pickOpen = false;
const openAreas = new Set();
const kindName = () => f.kind === 'body' ? 'Body' : KINDS.find(k => k[0] === f.kind)[1];
// What the list shows (2.45, review 80): the kinds and the gear switch, in one panel by the thumb.
function showSheet(p, draw) {
  const { el, close } = overlay(`<div class="qasheet"><div class="qagrab" aria-hidden="true"></div>
      <div class="row"><h2>Show</h2><button class="cta2 qax" id="x" data-close aria-label="Close">${GLY.close}</button></div>
      <div class="mrows" role="menu" aria-label="Show">${pickRows(KINDS.map(([k, n]) => [k, k === 'all' ? 'All moves' : n]), f.kind)}</div>
      <label class="toggle mgear"><span>Only moves I have the gear for</span><input type="checkbox" id="mgear" ${p.settings.movesGear === true ? 'checked' : ''}></label></div>`, { label: 'Show' });
  el.classList.add('kiov');
  el.addEventListener('change', guard(async e => { if (e.target.id !== 'mgear') return; if (e.target.checked) p.settings.movesGear = true; else delete p.settings.movesGear; draw(); await saveProfile(p); }));
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) { if (!e.target.closest('.qasheet')) close(); return; }
    if (b.dataset.pop) { f.kind = b.dataset.pop; allSets = false; draw(); }
    close();
  });
}
export const setMoveFilter = (kind, q = '') => { f = { who: profile().id, kind, q }; };

// Every group in the order people learn it: easiest first, and skills from first step to hardest.
const byLevel = (a, b) => a.level - b.level || a.name.localeCompare(b.name);
const ofKind = k => k === 'skills' ? SKILL_IDS.map(moveById).filter(Boolean) : MOVES.filter(m => kindOf(m) === k).sort(byLevel);
const needsNothing = ['bw', 'wall', 'bench'];
const fold = s => String(s).toLowerCase().replace(/['’]/g, '').replace(/[-–]/g, ' ');

// Pick a Set for Me (2.49, review 83): one sentence with two words to tap. The choice is remembered on this phone.
let pick = { who: '', min: 10, kind: 'mobility', last: '' };
const pickCard = () => { const want = WANTS.find(w => w[0] === pick.kind)[1];
  return `<section class="setpick"><p class="msay">I have ${dropWord('id="pkMin"', `${pick.min} Minutes`, `I have ${pick.min} minutes. Change it`)} and want to ${dropWord('id="pkKind"', want, `I want to ${want.toLowerCase()}. Change it`)}.</p><button class="cta" id="pkGo">Pick One</button></section>`; };

export async function movesView() {
  const p = profile();
  if (f.who !== p.id) f = { who: p.id, kind: 'all', q: '' };
  if (tight.who !== p.id) tight = { who: p.id, open: false, at: '' };
  if (part.who !== p.id) { part = { who: p.id, at: '', kind: 'stretches', all: false }; pickOpen = false; }
  if (pick.who !== p.id) { const was = await db.getMeta('pickset:' + p.id) || {}; pick = { who: p.id, min: LENGTHS.includes(was.min) ? was.min : 10, kind: WANTS.some(w => w[0] === was.kind) ? was.kind : 'mobility', last: '' }; }
  await musclesReady().catch(() => {}); // the muscle maps on rows without a drawing
  const lib = p.kind === 'engine' ? await library() : await entries('exercise');
  const skills = await skillList(); // shown even with the Skill Tree off, or one added here could never be seen (2.45)
  const stageOf = Object.fromEntries(skills.filter(s => s.data.moveId).map(s => [s.data.moveId, s])), mine = ownSkills(skills);
  const copies = {}; // the person's own copy of each move, in one pass
  for (const e of [...lib].sort(byChoice)) { const id = moveFor(e.data)?.id; if (id) copies[id] ||= e; }
  // What no built-in move shows: their own exercises, and a second copy of a move. These always stay on Saved, so nothing is lost.
  const extras = lib.filter(e => { const id = moveFor(e.data)?.id; return !id || copies[id] !== e; });
  const saved = [...Object.entries(copies).filter(([, e]) => isSaved(e)).map(([id, e]) => [e, moveById(id)]), ...extras.map(e => [e, null])]
    .sort(([a], [b]) => (a.data.order ?? 999) - (b.data.order ?? 999) || a.data.name.localeCompare(b.data.name));

  // "Only moves I have the gear for" (2.45): off until it is turned on, and remembered.
  const owned = new Set([...needsNothing, ...(p.about?.equipment || [])]), fits = m => p.settings.movesGear !== true || owned.has(m.equip);
  const kindList = k => ofKind(k).filter(fits);

  const loads = e => [...new Set((e?.data.stages || []).filter(s => s.load).map(s => `${weight(s.load, p)} ${weightUnit(p)}`))].join(', ');
  const thumb = m => { const a = m && artOf(m.id); return `<span class="lthumb${a ? ' art' : ''}" aria-hidden="true">${a ? `<img src="${a.end}" alt="" loading="lazy" decoding="async">` : m ? miniMap(m.id) : ''}</span>`; };
  const line = (attr, pic, name, sub, flag = '') => `<li><button class="librow" ${attr}>${pic}<span class="ltext"><b data-raw>${esc(name)}</b><span class="chain" data-raw>${flag}${sub}</span></span></button></li>`;
  // A name they gave it themselves shows under the move's own name, and search finds both.
  const ownName = m => { const e = copies[m.id]; return e?.data.moveId && e.data.name !== m.name.slice(0, 40) ? `“${e.data.name}”` : ''; };
  const row = m => { const s = stageOf[m.id], w = loads(copies[m.id]);
    return line(`data-mv="${m.id}"`, thumb(m), m.name, [ownName(m), s && stageName(s), videosFor(m.id).length && 'Video', w, equipName(m.equip), LEVELS[m.level]].filter(Boolean).map(esc).join(' · '), mark(p, m.id)); };
  const lines = { row: m => row(m), setRow: r => routineRow(p, r), fits };
  const extraRow = e => { const m = moveFor(e.data); return line(`data-ex="${esc(e.id)}"`, thumb(m), e.data.name, esc([loads(e), m ? `Another copy of ${m.name}` : 'Your own move'].filter(Boolean).join(' · '))); };
  const skillRow = s => line(`data-skill="${esc(s.id)}"`, `<span class="lthumb" aria-hidden="true"><img src="${art('ic/skills.png')}" alt=""></span>`, s.data.name, `${pips(s.data.stage)} ${esc(stageName(s))}`);
  const savedRow = ([e, m]) => m ? row(m) : extraRow(e);
  const card = (title, rows) => `<section class="card"><p class="lbl">${esc(title)} <span class="sub" data-raw>· ${rows.length}</span></p><ul class="list librows">${rows.join('')}</ul></section>`;
  const addOwn = '<button class="addrow" id="ownMove">+ Create your own move</button>', addSkill = '<button class="addrow" id="ownSkill">+ Add your own skill</button>';
  const noSaved = '<section class="card"><p class="lbl">Saved</p><p class="sub">Tap Save on any move to keep it here.</p></section>';

  // Do It Again (2.51): the last three different moves done on their own, with what was done last time.
  const again = []; for (const e of (await entries('move')).reverse()) { const m = moveById(e.data.moveId); if (m && e.data.sets?.length && !again.some(x => x[0] === m)) again.push([m, e]); if (again.length === 3) break; }
  const t0 = today(p), dayWord = d => d === t0 ? 'Today' : d === addDays(t0, -1) ? 'Yesterday' : d > addDays(t0, -7) && d < t0 ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) : prettyDay(d);
  const againList = () => again.length ? `<section class="magain"><p class="lbl">Do It Again</p><ul class="list librows">${again.map(([m, e]) => line(`data-mv="${m.id}"`, thumb(m), m.name, esc(`${dayWord(e.day)} · ${saidSets(e.data, p)}`), mark(p, m.id))).join('')}</ul></section><p class="lbl malll">All Moves</p>` : '';
  const chev = `<span class="chev" aria-hidden="true">${GLY.right}</span>`, tool = (attr, text, n = '') => `<button class="mtool" ${attr}><span>${text}${n ? ` <small data-raw>${n}</small>` : ''}</span>${chev}</button>`;
  const front = () => `${againList()}<div class="mg">${TILES.map(([k, id]) => { const n = kindList(k).length + (k === 'skills' ? mine.length : 0), name = KINDS.find(x => x[0] === k)[1];
      return `<button data-moves="${k}" aria-label="${name}, ${n} moves"><span class="p"><img src="${artOf(id).end}" alt="" decoding="async"></span><b>${name} <small data-raw>${n}</small></b></button>`; }).join('')}</div>
    <div class="mtools">${tool('data-moves="body"', 'Choose by Body Part')}<details class="mpick"${pickOpen ? ' open' : ''}><summary class="mtool"><span>Pick a Set for Me</span>${chev}</summary>${pickCard()}</details>${saved.length ? tool('data-moves="saved"', 'Saved Moves', saved.length) : ''}</div>`;
  // The body map as a way in (2.51): tap a muscle, and the blue word switches between its stretches and its strength moves.
  const strongFor = at => kindList('strength').filter(m => musclesOf(m.id)?.[0].includes(at)).sort((a, b) => steadyOn(p) ? askFirst(a.id) - askFirst(b.id) || byLevel(a, b) : byLevel(a, b));
  function bodyPart() {
    const { at, kind } = part, map = bodyMap(at ? { [at]: 'var(--mus-main)' } : {}, { label: at ? REGIONS[at] : 'Body map' }), word = kind === 'strength' ? 'Strength' : 'Stretches';
    let html = '', n = 0;
    if (at && kind === 'strength') { const l = strongFor(at); n = l.length; html = n ? `<section class="card"><ul class="list librows">${(part.all ? l : l.slice(0, MOST)).map(row).join('')}</ul></section>` : ''; }
    else if (at) { const r = partLists(p, [at], { ...lines, most: part.all ? 999 : MOST }); html = r.html; n = r.n && !steadyOn(p) ? stretchesFor(p, [at], { fits }).length : 0; }
    return `<section class="mbody"><h2>${at ? 'Tap a Muscle' : 'Tap Where You Want to Work'}</h2>${map ? `<div class="bmwrap">${map}${hitLayer()}</div>` : ''}
      <p class="msay"><select id="partAt" aria-label="Body part"><option value="">Choose a body part</option>${Object.entries(REGIONS).map(([k, r]) => `<option value="${k}"${k === at ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>${at ? ` <span>Show ${dropWord('id="partKind"', word, `Show ${word.toLowerCase()}. Change it`)}</span>` : ''}</p></section>
      <div role="status">${at ? html || `<p class="sub" style="text-align:center">Goku has no ${kind === 'strength' ? 'strength move' : 'stretch'} for this one${p.settings.movesGear === true ? ' with your gear' : ''} yet.</p>` : ''}</div>${!part.all && n > MOST ? `<button class="cta2 showall" id="partAll">Show all ${n}</button>` : ''}`;
  }
  // The line over every list: back to the six pictures, and the switch between rows and pictures only.
  const wall = () => p.settings.movesWall === true;
  const bar = () => `<div class="mbar">${f.kind === 'all' ? '<span></span>' : `<button class="link" data-moves="all">${GLY.left || '‹'} All Moves</button>`}<button class="link" id="mwall">${wall() ? 'Show Details' : 'Show Only Pictures'}</button></div>`;

  const every = () => f.kind === 'all' || f.kind === 'body'; // a search from the body map looks everywhere
  // "Tight hips", "sore neck", "bedtime" (2.45, review 78): the body part's moves, or the sets for that time of day.
  function spoken() {
    const t = every() || ['stretches', 'yoga', 'pilates'].includes(f.kind) ? talk(f.q) : null; if (!t) return { html: '', sets: [] };
    const kind = ['yoga', 'pilates'].includes(f.kind) ? f.kind : 'stretches', sets = setsById(t.sets); if (!t.regions.length) return { html: '', sets }; // a time of day: its sets, then whatever else the word finds
    const parts = t.regions.length ? partLists(p, t.regions, { ...lines, kind, pain: t.pain }) : { n: 0, html: '' };
    if (!sets.length && !parts.n) return { html: '', sets: [] };
    return { sets, html: (sets.length ? `<section class="card"><p class="lbl">Sets</p><ul class="list librows">${sets.map(lines.setRow).join('')}</ul></section>` : '') + parts.html };
  }
  function found() {
    const said = spoken(); if (said.html) return said.html;
    let q = f.q, showing = '';
    { const typed = searchMoves({ q }), w = fold(q).split(/\s+/).filter(Boolean); // a typo shows what it most likely meant (2.45)
      if (!typed.length && !said.sets.length && typed.suggest && ![...Object.values(copies), ...extras, ...mine].some(e => w.every(x => fold(e.data.name).includes(x)))) { q = typed.suggest; showing = q; } }
    const words = fold(q).split(/\s+/).filter(Boolean), hit = n => words.every(w => fold(n).includes(w));
    const list = searchMoves({ q }).filter(fits);
    if (words.length) for (const [id, e] of Object.entries(copies)) if (hit(e.data.name) && !list.some(m => m.id === id)) list.unshift(moveById(id));
    const keep = every() ? list : list.filter(m => f.kind === 'saved' ? copies[m.id] && isSaved(copies[m.id]) : kindOf(m) === f.kind);
    const myMoves = extras.filter(e => hit(e.data.name)), mySkills = mine.filter(s => hit(s.data.name));
    const own = ['all', 'body', 'saved', 'strength'].includes(f.kind) ? myMoves : [], sk = ['all', 'body', 'skills'].includes(f.kind) ? mySkills : [];
    const rows = [...own.map(extraRow), ...sk.map(skillRow), ...keep.map(row)], name = KINDS.find(k => k[0] === f.kind)[1];
    const sets = [...new Set([...said.sets, ...(['all', 'body', 'stretches', 'yoga', 'pilates'].includes(f.kind) ? setsNamed(f.q).filter(r => every() || r.kind === (f.kind === 'stretches' ? 'mobility' : f.kind)) : [])])];
    const sugg = said.sets.length && !rows.length ? [] : [...(list.suggest ? [[`Did you mean ${list.suggest}?`, list.suggest]] : []), ...(showing ? [] : suggestMoves(f.q).map(s => [s, s]))];
    return `${sugg.length ? `<div class="pills sugg" aria-label="Suggestions">${sugg.map(([l, s]) => `<button data-sugg="${esc(s)}">${esc(l)}</button>`).join('')}</div>` : ''}
      ${sets.length ? `<section class="card"><p class="lbl">Sets</p><ul class="list librows">${sets.map(lines.setRow).join('')}</ul></section>` : ''}
      ${sets.length && !rows.length ? '' : `<p class="sub" role="status" style="text-align:center;margin-top:8px">${showing ? `Showing <b>${esc(showing)}</b> · ` : ''}${rows.length} move${rows.length === 1 ? '' : 's'}${every() ? '' : ` in ${esc(name)}`}</p>`}
      ${rows.length ? `<section class="card"><ul class="list librows">${rows.join('')}</ul></section>` : sets.length ? '' : '<div class="empty"><p>Nothing matches. Try another word.</p></div>'}
      ${!every() && list.length + myMoves.length + mySkills.length > rows.length ? `<button class="cta2" data-everywhere style="width:100%">Search all moves</button>` : ''}`;
  }
  const listed = () => f.q.trim() ? bar() + found() : f.kind === 'all' ? front() : bar() + theList();
  function theList() {
    if (f.kind === 'body') return bodyPart();
    const skillRows = [...mine.map(skillRow), ...kindList('skills').map(row)];
    if (f.kind === 'saved') return (saved.length ? card('Saved', saved.map(savedRow)) : noSaved) + addOwn;
    if (f.kind === 'skills') return `<div class="libgrid">${mine.length ? card('Your own skills', mine.map(skillRow)) : ''}${card('Skills', kindList('skills').map(row))}</div>${addSkill}`;
    if (f.kind === 'strength') return `<div class="libgrid">${GROUPS.map(([g, n]) => [n, kindList('strength').filter(m => m.group === g).map(row)]).filter(([, r]) => r.length).map(([n, r]) => card(n, r)).join('')}</div>${addOwn}`;
    const group = { stretches: 'mobility', yoga: 'yoga', pilates: 'pilates' }[f.kind];
    if (group) { // ready-made sets first, then each area, folded so nobody scrolls past 90 rows
      const sets = routineRows(p, group), list = kindList(f.kind);
      const ready = `${f.kind === 'stretches' ? tightCard(p, tight.at, tight.open, lines) : ''}${setsCard(p)}<section class="card"><p class="lbl">Ready-made <span class="sub" data-raw>· ${sets.length}</span></p><ul class="list librows">${(allSets ? sets : sets.slice(0, FIRST)).join('')}</ul>${allSets || sets.length <= FIRST ? '' : `<button class="cta2 showall" data-allsets>Show all ${sets.length}</button>`}</section>`;
      const areas = AREAS[group].map(a => [a, list.filter(m => areaOf(m) === a)]).filter(([, l]) => l.length);
      if (wall()) return `<div class="libgrid">${areas.map(([a, l]) => card(a, l.map(row))).join('')}</div>${ready}`; // pictures only: every one in sight, sets after
      return `${ready}
        ${areas.map(([a, l]) => `<details class="card fold grp marea" data-area="${esc(a)}"${openAreas.has(a) ? ' open' : ''}><summary class="lbl">${esc(a)} · ${l.length}</summary><ul class="list librows">${l.map(row).join('')}</ul></details>`).join('')}`;
    }
    return card(KINDS.find(k => k[0] === f.kind)[1], kindList(f.kind).map(row));
  }
  return {
    html: `<h1>Moves</h1>
      <div class="f mfind"><div class="mrow"><input id="mq" type="search" value="${esc(f.q)}" placeholder="e.g. headstand, squat, tight hips" autocomplete="off" enterkeyhint="search" aria-label="Find a move">${dropLine('id="mshow"', kindName(), { cls: 'mshow', label: 'Show' })}</div></div>
      <div id="mlist"${wall() ? ' class="wall"' : ''}>${listed()}</div>`,
    bind(root) {
      const box = root.querySelector('#mlist');
      const draw = () => { box.classList.toggle('wall', wall()); box.innerHTML = listed(); showing(); };
      const btn = root.querySelector('#mshow'), showing = () => { const g = p.settings.movesGear === true; setDrop(btn, kindName(), 'Show'); btn.classList.toggle('gear', g); if (g) btn.setAttribute('aria-label', `Show: ${kindName()}, only moves you have the gear for`); };
      showing();
      root.addEventListener('toggle', e => { if (e.target.classList?.contains('mpick')) { pickOpen = e.target.open; if (pickOpen) e.target.scrollIntoView({ block: 'nearest' }); return; } if (e.target.dataset?.tight !== undefined) { tight.open = e.target.open; return; } const a = e.target.dataset?.area; if (a) e.target.open ? openAreas.add(a) : openAreas.delete(a); }, true);
      root.addEventListener('input', e => { if (e.target.id === 'mq') { f.q = e.target.value; draw(); } });
      // Only the list under the picture changes, so the page stays where it is.
      const pickPart = (at, focus) => { tight.at = at; tight.open = true; const old = box.querySelector('[data-tight]'), t = document.createElement('template'); t.innerHTML = tightCard(p, at, true, lines); old.replaceWith(t.content.firstElementChild); if (focus) box.querySelector(focus)?.focus({ preventScroll: true }); };
      root.addEventListener('change', guard(async e => { if (e.target.id === 'tightAt') return pickPart(e.target.value, '#tightAt'); if (e.target.id === 'partAt') { part.at = e.target.value; part.all = false; draw(); box.querySelector('#partAt').focus({ preventScroll: true }); } }));
      root.addEventListener('keydown', e => { if (e.target.id === 'mq' && e.key === 'Enter') e.target.blur(); }); // the keyboard closes, the results stay
      root.addEventListener('click', guard(async e => {
        const spot = e.target.closest('[data-tight] [data-region]'); if (spot) return pickPart(spot.dataset.region);
        const mus = e.target.closest('.mbody [data-region]'); if (mus) { part.at = mus.dataset.region; part.all = false; return draw(); }
        const b = e.target.closest('button'); if (!b) return;
        const d = b.dataset, q = root.querySelector('#mq');
        if (b === btn) return showSheet(p, () => { draw(); window.scrollTo(0, 0); });
        if (b.id === 'mwall') { if (wall()) delete p.settings.movesWall; else p.settings.movesWall = true; draw(); box.querySelector('#mwall').focus({ preventScroll: true }); return saveProfile(p); }
        if (b.id === 'partAll') { part.all = true; return draw(); }
        if (b.id === 'partKind') return popout(b, [['stretches', 'Stretches'], ['strength', 'Strength']], part.kind, v => { part.kind = v; part.all = false; draw(); box.querySelector('#partKind').focus({ preventScroll: true }); }, { label: 'What to show', width: 200 });
        if (b.id === 'pkMin' || b.id === 'pkKind') { const min = b.id === 'pkMin';
          const lens = kind => LENGTHS.filter(n => setsThatFit(p, kind, n).length); // only lengths that have a set
          return popout(b, min ? (lens(pick.kind).length ? lens(pick.kind) : LENGTHS).map(n => [n, `${n} Minutes`]) : WANTS, min ? pick.min : pick.kind, async v => { if (min) pick.min = +v; else { pick.kind = v; const l = lens(v); if (l.length && !l.includes(pick.min)) pick.min = l.reduce((a, n) => Math.abs(n - pick.min) < Math.abs(a - pick.min) ? n : a); } box.querySelector('.setpick').outerHTML = pickCard(); box.querySelector('#' + b.id).focus({ preventScroll: true }); await db.setMeta('pickset:' + p.id, { min: pick.min, kind: pick.kind }); }, { label: min ? 'How long do you have?' : 'What do you want to do?', width: 190 }); }
        if (b.id === 'pkGo') { const list = setsThatFit(p, pick.kind, pick.min, new Date().getHours()); if (!list.length) return toast(`No ${{ mobility: 'stretching', yoga: 'yoga', pilates: 'Pilates' }[pick.kind]} set fits ${pick.min} minutes and your gear. Try another length.`, 4000);
          const at = list.findIndex(r => r.id === pick.last), r = at < 0 ? list[Math.floor(Math.random() * list.length)] : list[(at + 1) % list.length]; pick.last = r.id; return openRoutine(r.id, pick.min); } // another tap gives another set
        if (d.sugg) { f.q = d.sugg + ' '; q.value = f.q; q.focus(); return draw(); }
        if (d.everywhere !== undefined) { f.kind = 'all'; return draw(); }
        if (d.mv) return showMove(d.mv);
        if (d.routine) return openRoutine(d.routine);
        if (d.allsets !== undefined) { allSets = true; return draw(); }
        if (setClick(p, b)) return;
        if (d.ex) { const ex = lib.find(x => x.id === d.ex); return editExercise(ex, p.kind === 'engine' ? await historyFor(ex) : ''); }
        if (d.skill) return editSkill(skills.find(x => x.id === d.skill));
        if (b.id === 'ownMove') return editExercise();
        if (b.id === 'ownSkill') return editSkill();
      }));
    },
  };
}
