// Avatars. A character avatar is a drawn face (Goku, Vegeta, Piccolo, Roshi; renders Rob made, review 22)
// or, until a face exists, an inked emblem in that character's color with a fitting kanji, labeled with their
// name. A fighter is only the avatar; the app's colors come from the theme.
// A photo the person picks is resized here and stored only on this phone.
import { skin } from './skins.js';
import { esc } from './ui.js';

// [id, name, emblem color, kanji]
export const CHARACTERS = [
  ['goku', 'Goku', '#ff8a2a', '悟'], ['vegeta', 'Vegeta', '#2c5fd6', '王'], ['gohan', 'Gohan', '#7b3fb5', '学'],
  ['piccolo', 'Piccolo', '#3fae49', '魔'], ['krillin', 'Krillin', '#f07c22', '友'], ['trunks', 'Trunks', '#6f5bd6', '未'],
  ['roshi', 'Master Roshi', '#e8742a', '亀'], ['bulma', 'Bulma', '#2bb3b3', '才'], ['tien', 'Tien', '#2a9d8f', '天'],
  ['yamcha', 'Yamcha', '#e8742a', '狼'], ['frieza', 'Frieza', '#ece6f5', '冷'], ['cell', 'Cell', '#3d8f3d', '完'],
  ['buu', 'Majin Buu', '#ff7ab8', '甘'], ['android18', 'Android 18', '#2c5fd6', '機'], ['broly', 'Broly', '#3fae49', '伝'],
  ['beerus', 'Beerus', '#8a5bd6', '破'], ['whis', 'Whis', '#6fa8dc', '使'], ['jiren', 'Jiren', '#d9332b', '力'],
];

// The Eras look's profile pictures (2.28): Buzz, era emblems and cats. [id, name, file in img/eras/char]
export const ERAS = [['buzz', 'Buzz', 'buzz'], ['debut', 'Debut', 'debut'], ['fearless', 'Fearless', 'fearless'], ['speaknow', 'Speak Now', 'speaknow'],
  ['red', 'Red', 'red'], ['y1989', '1989', '1989'], ['reputation', 'Reputation', 'reputation'], ['lover', 'Lover', 'lover'], ['folklore', 'folklore', 'folklore'],
  ['evermore', 'evermore', 'evermore'], ['midnights', 'Midnights', 'midnights'], ['ttpd', 'Tortured Poets', 'ttpd'], ['showgirl', 'Showgirl', 'showgirl'],
  ['catgrey', 'Grey cat', 'cat-grey'], ['ragdoll', 'Ragdoll', 'cat-ragdoll'], ['mic', 'Mic', 'mic'], ['karma', 'Karma bracelet', 'bracelet'], ['thirteen', '13', 'thirteen']];

// [id, name, aura color]: the person's own initial wrapped in a power-up glow.
// The fourth name is for Encore and Plain (2.8.2), which use no Dragon Ball words.
export const AURAS = [
  ['saiyan', 'Saiyan gold', '#f5c542', 'Gold'], ['blue', 'Divine blue', '#4fb3ff', 'Blue'], ['namek', 'Namekian green', '#3fd18f', 'Green'],
  ['majin', 'Majin pink', '#ff6fb0', 'Pink'], ['destroyer', 'Destroyer purple', '#a86bff', 'Purple'], ['kaio', 'Crimson', '#ff5a4a', 'Crimson'],
];
const auraName = a => skin().avatars === 'fighters' ? a[1] : a[3];

// Friendship-bracelet initials (2.8, the Encore skin's avatars): two letter beads on a colored cord.
export const BRACELETS = [['pink', 'Pink', '#ffb3c7'], ['sky', 'Sky', '#9fd6ff'], ['lilac', 'Lilac', '#c9b3ff'], ['mint', 'Mint', '#a8e6cf'],
  ['peach', 'Peach', '#ffcfa3'], ['butter', 'Butter', '#ffe58f']];
const bracelet = (color, letters, px) => {
  const ls = [...letters.toUpperCase()].slice(0, 2), x0 = ls.length > 1 ? 9.5 : 15;
  return `<svg viewBox="0 0 40 40" width="${px}" height="${px}" aria-hidden="true">
    <circle cx="20" cy="20" r="18" fill="${color}" stroke="#3a2a5c" stroke-width="2"/>
    <path d="M4 22 Q20 30 36 22" fill="none" stroke="#3a2a5c" stroke-width="1.6"/>
    <circle cx="6.5" cy="22.8" r="2.2" fill="#fff" stroke="#3a2a5c" stroke-width="1"/><circle cx="33.5" cy="22.8" r="2.2" fill="#fff" stroke="#3a2a5c" stroke-width="1"/>
    ${ls.map((l, i) => `<rect x="${x0 + i * 11}" y="13" width="10" height="11" rx="2.5" fill="#fff" stroke="#3a2a5c" stroke-width="1.4"/>
    <text x="${x0 + 5 + i * 11}" y="21.6" text-anchor="middle" font-size="8" font-weight="800" fill="#3a2a5c" font-family="system-ui, sans-serif">${esc(l)}</text>`).join('')}</svg>`;
};
const initials = name => { const parts = String(name || '?').trim().split(/\s+/); return parts.length > 1 ? parts[0][0] + parts[1][0] : String(name || '?').slice(0, 2); };

// An inked emblem: a colored ring, a white center and the kanji.
const emblem = (fill, kanji, px) => `<svg viewBox="0 0 40 40" width="${px}" height="${px}" aria-hidden="true">
    <circle cx="20" cy="20" r="18" fill="${fill}" stroke="#141414" stroke-width="2.5"/><circle cx="20" cy="20" r="11.5" fill="#fff" stroke="#141414" stroke-width="1.5"/>
    <text x="20" y="24.6" text-anchor="middle" font-size="13" font-weight="700" fill="#141414"
      font-family="'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Yu Gothic', system-ui, sans-serif">${esc(kanji)}</text></svg>`;

// Drawn faces (2.21, review 22): fighters with a face show it, hair breaking out past the circle; the rest keep their emblem.
// Goku sleeps through a logged rest day.
const FACES = new Set(CHARACTERS.map(c => c[0])); // all 18 fighters (2.21, reviews 22-23)
const resting = new Set(); // profile ids with a rest day logged today
export const setResting = (id, on) => { if (on) resting.add(id); else resting.delete(id); };
const face = (id, name, px, dir = 'img/char') => `<span class="av av-art av-face${dir === 'img/char' ? '' : ' av-round'}" style="width:${px}px;height:${px}px" title="${esc(name)}"><img src="${dir}/${id}.png" alt="" width="${px}" height="${px}"></span>`;

// The avatar for a profile, sized in pixels. Falls back to the plain initial in the accent color.
export function avatarHTML(p, px = 36) {
  const a = p.avatar || {};
  if (a.type === 'pet' && a.id === 'weezy') return face(resting.has(p.id) ? 'weezy-sleep' : 'weezy', 'Weezy', px, 'img/weezy/char'); // 2.34: Weezy naps through a rest day, as Buzz does
  const c = a.type === 'char' && CHARACTERS.find(x => x[0] === a.id);
  if (c && FACES.has(c[0])) return face(c[0] === 'goku' && resting.has(p.id) ? 'gokusleep' : c[0], c[1], px);
  const era = a.type === 'era' && ERAS.find(x => x[0] === a.id); // Buzz naps through a logged rest day
  if (era) return face(era[0] === 'buzz' && resting.has(p.id) ? 'buzz-sleep' : era[2], era[1], px, 'img/eras/char');
  if (c) return `<span class="av av-art" style="width:${px}px;height:${px}px" title="${esc(c[1])}">${emblem(c[2], c[3], px)}</span>`;
  const bead = a.type === 'beads' && BRACELETS.find(x => x[0] === a.id);
  if (bead) return `<span class="av av-art" style="width:${px}px;height:${px}px" title="${esc(bead[1])} bracelet">${bracelet(bead[2], initials(p.name), px)}</span>`;
  if (a.type === 'photo' && /^data:image\/(jpeg|png|webp);base64,/.test(a.img || ''))
    return `<span class="av av-art" style="width:${px}px;height:${px}px"><img src="${a.img}" alt="" width="${px}" height="${px}"></span>`;
  const aura = a.type === 'aura' && AURAS.find(x => x[0] === a.id);
  const style = `width:${px}px;height:${px}px;font-size:${Math.round(px * .42)}px` +
    (aura ? `;background:var(--s1);color:var(--tx);box-shadow:0 0 0 2px ${aura[2]},0 0 ${Math.round(px / 3)}px ${Math.round(px / 10)}px ${aura[2]}` : '');
  return `<span class="av" style="${style}" aria-hidden="true">${esc(p.name.slice(0, 1).toUpperCase())}</span>`;
}

export const avatarName = p => {
  const a = p.avatar || {};
  if (a.type === 'char') return CHARACTERS.find(x => x[0] === a.id)?.[1] || '';
  if (a.type === 'era') return ERAS.find(x => x[0] === a.id)?.[1] || '';
  if (a.type === 'aura') { const x = AURAS.find(x => x[0] === a.id); return x ? auraName(x) : ''; }
  if (a.type === 'beads') return (BRACELETS.find(x => x[0] === a.id)?.[1] || '') + ' bracelet';
  return a.type === 'photo' ? 'Your photo' : 'Your initial';
};

// The picker, shared by setup and Settings. Buttons carry data-avatar="type:id".
export function avatarPicker(p, synced = false) {
  const cur = p.avatar || { type: 'initial' };
  const on = (t, id) => cur.type === t && (id === undefined || cur.id === id);
  const self = { ...p, avatar: null };
  const fighters = `<p class="lbl" style="margin-top:12px">Fighters</p>
    <div class="avgrid">${CHARACTERS.map(([id, name]) => `<button data-avatar="char:${id}" aria-pressed="${on('char', id)}">
      ${avatarHTML({ ...p, avatar: { type: 'char', id } }, 44)}<span>${esc(name)}</span></button>`).join('')}</div>`;
  const eras = `<p class="lbl" style="margin-top:12px">Eras</p>
    <div class="avgrid">${ERAS.map(([id, name]) => `<button data-avatar="era:${id}" aria-pressed="${on('era', id)}">
      ${avatarHTML({ ...p, avatar: { type: 'era', id } }, 44)}<span>${esc(name)}</span></button>`).join('')}</div>`;
  const weezy = `<p class="lbl" style="margin-top:12px">Weezy</p>
    <div class="avgrid"><button data-avatar="pet:weezy" aria-pressed="${on('pet', 'weezy')}">${avatarHTML({ ...p, avatar: { type: 'pet', id: 'weezy' } }, 44)}<span>Weezy</span></button></div>`;
  const bracelets = `<p class="lbl" style="margin-top:12px">Bracelets</p>
    <div class="avgrid">${BRACELETS.map(([id, name]) => `<button data-avatar="beads:${id}" aria-pressed="${on('beads', id)}">
      ${avatarHTML({ ...p, avatar: { type: 'beads', id } }, 44)}<span>${esc(name)}</span></button>`).join('')}</div>`;
  // The skin's own set comes first (2.8). Fighters are Dragon Ball's only (2.8.2): Encore and Plain don't list them,
  // though a fighter picked before keeps showing as the avatar.
  const dbz = skin().avatars === 'fighters';
  return `<p class="sub">${dbz ? 'Pick a fighter, an aura, or your own photo. Goku is fan-made; Dragon Ball belongs to its creators.' : 'Pick an avatar, an aura, or your own photo.'} Your colors stay with your theme.</p>
    ${dbz ? fighters + bracelets : skin().avatars === 'eras' ? eras + bracelets : skin().avatars === 'weezy' ? weezy + bracelets : bracelets}
    <p class="lbl" style="margin-top:12px">Auras</p>
    <div class="avgrid">
      <button data-avatar="initial:" aria-pressed="${on('initial')}">${avatarHTML(self, 44)}<span>Plain</span></button>
      ${AURAS.map(a => `<button data-avatar="aura:${a[0]}" aria-pressed="${on('aura', a[0])}">
      ${avatarHTML({ ...p, avatar: { type: 'aura', id: a[0] } }, 44)}<span>${esc(auraName(a))}</span></button>`).join('')}</div>
    <p class="lbl" style="margin-top:12px">Your photo</p>
    <div class="row" style="justify-content:flex-start;gap:12px">
      ${cur.type === 'photo' ? avatarHTML(p, 44) : ''}
      <label class="cta2 filebtn">${cur.type === 'photo' ? 'Change photo' : 'Choose a photo'}<input type="file" accept="image/*" data-avatar-photo></label></div>
    <p class="note">${synced ? 'Your photo is locked with your password, then synced to your other phones. Nobody else can see it.' : 'A photo stays on this phone and in your backups only.'}</p>`;
}

// Applies a picker tap to a profile. Returns true if something changed.
export function pickAvatar(p, value) {
  const [type, id] = value.split(':');
  delete p.ownAccent; // before 2.6 a fighter also changed the colors; it no longer does
  p.avatar = type === 'initial' ? null : { type, id };
  return true;
}

// Center-crops and shrinks a picked image to 192 px so it stays small in storage and backups.
export async function photoToAvatar(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const side = Math.min(img.width, img.height), out = 192;
  const c = Object.assign(document.createElement('canvas'), { width: out, height: out });
  c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
  img.close?.();
  return { type: 'photo', img: c.toDataURL('image/jpeg', 0.82) };
}
