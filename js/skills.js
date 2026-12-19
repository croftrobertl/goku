// Skill tree (gymnastics): each skill climbs Learning → With spot → Solo → Competition-ready.
// The athlete moves a skill up when their coach says it's ready; Goku only keeps the record.
import { entries, saveEntry, deleteEntry, today, profile } from './state.js';
import { esc, ask, overlay, guard, toast } from './ui.js';
import { popout, closePopout } from './compact.js';
import { prettyDay } from './time.js';
import { choices, flipChoice, shutChoice, keepFocus } from './coach.js';

export const EVENTS = [['vault', 'Vault'], ['floor', 'Floor'], ['beam', 'Beam'], ['bars', 'Bars'], ['flex', 'Flexibility'], ['other', 'Other']];
export const STAGES = ['Learning', 'With spot', 'Solo', 'Competition-ready'];
// Flexibility goals climb their own four steps; there's nothing to spot or compete.
const FLEX = ['Working on it', 'Close', 'Full', 'Held with control'];
export const stagesFor = event => event === 'flex' ? FLEX : STAGES;
const stage = (s, i = s.data.stage) => stagesFor(s.data.event)[i];
// Quick picks only; any name can be typed.
const SUGGEST = {
  vault: ['Handspring vault', 'Squat on', 'Round-off entry'], floor: ['Round-off', 'Back walkover', 'Back handspring'],
  beam: ['Cartwheel', 'Split leap', 'Handstand'], bars: ['Pullover', 'Back hip circle', 'Kip'],
  flex: ['Left split', 'Right split', 'Middle split', 'Bridge', 'Pike fold'], other: [],
};
const eventName = k => EVENTS.find(e => e[0] === k)?.[1] || 'Other';

export const skillList = async () => entries('skill');

export const pips = stage => `<span class="pips" aria-hidden="true">${STAGES.map((_, i) => `<span class="pip ${i <= stage ? 'on' : ''}"></span>`).join('')}</span>`;

export function skillSummary(skills) {
  if (!skills.length) return `<section class="card"><p class="lbl">Skill tree</p><p class="sub">Track each skill from learning to competition-ready.</p>
    <button class="cta2" data-moves="skills" style="margin-top:8px;width:100%">Pick your first skill</button></section>`;
  const moves = skills.filter(s => s.data.event !== 'flex'), flex = skills.filter(s => s.data.event === 'flex');
  const counts = STAGES.map((_, i) => moves.filter(s => s.data.stage === i).length);
  return `<section class="card"><div class="row"><p class="lbl" style="margin:0">Skill tree</p><button class="cta2" data-moves="skills">Open</button></div>
    <ul class="list" style="margin-top:6px">${STAGES.map((n, i) => counts[i] ? `<li><span>${pips(i)} ${esc(n)}</span><b class="num">${counts[i]}</b></li>` : '').join('')}
      ${flex.length ? `<li><span>Flexibility goals at Full or better</span><b class="num">${flex.filter(s => s.data.stage >= 2).length} of ${flex.length}</b></li>` : ''}</ul></section>`;
}

// A catalog move's own record (2.44, review 72): the same kind of entry with the move's id, and a fixed entry id, so two
// phones share one. Tapping the stage that is already on clears it.
const moveSkillId = (pid, id) => `skill-${pid}-${id}`;
export const skillFor = async id => (await entries('skill')).find(s => s.data.moveId === id) || null;
export async function setMoveStage(m, event, i, s) {
  if (s?.data.stage === i) {
    if (!await ask('Clear where you are?', `${esc(m.name)} goes back to no stage, and its dates go too.`, [{ label: 'Clear it', value: true, danger: true }])) return false;
    await deleteEntry(s.id); return true;
  }
  if (i === 3 && event !== 'flex' && !await ask(`${m.name}: competition-ready?`, 'Only when your coach agrees it is.', [{ label: 'Yes, competition-ready', value: true }])) return false;
  if (s) await setStage(s, i);
  else await saveEntry('skill', { name: m.name.slice(0, 40), event, stage: i, log: [{ stage: i, day: today() }], moveId: m.id }, { id: moveSkillId(profile().id, m.id) });
  return true;
}
// The person's own skills (a back handspring, a kip) as rows for the Moves screen, highest stage first.
export const stageName = s => stage(s);
export const ownSkills = list => list.filter(s => !s.data.moveId).sort((a, b) => b.data.stage - a.data.stage || a.data.name.localeCompare(b.data.name));

async function setStage(s, stage) {
  const d = { ...s.data, stage, log: [...(s.data.log || []), { stage, day: today() }].slice(-40) };
  await saveEntry('skill', d, { id: s.id, day: s.day, ts: s.ts });
}

export function editSkill(existing = null) {
  const d = existing ? structuredClone(existing.data) : { name: '', event: 'vault', stage: 0, log: [] };
  const { el, close } = overlay(`<div class="row"><h1>${existing ? 'Edit skill' : 'Add a skill'}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="scroll" id="f"></div>
    <button class="cta" id="save">Save</button>
    ${existing ? '<button class="cta2 danger" id="del" style="width:100%;margin-top:8px">Delete skill</button>' : ''}`, { label: existing ? 'Edit skill' : 'Add a skill' });
  const draw = () => {
    el.querySelector('#f').innerHTML = `<p class="lbl" style="margin-top:8px">Event</p>
      ${choices(EVENTS, { id: 'sk-ev', attr: 'data-ev', sel: [d.event], label: 'Event' })}
      <label class="f" style="margin-top:16px"><span>Skill name</span><input id="nm" maxlength="40" value="${esc(d.name)}" autocomplete="off" placeholder="Type or dictate"></label>
      <p class="lbl" style="margin-top:16px">Stage</p>
      ${choices(stagesFor(d.event).map((n, i) => [String(i), n]), { id: 'sk-st', attr: 'data-st', sel: [String(d.stage)], label: 'Stage' })}
      ${d.log?.length ? `<p class="lbl" style="margin-top:16px">History</p><ul class="list">${d.log.slice().reverse().map(l => `<li><span>${stagesFor(d.event)[l.stage]}</span><span class="sub">${prettyDay(l.day)}</span></li>`).join('')}</ul>` : ''}`;
  };
  // Common names show under an empty box (2.45, review 80) and go once you type or pick.
  const names = e => { if (e.target.id !== 'nm') return; if (e.target.value.trim() || !SUGGEST[d.event].length) return closePopout();
    const box = e.target; popout(box, SUGGEST[d.event].map(n => [n, n]), null, n => { d.name = n; box.value = n; box.blur(); }, { label: 'Suggested names', typing: true }); };
  el.addEventListener('input', e => { if (e.target.id === 'nm') { d.name = e.target.value; names(e); } });
  el.addEventListener('focusin', names); el.addEventListener('click', names);
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.dataset.open) { flipChoice(b.dataset.open); return keepFocus(el, draw); }
    if (b.dataset.ev) { d.event = b.dataset.ev; shutChoice('sk-ev'); return keepFocus(el, draw); }
    if (b.dataset.st) { d.stage = +b.dataset.st; shutChoice('sk-st'); return keepFocus(el, draw); }
    if (b.id === 'save') {
      d.name = d.name.trim().slice(0, 40);
      if (!d.name) return toast('Enter the skill name');
      if (d.stage === 3 && d.event !== 'flex' && (existing?.data.stage ?? -1) < 3 && !await ask(`${d.name}: competition-ready?`, 'Only when your coach agrees it is.', [{ label: 'Yes, competition-ready', value: true }])) return;
      if (!existing || existing.data.stage !== d.stage) d.log = [...(d.log || []), { stage: d.stage, day: today() }].slice(-40);
      await saveEntry('skill', d, existing ? { id: existing.id, day: existing.day, ts: existing.ts } : {});
      close(); toast(existing ? 'Skill saved' : 'Skill added'); window.goku.render();
    }
    if (b.id === 'del' && await ask(`Delete ${existing.data.name}?`, 'Its stage history goes too.', [{ label: 'Delete', value: true, danger: true }])) {
      await deleteEntry(existing.id); close(); window.goku.render();
    }
  }));
  shutChoice('sk-ev'); shutChoice('sk-st'); draw();
}
