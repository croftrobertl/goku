// Compact controls (2.45, review 80): one line or one sliding dot in place of a pile of buttons.
import { esc, overlay, GLY } from './ui.js';

const DOWN = '<svg class="cv" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 4.5 7 9.5 12 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TICK = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.5 6.5 12.5 13.5 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- A dropdown line ----------
// lead: small words before the value. Pressing it is up to the screen, which opens a popout with the choices.
export const dropLine = (attrs, text, { lead = '', label = '', cls = '' } = {}) => `<button type="button" class="mdd ${cls}" ${attrs} aria-haspopup="menu" aria-expanded="false"${label ? ` aria-label="${esc(label + ': ' + text)}"` : ''}><span>${lead ? `<small>${esc(lead)}</small> ` : ''}<span class="mddv" data-raw>${esc(text)}</span></span>${DOWN}</button>`;
export const setDrop = (b, text, label = '') => { b.querySelector('.mddv').textContent = text; if (label) b.setAttribute('aria-label', `${label}: ${text}`); };
// A word inside a title or a sentence that opens a popout.
export const dropWord = (attrs, text, label) => `<button type="button" class="mword" ${attrs} aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)}"><span data-raw>${esc(text)}</span>${DOWN}</button>`;

// ---------- Rows with a check on the current one, shared by popouts and the Moves sheet ----------
export const pickRows = (opts, sel) => opts.map(([v, l]) => `<button type="button" role="menuitemradio" aria-checked="${String(v) === String(sel)}" data-pop="${esc(v)}"><span>${esc(l)}</span>${String(v) === String(sel) ? TICK : ''}</button>`).join('');

// ---------- A popout menu under a button, a word or a box ----------
let open = null;
export const closePopout = () => { open?.close(); };
export const popoutOpen = () => !!open;
// opts: [[value, label]]. typing: the box keeps the keyboard, so the menu only suggests.
export function popout(anchor, opts, sel, onPick, { label = '', width = 0, right = false, typing = false } = {}) {
  if (open?.anchor === anchor && typing) return;
  closePopout();
  const host = anchor.closest('.overlay') || document.querySelector('#main') || document.body;
  const el = document.createElement('div');
  el.className = 'mpop'; el.setAttribute('role', 'menu'); if (label) el.setAttribute('aria-label', label);
  el.innerHTML = pickRows(opts, sel);
  host.append(el);
  if (!typing) anchor.setAttribute('aria-expanded', 'true');
  const place = () => {
    if (!anchor.isConnected || !el.isConnected) return close();
    const r = anchor.getBoundingClientRect(), vw = document.documentElement.clientWidth, w = Math.min(width || r.width, vw - 16);
    const bar = host.id === 'main' ? document.querySelector('nav.tabs')?.getBoundingClientRect() : null;
    const floor = (bar && bar.top > innerHeight / 2 ? bar.top : innerHeight) - 8, below = floor - r.bottom - 6, above = r.top - 14;
    el.style.width = w + 'px'; el.style.maxHeight = 'none';
    const up = el.scrollHeight > below && above > below, room = Math.min(392, Math.max(96, up ? above : below)), h = Math.min(el.scrollHeight + 4, room);
    el.style.maxHeight = room + 'px';
    el.style.left = Math.max(8, Math.min(vw - w - 8, right ? r.right - w : r.left)) + 'px';
    el.style.top = (up ? r.top - h - 6 : r.bottom + 6) + 'px';
  };
  const close = (back = false) => {
    if (open?.el !== el) return;
    open = null; el.remove(); if (!typing) anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', away, true); document.removeEventListener('scroll', moved, true); removeEventListener('resize', place); document.removeEventListener('keydown', keys, true);
    if (back && anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  const moved = e => { if (e.target !== el) place(); };
  // A tap anywhere else only closes the menu, so it can't press what sits behind it. While typing, the tap still counts.
  const away = e => { if (el.contains(e.target)) return; if (typing) { if (!anchor.contains(e.target)) close(); return; } e.preventDefault(); e.stopPropagation(); close(true); };
  const keys = e => {
    const items = [...el.querySelectorAll('button')], at = items.indexOf(document.activeElement), inside = at >= 0;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(true); }
    if (e.key === 'Tab') return close(inside);
    if (!inside && !typing) return;
    const to = e.key === 'ArrowDown' ? (inside ? (at + 1) % items.length : 0) : !inside ? -1 : e.key === 'ArrowUp' ? (at + items.length - 1) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); e.stopPropagation(); items[to].focus({ preventScroll: true }); items[to].scrollIntoView({ block: 'nearest' });
  };
  el.addEventListener('pointerdown', e => { if (typing) e.preventDefault(); }); // the box isn't left before the choice lands
  el.addEventListener('click', e => { const b = e.target.closest('[data-pop]'); e.stopPropagation(); if (!b) return; close(!typing); onPick(b.dataset.pop); });
  open = { el, anchor, close };
  place();
  document.addEventListener('click', away, true); document.addEventListener('scroll', moved, true); addEventListener('resize', place); document.addEventListener('keydown', keys, true);
  if (!typing) { const on = el.querySelector('[aria-checked="true"]') || el.querySelector('button'); on.focus({ preventScroll: true }); el.scrollTop = Math.max(0, on.offsetTop - el.clientHeight / 2); }
}

// ---------- A short list in a panel by the thumb (2.49, review 83) ----------
// rows: [{ v, name, sub, right, pic }], built by the screen; every text is escaped here except pic. Resolves to the v that was tapped, or null.
export function listSheet({ title, sub = '', rows, note = '', empty = '' }) {
  return new Promise(resolve => {
    const { el, close } = overlay(`<div class="qasheet lsheet"><div class="qagrab" aria-hidden="true"></div>
      <div class="row"><h2 data-raw>${esc(title)}</h2><button class="cta2 qax" id="x" data-close aria-label="Close">${GLY.close}</button></div>
      ${sub ? `<p class="sub">${esc(sub)}</p>` : ''}
      ${rows.length ? `<ul class="list">${rows.map((r, i) => `<li><button class="itemrow" data-ls="${i}">${r.pic || ''}<span class="lst"><b data-raw>${esc(r.name)}</b>${r.sub ? `<br><span class="chain" data-raw>${esc(r.sub)}</span>` : ''}</span>${r.right != null ? `<b class="num">${esc(r.right)}</b>` : ''}</button></li>`).join('')}</ul>` : `<p>${esc(empty)}</p>`}
      ${note ? `<p class="note">${esc(note)}</p>` : ''}</div>`, { label: title });
    el.classList.add('kiov');
    el.addEventListener('shut', () => resolve(null));
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b && e.target.closest('.qasheet')) return;
      close(); resolve(b?.dataset.ls !== undefined ? rows[+b.dataset.ls].v : null);
    });
  });
}

// ---------- A slider ----------
// The real range input does the keyboard and VoiceOver work; the line and dot are drawn, because an iPhone's own slider
// ignores a tap on its line. It sends the input's own "input" (while it moves) and "change" (when it lands) events.
// value null: no answer yet, so the dot is hollow and the first tap answers, wherever it lands.
// words: what each number means. show: the number and its word above the line.
const pct = i => (i.value - i.min) / (i.max - i.min) * 100;
const said = (v, max, words, unset) => unset ? 'Not answered' : words ? `${v}, ${words[v]}` : `${v} of ${max}`;
export function slider(key, value, { min = 1, max = 5, label, lo, hi, words = null, show = false, mid = '' }) {
  const unset = value == null, v = unset ? Math.round((min + max) / 2) : value;
  return `<div class="slq"${words ? ` data-words="${esc(JSON.stringify(words))}"` : ''}>${show ? `<p class="slv" aria-hidden="true"><b class="num">${v}</b> <span class="sub" data-raw>${esc(words?.[v] || '')}</span></p>` : ''}
    <div class="sl${unset ? ' unset' : ''}" style="--p:${(v - min) / (max - min) * 100}%"><i></i><input type="range" data-sl="${esc(key)}" min="${min}" max="${max}" step="1" value="${v}" aria-label="${esc(label)}" aria-valuetext="${esc(said(v, max, words, unset))}"></div>
    <div class="row note ends" aria-hidden="${mid ? 'false' : 'true'}"><span>${esc(lo)}</span>${mid}<span>${esc(hi)}</span></div></div>`;
}
function paint(i) {
  const box = i.parentElement, q = box.parentElement, words = q.dataset.words ? JSON.parse(q.dataset.words) : null, v = q.querySelector('.slv');
  box.classList.remove('unset'); box.style.setProperty('--p', pct(i) + '%'); i.setAttribute('aria-valuetext', said(+i.value, +i.max, words));
  if (v) { v.querySelector('b').textContent = i.value; v.querySelector('.sub').textContent = words?.[i.value] || ''; }
}
if (typeof document !== 'undefined') {
  let on = null; // the slider under the finger
  const at = x => { const r = on.box.getBoundingClientRect(), k = Math.min(1, Math.max(0, (x - r.left - 15) / (r.width - 30))), i = on.i, v = Math.round(+i.min + k * (i.max - i.min));
    if (+i.value === v) return; i.value = v; on.moved = true; i.dispatchEvent(new Event('input', { bubbles: true })); };
  document.addEventListener('input', e => { if (e.target.matches?.('[data-sl]')) paint(e.target); }, true);
  document.addEventListener('pointerdown', e => {
    const box = e.target.closest?.('.sl'); if (!box || e.button || !e.isPrimary) return;
    const i = box.querySelector('input'); on = { box, i, id: e.pointerId, x: e.clientX, from: i.value, unset: box.classList.contains('unset'), drag: e.pointerType === 'mouse', moved: false };
    try { box.setPointerCapture(e.pointerId); } catch { /* a test's made-up pointer */ }
    if (on.drag) { e.preventDefault(); i.focus({ preventScroll: true }); at(e.clientX); }
  });
  document.addEventListener('pointermove', e => { if (!on || e.pointerId !== on.id) return; if (!on.drag && Math.abs(e.clientX - on.x) < 5) return; on.drag = true; at(e.clientX); });
  const end = e => { if (!on || e.pointerId !== on.id) return; const s = on;
    if (e.type === 'pointerup') at(e.clientX); else if (s.i.value !== s.from) { s.i.value = s.from; s.i.dispatchEvent(new Event('input', { bubbles: true })); } // the page scrolled instead: put it back
    on = null; if (e.type === 'pointerup' && (s.unset || s.i.value !== s.from)) { paint(s.i); s.i.dispatchEvent(new Event('change', { bubbles: true })); } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  // Space or Return answers an unanswered slider where it stands.
  document.addEventListener('keydown', e => { const i = e.target; if (!i.matches?.('[data-sl]') || (e.key !== ' ' && e.key !== 'Enter') || !i.parentElement.classList.contains('unset')) return;
    e.preventDefault(); paint(i); i.dispatchEvent(new Event('change', { bubbles: true })); });
}
