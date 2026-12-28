// Coach notes (2.36, review 55, from the WordPress admin redesigns on Dribbble: "every notice in one place").
// One-time news (new Dragon Balls, last week's focus, the center-button tip) waits in one list behind a small count
// in the top corner, instead of covering the screen until it is tapped away. Big moments (the wish, a level-up) still
// show on the screen.
import { saveProfile } from './state.js';
import * as db from './db.js';
import { overlay, esc } from './ui.js';
import { w, W, skinOf } from './skins.js';

// balls: milestones() for this profile; recap: recapData() or null; tipSeen: whether the center-button tip was read.
export function notesFrom(p, { balls = [], recap = null, tipSeen = true } = {}) {
  const out = [];
  const seen = new Set(p.coach?.balls || []), fresh = balls.filter(m => m.earned && !seen.has(m.stars));
  if (fresh.length) {
    const n = balls.filter(m => m.earned).length;
    out.push({ id: 'balls', title: `${W('balls')}`, text: `${n} of 7 gathered. ${fresh.map(m => `${skinOf(p) === 'dbz' ? `The ${m.stars}-star ball` : `${W('ball')} ${m.stars}`}: ${m.title}.`).join(' ')}`,
      go: [`Open your ${w('saga')}`, () => window.goku.go('saga')],
      read: async () => { p.coach = { ...(p.coach || {}), balls: [...new Set([...(p.coach?.balls || []), ...fresh.map(m => m.stars)])].sort() }; } });
  }
  if (recap && p.coach?.recapSeen !== recap.from) out.push({ id: 'recap', title: "Next week's focus", text: recap.focus,
    go: [`See the ${w('arc')} recap`, async () => { { const h = await import('./homelayout.js'); h.setHomeView('stats'); h.openRow('recap'); } window.goku.go('home'); }],
    read: async () => { p.coach = { ...(p.coach || {}), recapSeen: recap.from }; } });
  if (!tipSeen) out.push({ id: 'tip', title: 'Tip', text: `The center button has quick actions: train, food, water and more.`, read: async () => { await db.setMeta('kiHint', true); },
    go: ['Try Quick Add', () => setTimeout(() => document.querySelector('#cta')?.click(), 50)] });
  return out;
}

export const notesPill = notes => notes.length ? `<button class="notespill" id="notes" aria-label="${notes.length} coach note${notes.length === 1 ? '' : 's'}"><span class="nn">${notes.length}</span>Coach notes</button>` : '';

export function openNotes(p, notes) {
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Coach notes</h1><button class="cta2" data-close>Close</button></div>
    <ul class="list notes">${notes.map((n, i) => n.go ? `<li><button class="notego" data-note="${i}"><span class="ndot" aria-hidden="true"></span><span><b>${esc(n.title)}</b><br><span class="sub">${esc(n.text)}</span><span class="ngo">${esc(n.go[0])}</span></span><span class="chev" aria-hidden="true"></span></button></li>`
      : `<li><span class="ndot" aria-hidden="true"></span><span><b>${esc(n.title)}</b><br><span class="sub">${esc(n.text)}</span></span></li>`).join('')}</ul>
    <button class="cta" id="notesRead" style="margin-top:14px">Mark all as read</button>`, { label: 'Coach notes' });
  // Each note opens its place (2.38, review 60), and counts as read.
  el.querySelectorAll('[data-note]').forEach(b => b.addEventListener('click', async () => {
    const n = notes[+b.dataset.note]; await n.read(); await saveProfile(p); close(); await window.goku.render(); n.go[1]();
  }));
  el.querySelector('#notesRead').addEventListener('click', async () => {
    for (const n of notes) await n.read();
    await saveProfile(p); close(); window.goku.render();
  });
}
