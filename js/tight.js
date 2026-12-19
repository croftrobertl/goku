// "Tight hips", "sore neck", "bedtime" (2.45, reviews 78 and 79): how people say it, turned into body parts and sets.
// With Steady Joints on, small strength moves come before any stretch.
import { esc } from './ui.js';
import { MOVES, kindOf, areaOf, moveById } from './moves.js';
import { AREAS, ROUTINES } from './library.js';
import { REGIONS, musclesOf, bodyMap, hitLayer } from './muscles.js';
import { dist } from './fuzzy.js';
import { steadyOn, askFirst, asIs, firstFor } from './steady.js';

const PARTS = [['between (?:my |the )?shoulder blades', ['upperback']], ['(?:lower|low) (?:back|spine)', ['lowback']], ['(?:upper|mid|middle) (?:back|spine)', ['upperback']], ['inner thighs?|groin', ['adductors']], ['(?:front of (?:my |the )?)?(?:thighs?|quads?)', ['quads']],
  ['(?:back of (?:my |the )?(?:legs?|thighs?)|hamstrings?|hammies)', ['hamstrings']], ['neck', ['neck']], ['shoulders?', ['shoulders']], ['chest|pecs?', ['chest']], ['hip flexors?|hips?', ['hips']], ['glutes?|butt|buttocks|bottom', ['glutes']],
  ['calf|calves', ['calves']], ['shins?', ['shins']], ['ankles?', ['calves', 'shins']], ['feet|foot|toes?|heels?|arches', ['feet']], ['wrists?|forearms?|hands?|fingers?', ['forearms']], ['arms?', ['biceps', 'triceps']], ['biceps?', ['biceps']], ['triceps?', ['triceps']],
  ['knees?', ['quads', 'hamstrings']], ['legs?', ['hamstrings', 'quads', 'calves']], ['belly|stomach|abs|core', ['abs']], ['waist|sides?|obliques?', ['obliques']], ['lats', ['lats']], ['traps', ['traps']], ['back|spine', ['lowback', 'upperback']]];
const FEEL = ['tight', 'tightness', 'sore', 'soreness', 'stiff', 'stiffness', 'ache', 'aches', 'achy', 'aching', 'tense', 'tension', 'cramp', 'cramps', 'cramped', 'loosen', 'hurt', 'hurts', 'hurting', 'pain', 'painful'], PAIN = new Set(['hurt', 'hurts', 'hurting', 'pain', 'painful']);
const TOPICS = [['bed ?time|before (?:bed|sleep)|sleepy?|sleeping|nights?|evenings?|insomnia', ['rt-easy-evening', 'rt-before-bed', 'yoga-bedtime']], ['mornings?|wake up|waking up', ['rt-morning', 'yoga-gentle-morning', 'sun-salutation-a']],
  ['desk|office|computer|sitting|at work', ['rt-desk-break', 'yoga-chair']], ['before (?:a |my )?run(?:ning)?|warm ?ups?', ['rt-before-run', 'sun-salutation-a']], ['after (?:a |my )?(?:run|running)|cool ?down', ['rt-after-run', 'rt-after-lifting']], ['after (?:a |my )?(?:workout|lifting|gym)', ['rt-after-lifting', 'rt-whole-body']],
  ['relax(?:ing)?|stress(?:ed)?|calm(?:ing)?|anxious|anxiety|wind down', ['rt-easy-evening', 'yoga-bedtime', 'rt-before-bed']], ['beginners?|new to (?:yoga|pilates)|first time', ['yoga-first-class', 'pil-r-first-class', 'rt-whole-body']]];
const FILL = new Set('a an and are do feel feeling feels for from get help i im in is it its left me move moves my of on really right so some stretch stretches stretching routine set sets the to too up very with yoga pilates'.split(' '));
const fold = s => ` ${String(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

// { regions, feel, pain, sets } when the words are a body part that feels some way, or a time of day; else null.
export function talk(q) {
  let s = fold(q); const regions = [], sets = []; let feel = false, pain = false;
  const take = (rx, hit) => { const r = new RegExp(`(?<= )(?:${rx})(?= )`); if (!r.test(s)) return; s = s.replace(r, ''); hit(); };
  for (const [rx, ids] of TOPICS) take(rx, () => sets.push(...ids));
  for (const [rx, rs] of PARTS) take(rx, () => regions.push(...rs));
  const rest = s.split(' ').filter(Boolean).filter(w => { const f = FEEL.includes(w) ? w : w.length > 4 && !FILL.has(w) && w !== 'light' && regions.length ? FEEL.find(x => dist(w, x, 1) <= 1) : ''; if (!f) return true; feel = true; if (PAIN.has(f)) pain = true; return false; }).filter(w => !FILL.has(w));
  if (rest.length || !(feel && regions.length || sets.length)) return null;
  return { regions: [...new Set(regions)], feel, pain, sets: [...new Set(sets)] };
}

const AFTER = AREAS.mobility.at(-1); // moving warm-ups are not for a tight muscle
// The stretches for a body part: easiest first. Someone with steady joints sees only the gentle ones.
export function stretchesFor(p, regions, { kind = 'stretches', fits = () => true } = {}) {
  const steady = steadyOn(p), hit = m => regions.includes('feet') && m.area === 'Feet and ankles' || musclesOf(m.id)?.[0].some(r => regions.includes(r));
  return MOVES.filter(m => kindOf(m) === kind && fits(m) && areaOf(m) !== AFTER && hit(m) && !(steady && (askFirst(m.id) || asIs(m.id)))).sort((a, b) => a.level - b.level || (b.mode === 'hold') - (a.mode === 'hold') || a.name.localeCompare(b.name));
}
export const strengthFirst = (p, regions) => steadyOn(p) ? [...new Set(regions.flatMap(firstFor))].map(moveById).filter(Boolean).slice(0, 3) : [];
// Ready-made sets where at least a third of the moves are for this body part.
export function setsFor(p, regions) {
  if (!regions.length || steadyOn(p)) return [];
  const share = r => r.moves.filter(x => musclesOf(x.id)?.[0].some(q => regions.includes(q))).length / r.moves.length;
  return ROUTINES.filter(r => !r.flow).map(r => [share(r), r]).filter(([n]) => n >= .34).sort((a, b) => b[0] - a[0] || a[1].level - b[1].level).slice(0, 2).map(([, r]) => r);
}
export const setsById = ids => ids.map(id => ROUTINES.find(r => r.id === id)).filter(Boolean);
// A set by its name, such as "desk break" or "splits practice".
export function setsNamed(q) { const w = fold(q).trim().split(' ').filter(Boolean); return w.length && w.join('').length > 2 ? ROUTINES.filter(r => w.every(x => fold(r.name).includes(' ' + x))) : []; }

// The lists under a body part, shared by search and the body picture. row and setRow draw one line each.
export function partLists(p, regions, { row, setRow, kind = 'stretches', fits, most = 8, pain = false }) {
  const list = stretchesFor(p, regions, { kind, fits }), strong = strengthFirst(p, regions), gentle = strong.length ? list.slice(0, 3) : list.slice(0, most), sets = setsFor(p, regions);
  const ul = rows => `<ul class="list librows">${rows.join('')}</ul>`, note = pain ? '<p class="sub">A stretch is not for sharp pain, numbness or pain that stays. See a doctor for those.</p>' : '';
  if (strong.length) return { n: strong.length + gentle.length, html: `<section class="card"><p class="lbl">Try These First</p>${note}<p class="sub">A tight feeling can mean a muscle is tired from holding a joint. Work it gently first.</p>${ul(strong.map(row))}
    ${gentle.length ? `<p class="lbl" style="margin-top:16px">Still Tight? A Gentle Stretch</p>${ul(gentle.map(row))}` : ''}</section>` };
  return { n: sets.length + gentle.length, html: `${note ? `<section class="card">${note}</section>` : ''}${sets.length ? `<section class="card"><p class="lbl">Sets</p>${ul(sets.map(setRow))}</section>` : ''}${gentle.length ? `<section class="card"><p class="lbl">${kind === 'stretches' ? 'Stretches' : kind === 'yoga' ? 'Yoga' : 'Pilates'}</p>${ul(gentle.map(row))}</section>` : ''}` };
}

// ---------- Where are you tight? ----------
const PLACES = Object.entries(REGIONS);
export function tightCard(p, at, open, { row, setRow, fits }) {
  const map = bodyMap(at ? { [at]: 'var(--mus-main)' } : {}), lists = at ? partLists(p, [at], { row, setRow, fits, most: 5 }) : null;
  return `<details class="card fold tight" data-tight${open ? ' open' : ''}><summary class="lbl">Where Are You Tight?</summary>
    <p class="sub">Tap a muscle to see ${steadyOn(p) ? 'what helps' : 'its stretches'}.</p>
    ${map ? `<div class="bmwrap">${map}${hitLayer()}</div>` : ''}
    <label class="f"><span>Or pick one</span><select id="tightAt"><option value="">Choose a body part</option>${PLACES.map(([k, n]) => `<option value="${k}"${k === at ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <div class="tightlist" role="status">${lists ? lists.n ? lists.html : '<p class="sub">Goku has no stretch for this one yet.</p>' : ''}</div></details>`;
}
