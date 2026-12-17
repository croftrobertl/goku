// Moves, the first screen (2.44, review 72): one list of every exercise, skill and stretch, the same for everyone.
// Search, filters, the person's Saved moves, then each group with its pictures. A tap opens the move's page.
import { profile, entries, today, on } from './state.js';
import { esc, guard } from './ui.js';
import { art } from './skins.js';
import { weight, weightUnit } from './units.js';
import { MOVES, GROUPS, LEVELS, SKILL_IDS, kindOf, moveById, searchMoves, suggestMoves } from './moves.js';
import { artOf, miniMap, musclesReady } from './muscles.js';
import { moveFor, isSaved, byChoice, showMove, equipName } from './movepicker.js';
import { ownSkills, editSkill, stageName, pips, skillList } from './skills.js';
import { videosFor } from './videos.js';
import { library, editExercise, historyFor } from './engine.js';

const KINDS = [['all', 'All'], ['strength', 'Strength'], ['skills', 'Skills'], ['stretches', 'Stretches'], ['cardio', 'Cardio'], ['saved', 'Saved']];
const FIRST = 3; // rows shown for a group on All, before "Show all"
let f = { who: '', kind: 'all', q: '' };
export const setMoveFilter = kind => { f = { who: profile().id, kind, q: '' }; };

// Every group in the order people learn it: easiest first, and skills from first step to hardest.
const byLevel = (a, b) => a.level - b.level || a.name.localeCompare(b.name);
const ofKind = k => k === 'skills' ? SKILL_IDS.map(moveById).filter(Boolean) : MOVES.filter(m => kindOf(m) === k).sort(byLevel);
const fold = s => String(s).toLowerCase().replace(/['’]/g, '').replace(/[-–]/g, ' ');

export async function movesView() {
  const p = profile(), t = today();
  if (f.who !== p.id) f = { who: p.id, kind: 'all', q: '' };
  await musclesReady().catch(() => {}); // the muscle maps on rows without a drawing
  const lib = p.kind === 'engine' ? await library() : await entries('exercise');
  const skills = p.kind === 'perf' && !on(p, 'skills') ? [] : await skillList();
  const stageOf = Object.fromEntries(skills.filter(s => s.data.moveId).map(s => [s.data.moveId, s])), mine = ownSkills(skills);
  const copies = {}; // the person's own copy of each move, in one pass
  for (const e of [...lib].sort(byChoice)) { const id = moveFor(e.data)?.id; if (id) copies[id] ||= e; }
  // What no built-in move shows: their own exercises, and a second copy of a move. These always stay on Saved, so nothing is lost.
  const extras = lib.filter(e => { const id = moveFor(e.data)?.id; return !id || copies[id] !== e; });
  const saved = [...Object.entries(copies).filter(([, e]) => isSaved(e)).map(([id, e]) => [e, moveById(id)]), ...extras.map(e => [e, null])]
    .sort(([a], [b]) => (a.data.order ?? 999) - (b.data.order ?? 999) || a.data.name.localeCompare(b.data.name));

  const loads = e => [...new Set((e?.data.stages || []).filter(s => s.load).map(s => `${weight(s.load, p)} ${weightUnit(p)}`))].join(', ');
  const thumb = m => { const a = m && artOf(m.id); return `<span class="lthumb${a ? ' art' : ''}" aria-hidden="true">${a ? `<img src="${a.end}" alt="" loading="lazy" decoding="async">` : m ? miniMap(m.id) : ''}</span>`; };
  const line = (attr, pic, name, sub) => `<li><button class="librow" ${attr}>${pic}<span class="ltext"><b data-raw>${esc(name)}</b><span class="chain" data-raw>${sub}</span></span></button></li>`;
  // A name they gave it themselves shows under the move's own name, and search finds both.
  const ownName = m => { const e = copies[m.id]; return e?.data.moveId && e.data.name !== m.name.slice(0, 40) ? `“${e.data.name}”` : ''; };
  const row = m => { const s = stageOf[m.id], w = loads(copies[m.id]);
    return line(`data-mv="${m.id}"`, thumb(m), m.name, [ownName(m), s && stageName(s), videosFor(m.id, t).length && 'Video', w, equipName(m.equip), LEVELS[m.level]].filter(Boolean).map(esc).join(' · ')); };
  const extraRow = e => { const m = moveFor(e.data); return line(`data-ex="${esc(e.id)}"`, thumb(m), e.data.name, esc([loads(e), m ? `Another copy of ${m.name}` : 'Your own move'].filter(Boolean).join(' · '))); };
  const skillRow = s => line(`data-skill="${esc(s.id)}"`, `<span class="lthumb" aria-hidden="true"><img src="${art('ic/skills.png')}" alt=""></span>`, s.data.name, `${pips(s.data.stage)} ${esc(stageName(s))}`);
  const savedRow = ([e, m]) => m ? row(m) : extraRow(e);
  const card = (title, rows, more = '') => `<section class="card"><p class="lbl">${esc(title)} <span class="sub" data-raw>· ${rows.length}</span></p><ul class="list librows">${(more ? rows.slice(0, FIRST) : rows).join('')}</ul>
    ${more && rows.length > FIRST ? `<button class="cta2 showall" data-moves="${more}" aria-label="Show all ${rows.length} in ${esc(title)}">Show all ${rows.length}</button>` : ''}</section>`;
  const addOwn = '<button class="addrow" id="ownMove">+ Create your own move</button>', addSkill = '<button class="addrow" id="ownSkill">+ Add your own skill</button>';
  const noSaved = '<section class="card"><p class="lbl">Saved</p><p class="sub">Tap Save on any move to keep it here.</p></section>';

  function found() {
    const words = fold(f.q).split(/\s+/).filter(Boolean), hit = n => words.every(w => fold(n).includes(w));
    const list = searchMoves({ q: f.q });
    if (words.length) for (const [id, e] of Object.entries(copies)) if (hit(e.data.name) && !list.some(m => m.id === id)) list.unshift(moveById(id));
    const keep = f.kind === 'all' ? list : list.filter(m => f.kind === 'saved' ? copies[m.id] && isSaved(copies[m.id]) : kindOf(m) === f.kind);
    const myMoves = extras.filter(e => hit(e.data.name)), mySkills = mine.filter(s => hit(s.data.name));
    const own = ['all', 'saved', 'strength'].includes(f.kind) ? myMoves : [], sk = ['all', 'skills'].includes(f.kind) ? mySkills : [];
    const rows = [...own.map(extraRow), ...sk.map(skillRow), ...[...keep].map(row)], name = KINDS.find(k => k[0] === f.kind)[1];
    const sugg = [...(list.suggest ? [[`Did you mean ${list.suggest}?`, list.suggest]] : []), ...suggestMoves(f.q).map(s => [s, s])];
    return `${sugg.length ? `<div class="pills sugg" aria-label="Suggestions">${sugg.map(([l, s]) => `<button data-sugg="${esc(s)}">${esc(l)}</button>`).join('')}</div>` : ''}
      <p class="sub" role="status" style="text-align:center;margin-top:8px">${rows.length} move${rows.length === 1 ? '' : 's'}${f.kind === 'all' ? '' : ` in ${esc(name)}`}</p>
      ${rows.length ? `<section class="card"><ul class="list librows">${rows.join('')}</ul></section>` : '<div class="empty"><p>Nothing matches. Try another word.</p></div>'}
      ${f.kind !== 'all' && list.length + myMoves.length + mySkills.length > rows.length ? `<button class="cta2" data-everywhere style="width:100%">Search all moves</button>` : ''}`;
  }
  function listed() {
    if (f.q.trim()) return found();
    const skillRows = [...mine.map(skillRow), ...ofKind('skills').map(row)];
    if (f.kind === 'all') return `<div class="libgrid">${saved.length ? card('Saved', saved.map(savedRow), 'saved') : noSaved}${card('Skills', skillRows, 'skills')}${card('Stretches', ofKind('stretches').map(row), 'stretches')}${card('Strength', ofKind('strength').map(row), 'strength')}${card('Cardio', ofKind('cardio').map(row), 'cardio')}</div>`;
    if (f.kind === 'saved') return (saved.length ? card('Saved', saved.map(savedRow)) : noSaved) + addOwn;
    if (f.kind === 'skills') return `<div class="libgrid">${mine.length ? card('Your own skills', mine.map(skillRow)) : ''}${card('Skills', ofKind('skills').map(row))}</div>${addSkill}`;
    if (f.kind === 'strength') return `<div class="libgrid">${GROUPS.map(([g, n]) => [n, ofKind('strength').filter(m => m.group === g).map(row)]).filter(([, r]) => r.length).map(([n, r]) => card(n, r)).join('')}</div>${addOwn}`;
    return card(KINDS.find(k => k[0] === f.kind)[1], ofKind(f.kind).map(row));
  }
  return {
    html: `<h1>Moves</h1><p class="sub">Every exercise, skill and stretch. Tap one to see how, start it or save it.</p>
      <label class="f" style="margin-top:8px"><span>Find a move</span><input id="mq" type="search" value="${esc(f.q)}" placeholder="e.g. headstand, squat, splits" autocomplete="off" enterkeyhint="search"></label>
      <div class="pills mkinds" role="group" aria-label="Show">${KINDS.map(([k, n]) => `<button data-kind="${k}" aria-pressed="${k === f.kind}">${n}</button>`).join('')}</div>
      <div id="mlist">${listed()}</div>`,
    bind(root) {
      const box = root.querySelector('#mlist');
      const draw = () => { box.innerHTML = listed(); root.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === f.kind)); };
      root.addEventListener('input', e => { if (e.target.id === 'mq') { f.q = e.target.value; draw(); } });
      root.addEventListener('keydown', e => { if (e.target.id === 'mq' && e.key === 'Enter') e.target.blur(); }); // the keyboard closes, the results stay
      root.addEventListener('click', guard(async e => {
        const b = e.target.closest('button'); if (!b) return;
        const d = b.dataset, q = root.querySelector('#mq');
        if (d.kind) { f.kind = d.kind; return draw(); }
        if (d.sugg) { f.q = d.sugg + ' '; q.value = f.q; q.focus(); return draw(); }
        if (d.everywhere !== undefined) { f.kind = 'all'; return draw(); }
        if (d.mv) return showMove(d.mv);
        if (d.ex) { const ex = lib.find(x => x.id === d.ex); return editExercise(ex, p.kind === 'engine' ? await historyFor(ex) : ''); }
        if (d.skill) return editSkill(skills.find(x => x.id === d.skill));
        if (b.id === 'ownMove') return editExercise();
        if (b.id === 'ownSkill') return editSkill();
      }));
    },
  };
}
