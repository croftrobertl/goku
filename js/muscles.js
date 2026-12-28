// Muscles and drawings (2.4).
// MAP: the muscles each move works, [main, also]. Read from how each exercise is done; stretches list
// the muscles they stretch. Regions match the shapes tagged in img/muscles.svg (tools/build-muscles.py).
// ART: start and finish drawings from Everkinetic (CC BY-SA 4.0) for moves that match one of theirs,
// with a note when the drawing uses different equipment from Goku's version.
import { esc } from './ui.js';
import { POSES } from './poses.js';
import { LIBRARY } from './library.js';

export const REGIONS = { chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms and grip',
  abs: 'Abs', obliques: 'Obliques', traps: 'Traps', lats: 'Lats', upperback: 'Upper back', lowback: 'Lower back', glutes: 'Glutes',
  hips: 'Hips', quads: 'Quads', hamstrings: 'Hamstrings', adductors: 'Inner thighs', calves: 'Calves', shins: 'Shins', neck: 'Neck' };

const m = (main, also = '') => [main.split(' '), also ? also.split(' ') : []];
const MAP = {
  'slider-reverse-lunge': m('glutes quads', 'hamstrings adductors'), 'slider-side-lunge': m('adductors glutes quads'), 'slider-climber': m('abs', 'shoulders hips quads'),
  'slider-knee-elbow': m('abs obliques', 'shoulders hips'), 'slider-bridge-curl': m('hamstrings glutes', 'lowback'), 'slider-arm-slide': m('abs shoulders', 'chest lats'),
  'aw-side-leg-lift': m('hips glutes'), 'aw-hip-abduction': m('hips glutes'), 'aw-kickback': m('glutes', 'hamstrings'), 'aw-hamstring-curl': m('hamstrings'),
  'vest-walk': m('quads glutes calves'), 'vest-squat': m('quads glutes', 'adductors hamstrings'), 'vest-reverse-lunge': m('glutes quads', 'hamstrings adductors'),
  'vest-plank': m('abs', 'shoulders obliques'),
  // 2.37 (review 56): the half balance ball, matching each move's own muscle line in moves.js.
  'dome-balance': m('calves shins', 'quads glutes abs'), 'dome-step-up': m('quads glutes', 'calves hamstrings'), 'dome-walk-over': m('quads glutes', 'calves shins'),
  'dome-kneel': m('abs', 'hips obliques lowback'), 'dome-plank': m('abs', 'shoulders glutes'), 'dome-toe-tap': m('quads calves', 'hips glutes'),
  'dome-lunge': m('glutes quads', 'hamstrings adductors'),
  // 2.48: push-up bars.
  'bar-support': m('triceps', 'shoulders abs'), 'bar-pushup': m('chest', 'shoulders triceps abs'), 'bar-climber': m('abs', 'shoulders hips quads'),
  'bar-dip': m('triceps', 'chest shoulders'), 'bar-tuck': m('abs hips', 'triceps shoulders'), 'bar-l-sit': m('abs hips', 'triceps quads shoulders'),
  'wall-pushup': m('chest', 'shoulders triceps'), 'incline-pushup': m('chest', 'shoulders triceps'), 'knee-pushup': m('chest', 'shoulders triceps'),
  pushup: m('chest', 'shoulders triceps abs'), 'decline-pushup': m('chest shoulders', 'triceps abs'), 'pike-pushup': m('shoulders', 'triceps traps'),
  'bench-dip': m('triceps', 'shoulders chest'), 'db-bench-press': m('chest', 'shoulders triceps'), 'db-floor-press': m('chest triceps', 'shoulders'),
  'db-shoulder-press': m('shoulders', 'triceps traps'), 'db-push-press': m('shoulders', 'triceps quads glutes'), 'lateral-raise': m('shoulders', 'traps'),
  'front-raise': m('shoulders', 'chest'), 'db-fly': m('chest', 'shoulders'), 'db-floor-fly': m('chest', 'shoulders'), 'db-squeeze-press': m('chest triceps', 'shoulders'), 'db-floor-pullover': m('lats chest', 'triceps abs'), 'overhead-tricep': m('triceps'), 'band-chest-press': m('chest', 'shoulders triceps'),
  'bb-bench-press': m('chest', 'shoulders triceps'), 'bb-overhead-press': m('shoulders', 'triceps traps abs'), 'trx-chest-press': m('chest', 'shoulders triceps abs'),
  'db-row': m('lats upperback', 'biceps shoulders'), 'one-arm-row': m('lats upperback', 'biceps'), 'band-row': m('upperback lats', 'biceps'),
  'band-pull-apart': m('upperback shoulders', 'traps'), 'face-pull': m('shoulders upperback', 'traps'), 'inverted-row': m('lats upperback', 'biceps abs'),
  'trx-row': m('lats upperback', 'biceps abs'), 'dead-hang': m('forearms', 'lats shoulders'), 'scap-pullup': m('traps lats', 'forearms'),
  'negative-pullup': m('lats', 'biceps upperback forearms'), pullup: m('lats', 'biceps upperback forearms'), chinup: m('lats biceps', 'upperback forearms'),
  'db-curl': m('biceps', 'forearms'), 'hammer-curl': m('biceps forearms'), 'band-curl': m('biceps', 'forearms'), 'reverse-fly': m('shoulders upperback', 'traps'),
  ytw: m('upperback traps shoulders', 'lowback'), superman: m('lowback glutes', 'hamstrings upperback'), 'bb-row': m('lats upperback', 'biceps lowback'),
  'bw-squat': m('quads glutes', 'adductors hamstrings'), 'box-squat': m('quads glutes', 'adductors hamstrings'), 'goblet-squat': m('quads glutes', 'adductors abs'),
  'db-front-squat': m('quads', 'glutes abs'), 'bb-back-squat': m('quads glutes', 'hamstrings adductors lowback'), 'sumo-squat': m('adductors glutes quads', 'hamstrings'),
  'wall-sit': m('quads', 'glutes'), 'split-squat': m('quads glutes', 'hamstrings adductors'), 'reverse-lunge': m('glutes quads', 'hamstrings adductors'),
  'forward-lunge': m('quads glutes', 'hamstrings'), 'walking-lunge': m('quads glutes', 'hamstrings calves'), 'lateral-lunge': m('adductors glutes quads'),
  'step-up': m('quads glutes', 'hamstrings calves'), bulgarian: m('quads glutes', 'adductors hamstrings'), 'glute-bridge': m('glutes', 'hamstrings lowback'),
  'single-leg-bridge': m('glutes', 'hamstrings'), 'hip-thrust': m('glutes', 'hamstrings quads'), 'db-rdl': m('hamstrings glutes', 'lowback forearms'),
  'single-leg-rdl': m('hamstrings glutes', 'lowback hips'), 'kb-deadlift': m('glutes hamstrings', 'quads lowback forearms'),
  'bb-deadlift': m('glutes hamstrings lowback', 'quads traps forearms'), 'calf-raise': m('calves'), 'good-morning': m('hamstrings lowback', 'glutes'),
  cossack: m('adductors quads glutes', 'hamstrings'), 'nordic-curl': m('hamstrings', 'calves glutes'),
  plank: m('abs', 'shoulders obliques glutes'), 'knee-plank': m('abs', 'shoulders'), 'side-plank': m('obliques', 'abs hips shoulders'), 'dead-bug': m('abs', 'hips'),
  'bird-dog': m('lowback glutes', 'abs shoulders'), crunch: m('abs', 'obliques'), bicycle: m('abs obliques', 'hips'), 'reverse-crunch': m('abs', 'hips'),
  'leg-raise': m('abs hips'), 'hollow-hold': m('abs', 'hips quads'), 'mountain-climber': m('abs shoulders', 'hips quads'), 'russian-twist': m('obliques', 'abs'),
  'v-up': m('abs', 'hips'), 'flutter-kick': m('abs hips'), 'hanging-knee-raise': m('abs hips', 'forearms'), 'hanging-leg-raise': m('abs hips', 'forearms obliques'),
  'pallof-press': m('obliques abs', 'shoulders'), 'farmer-carry': m('forearms traps', 'abs obliques'), 'bear-hold': m('abs shoulders', 'quads'),
  'jump-squat': m('quads glutes', 'calves'), 'broad-jump': m('glutes quads', 'hamstrings calves'), 'box-jump': m('quads glutes', 'calves'),
  'tuck-jump': m('quads calves', 'abs hips'), skater: m('glutes quads', 'adductors calves hips'), burpee: m('quads chest', 'shoulders triceps abs'),
  'kb-swing': m('glutes hamstrings', 'lowback shoulders forearms'), 'ball-slam': m('lats abs', 'shoulders triceps'),
  'jumping-jack': m('calves shoulders', 'glutes hips'), 'high-knees': m('hips quads', 'calves abs'), 'butt-kicks': m('hamstrings', 'calves'),
  'shadow-box': m('shoulders', 'obliques triceps calves'),
  'cat-cow': m('lowback abs'), 'child-pose': m('lowback lats', 'glutes'), cobra: m('abs', 'hips'), 'down-dog': m('hamstrings calves', 'shoulders lats'),
  'hip-flexor': m('hips', 'quads'), pigeon: m('glutes', 'hips'), 'ham-stretch': m('hamstrings', 'lowback calves'), 'quad-stretch': m('quads', 'hips'),
  'calf-stretch': m('calves'), butterfly: m('adductors'), 'figure-four': m('glutes', 'hips'), 'open-book': m('upperback chest', 'obliques'),
  'arm-circles': m('shoulders'), 'leg-swings': m('hips hamstrings', 'adductors'), 'doorway-stretch': m('chest', 'shoulders'),
  'single-leg-balance': m('calves glutes', 'hips shins'), 'band-walk': m('glutes hips'), clamshell: m('glutes hips'), copenhagen: m('adductors', 'obliques'),
  'tib-raise': m('shins'), 'ankle-hops': m('calves', 'shins'), 'hollow-rock': m('abs', 'hips'), 'arch-hold': m('lowback glutes', 'hamstrings upperback'),
  'wall-handstand': m('shoulders', 'triceps traps abs'), 'l-sit': m('abs hips', 'triceps quads'), 'bridge-pose': m('glutes', 'hamstrings lowback'),
  // Headstands, balances and big stretches (review 71). The crown-spot drill works no muscle, so it has no map.
  'tripod-tuck': m('shoulders abs', 'triceps traps'), 'tripod-headstand': m('shoulders abs', 'triceps traps'), 'headstand-straddle': m('shoulders abs adductors', 'triceps traps hips'),
  crow: m('shoulders abs', 'triceps forearms'), dolphin: m('shoulders hamstrings', 'calves abs'), 'wall-l-shape': m('shoulders abs', 'triceps hamstrings'), 'forearm-stand': m('shoulders', 'abs traps triceps'),
  'legs-up-wall': m('hamstrings', 'calves'), 'front-splits': m('hamstrings hips', 'quads'), 'middle-splits': m('adductors', 'hamstrings'), 'pike-fold': m('hamstrings', 'lowback calves'),
  // Gym machines, cables and cardio (2.8)
  'machine-chest-press': m('chest', 'shoulders triceps'), 'machine-shoulder-press': m('shoulders', 'triceps traps'), 'pec-deck': m('chest', 'shoulders'),
  'cable-crossover': m('chest', 'shoulders'), 'tricep-pushdown': m('triceps', 'forearms'), 'cable-lateral-raise': m('shoulders', 'traps'),
  'ez-skull-crusher': m('triceps'), 'db-skull-crusher': m('triceps'), 'incline-db-press': m('chest shoulders', 'triceps'), 'arnold-press': m('shoulders', 'triceps traps'),
  'db-kickback': m('triceps'), 'kb-press': m('shoulders', 'triceps abs'), 'handstand-pushup': m('shoulders triceps', 'traps abs'),
  'lat-pulldown': m('lats', 'biceps upperback'), 'seated-cable-row': m('upperback lats', 'biceps lowback'), 'cable-face-pull': m('shoulders upperback', 'traps'),
  'cable-curl': m('biceps', 'forearms'), 'straight-arm-pulldown': m('lats', 'triceps abs'), 'machine-row': m('upperback lats', 'biceps'),
  'reverse-pec-deck': m('shoulders upperback', 'traps'), 'assisted-pullup': m('lats', 'biceps upperback forearms'), 'preacher-curl': m('biceps', 'forearms'),
  'db-pullover': m('lats chest', 'triceps abs'), 'muscle-up': m('lats chest triceps', 'biceps shoulders abs forearms'),
  'leg-press': m('quads glutes', 'hamstrings adductors'), 'hack-squat': m('quads', 'glutes adductors'), 'smith-squat': m('quads glutes', 'hamstrings adductors'),
  'leg-extension': m('quads'), 'seated-leg-curl': m('hamstrings', 'calves'), 'lying-leg-curl': m('hamstrings', 'calves'), 'hip-abduction': m('hips glutes'),
  'hip-adduction': m('adductors'), 'machine-calf-raise': m('calves'), 'back-extension': m('lowback glutes', 'hamstrings'),
  'cable-pull-through': m('glutes hamstrings', 'lowback'), 'bb-front-squat': m('quads', 'glutes abs upperback'), 'bb-hip-thrust': m('glutes', 'hamstrings quads'),
  'bb-lunge': m('quads glutes', 'hamstrings adductors'), 'bb-rdl': m('hamstrings glutes', 'lowback forearms'), 'pistol-squat': m('quads glutes', 'adductors calves abs'),
  'ab-wheel': m('abs', 'lats shoulders hips'), 'cable-crunch': m('abs', 'obliques'), 'cable-woodchop': m('obliques', 'abs shoulders'),
  'suitcase-carry': m('obliques forearms', 'abs traps'), 'renegade-row': m('abs upperback', 'lats shoulders obliques'),
  'kb-clean': m('glutes hamstrings', 'shoulders forearms lowback'), 'kb-snatch': m('glutes shoulders', 'hamstrings traps forearms'),
  'db-thruster': m('quads shoulders', 'glutes triceps'), 'db-snatch': m('glutes shoulders', 'hamstrings quads traps'), 'sled-push': m('quads glutes', 'calves hamstrings'),
  'kb-halo': m('shoulders', 'upperback abs'),
  'treadmill-run': m('quads hamstrings calves', 'glutes'), 'treadmill-walk': m('calves glutes', 'quads hamstrings'), 'rowing-machine': m('quads lats upperback', 'glutes biceps hamstrings'),
  'stationary-bike': m('quads', 'glutes calves'), 'air-bike': m('quads shoulders', 'glutes chest lats'), 'stair-climber': m('glutes quads', 'calves hamstrings'),
  elliptical: m('quads glutes', 'hamstrings shoulders'), 'jump-rope': m('calves', 'shins shoulders'), 'battle-ropes': m('shoulders', 'abs forearms'),
};
const STRETCH = new Set(['cat-cow', 'child-pose', 'cobra', 'down-dog', 'hip-flexor', 'pigeon', 'ham-stretch', 'quad-stretch', 'calf-stretch', 'butterfly',
  'figure-four', 'open-book', 'doorway-stretch', 'legs-up-wall', 'front-splits', 'middle-splits', 'pike-fold']);

for (const x of LIBRARY) { MAP[x.id] = [x.main, x.also]; if (x.stretch) STRETCH.add(x.id); } // stretches, yoga and Pilates (2.45)

export const musclesOf = id => MAP[id] || null;
export const stretches = id => STRETCH.has(id);

// [Everkinetic id, note]. Each pair was checked by eye against Goku's steps.
const ART = {
  pushup: ['0077'], 'decline-pushup': ['0075'], 'bench-dip': ['0162', 'Shown with the feet up on a second bench.'], 'db-bench-press': ['0055'],
  'lateral-raise': ['0018'], 'front-raise': ['0033'], 'db-fly': ['0056'], 'overhead-tricep': ['0198'], 'bb-bench-press': ['0042'],
  'band-pull-apart': ['0020'], 'inverted-row': ['0086'], pullup: ['0087'], 'db-curl': ['0224'], 'hammer-curl': ['0227'],
  'band-curl': ['0261', 'Shown one arm at a time.'], superman: ['0105'], 'bb-back-squat': ['0122'], 'sumo-squat': ['0152'],
  'reverse-lunge': ['0129', 'Shown holding dumbbells.'], 'forward-lunge': ['0115', 'Shown holding dumbbells.'], 'walking-lunge': ['0121'],
  'step-up': ['0137', 'Shown holding dumbbells.'], 'glute-bridge': ['0109'], 'db-rdl': ['0118', 'Shown with a barbell; dumbbells move the same way.'],
  'kb-deadlift': ['0107', 'Shown with dumbbells; a kettlebell moves the same way.'], 'bb-deadlift': ['0099'],
  'good-morning': ['0101', 'Shown with a barbell on the back.'], 'side-plank': ['0113'],
  crunch: ['0291', 'Shown with the feet up on a bench.'], bicycle: ['0284'], 'reverse-crunch': ['0287'], 'leg-raise': ['0021', 'Shown lying on a bench.'],
  'reverse-fly': ['0032', 'Shown with the head resting on a bench.'],
  // 2.9 (review 5): more Everkinetic matches, each checked by eye against Goku's steps.
  'bb-overhead-press': ['0004', 'Shown seated.'], 'one-arm-row': ['0024'], 'seated-cable-row': ['0025'], 'db-pullover': ['0046'],
  'cable-crossover': ['0048'], 'incline-db-press': ['0061'], 'machine-chest-press': ['0066'], chinup: ['0091', 'Shown with a wider grip.'],
  'straight-arm-pulldown': ['0092'], 'back-extension': ['0103'], 'bb-lunge': ['0114'], 'flutter-kick': ['0116'], 'lying-leg-curl': ['0117'],
  'bb-rdl': ['0118'], 'seated-leg-curl': ['0119'], 'hack-squat': ['0123'], 'smith-squat': ['0124'], 'leg-press': ['0127'],
  'bb-front-squat': ['0138'], 'leg-extension': ['0142'], 'hip-abduction': ['0156'], 'hip-adduction': ['0157'],
  'db-skull-crusher': ['0181'], 'ez-skull-crusher': ['0183', 'Shown with a straight barbell.'], 'db-kickback': ['0204'],
  'tricep-pushdown': ['0205'], 'cable-curl': ['0212'], 'preacher-curl': ['0239'], 'machine-calf-raise': ['0282'],
  'cable-crunch': ['0288', 'Shown seated; kneeling works the same way.'],
};
// 2.32 (reviews 45 and 46): drawings made with ChatGPT in the same ink style, for moves Everkinetic doesn't have.
const GPT = new Set(['wall-pushup', 'knee-pushup', 'curl-up', 'bw-squat', 'knee-plank', 'plank', 'star-jump', 'slider-side-lunge', 'slider-climber', 'slider-knee-elbow', 'slider-arm-slide', 'aw-side-leg-lift', 'aw-hip-abduction', 'aw-kickback', 'aw-hamstring-curl', 'vest-walk', 'vest-squat', 'vest-plank',
  'slider-reverse-lunge', 'slider-bridge-curl', 'vest-reverse-lunge', // 2.35 (review 54)
  'dome-balance', 'dome-step-up', 'dome-walk-over', 'dome-kneel', 'dome-plank', 'dome-toe-tap', 'dome-lunge', // 2.37 (review 57)
  'bar-support', 'bar-pushup', 'bar-climber', 'bar-dip', 'bar-tuck', 'bar-l-sit', // 2.48: push-up bars
  'db-floor-press', 'db-floor-fly', 'db-squeeze-press', 'db-floor-pullover', 'incline-pushup', 'db-shoulder-press', 'box-squat', 'dead-bug', 'db-row', 'bird-dog', // workout videos (review 69)
  'ab-wheel', 'calf-raise', // drawings 76: an ab wheel and no weight instead of a barbell
  'crown-spot', 'child-pose', 'tripod-tuck', 'tripod-headstand', 'headstand-straddle', 'crow', 'dolphin', 'wall-l-shape', 'forearm-stand', 'legs-up-wall', 'front-splits', 'middle-splits', 'pike-fold', 'bridge-pose', 'wall-handstand', // review 71 and the Dec. 16 picks
  'arch-hold', 'arnold-press', 'assisted-pullup', 'ball-slam', 'band-chest-press', 'band-row', 'band-walk', 'battle-ropes', 'bb-row', 'bear-hold', 'box-jump', 'broad-jump', 'bulgarian', 'burpee', 'butt-kicks', 'cable-pull-through', 'copenhagen', 'cossack', 'db-front-squat', 'db-push-press', 'db-snatch', 'db-thruster', 'dead-hang', 'farmer-carry', 'goblet-squat', 'handstand-pushup', 'hanging-knee-raise', 'hanging-leg-raise', 'high-knees', 'hip-thrust', 'hollow-hold', 'hollow-rock', 'jump-rope', 'jump-squat', 'jumping-jack', 'kb-clean', 'kb-press', 'kb-snatch', 'kb-swing', 'l-sit', 'lat-pulldown', 'lateral-lunge', 'machine-row', 'machine-shoulder-press', 'mountain-climber', 'muscle-up', 'nordic-curl', 'pec-deck', 'pistol-squat', 'renegade-row', 'reverse-pec-deck', 'rowing-machine', 'russian-twist', 'scap-pullup', 'shadow-box', 'single-leg-bridge', 'single-leg-rdl', 'split-squat', 'suitcase-carry', 'tib-raise', 'trx-chest-press', 'trx-row', 'tuck-jump', 'v-up', 'wall-sit', 'ytw', 'cable-lateral-raise', 'cable-woodchop', 'pallof-press', 'negative-pullup', 'bb-hip-thrust', 'skater', 'kb-halo', 'side-plank', 'cable-face-pull', 'face-pull', 'pike-pushup']); // 2.46 (review 82): the strength moves that had no drawing
// 2.46: moves with one drawing, the position to copy (cardio machines, hops, sled).
const GPT_ONE = new Set(['air-bike', 'ankle-hops', 'elliptical', 'sled-push', 'stair-climber', 'stationary-bike', 'treadmill-run', 'treadmill-walk']);
const GPT_NOTE = { 'aw-side-leg-lift': 'Shown with the ankle weight.' };
// 2.45: the stretches, yoga poses and Pilates moves have one drawing each, the position to copy (list kept by tools/poses.mjs in js/poses.js).
export const artOf = id => POSES.has(id) ? { start: '', end: `img/moves/pose/${id}.png`, note: '', one: true } : GPT_ONE.has(id) ? { start: '', end: `img/moves/gpt/${id}-end.png`, note: '', one: true } : GPT.has(id) ? { start: `img/moves/gpt/${id}-start.png`, end: `img/moves/gpt/${id}-end.png`, note: GPT_NOTE[id] || '' } : ART[id] ? { start: `img/moves/${ART[id][0]}-relaxation.svg`, end: `img/moves/${ART[id][0]}-tension.svg`, note: ART[id][1] || '' } : null;
export const ART_FILES = [...Object.values(ART).flatMap(([n]) => [`img/moves/${n}-relaxation.svg`, `img/moves/${n}-tension.svg`]), ...[...GPT].flatMap(n => [`img/moves/gpt/${n}-start.png`, `img/moves/gpt/${n}-end.png`]), ...[...GPT_ONE].map(n => `img/moves/gpt/${n}-end.png`), ...[...POSES].map(n => `img/moves/pose/${n}.png`)];

// The muscle map (2.5): the drawing is loaded once into a hidden <symbol>, and every map on screen
// is a <use> of it. Each muscle's fill reads --m-<region>, so a map's colors are just CSS variables.
const VIEW = '0 0 406.99026 354.43411';
let ready = null, svgInner = '';
export const musclesReady = () => ready ||= fetch('img/muscles.svg').then(r => { if (!r.ok) throw new Error(); return r.text(); }).then(t => {
  const inner = svgInner = t.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  if (document.getElementById('musbody')) return true;
  document.body.insertAdjacentHTML('beforeend', `<svg id="musdefs" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><symbol id="musbody" viewBox="${VIEW}">${inner}</symbol></svg>`);
  return true;
}).catch(e => { ready = null; throw e; });

// vars: { region: color }. Draws a map, or nothing until musclesReady() has run once.
export function bodyMap(vars, { cls = '', label = '' } = {}) {
  if (!document.getElementById('musbody')) return '';
  const style = Object.entries(vars).map(([r, c]) => `--m-${r}:${c}`).join(';');
  return `<svg class="mmap ${cls}" viewBox="${VIEW}" style="${style}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}><use href="#musbody"/></svg>`;
}
const workVars = id => { const mm = musclesOf(id); if (!mm) return null;
  return Object.fromEntries([...mm[1].map(r => [r, 'var(--mus-also)']), ...mm[0].map(r => [r, 'var(--mus-main)'])]); };
export const miniMap = id => { const v = workVars(id); return v ? bodyMap(v, { cls: 'mini' }) : ''; };
export async function muscleMap(id) {
  const v = workVars(id); if (!v) return '';
  try { await musclesReady(); } catch { return ''; }
  return bodyMap(v);
}

// The line under the map: "Works: Chest · Also: Shoulders, Triceps".
export function muscleLine(id) {
  const mm = musclesOf(id); if (!mm) return '';
  const names = l => l.map(r => REGIONS[r]).join(', ');
  return `<p class="musline"><span class="key main"></span>${stretches(id) ? 'Stretches' : 'Works'}: <b>${esc(names(mm[0]))}</b>${mm[1].length ? ` <span class="k2"><span class="key also"></span>Also: ${esc(names(mm[1]))}</span>` : ''}</p>`;
}

// ---------- Body map (2.5): recovery and this week's work, by muscle ----------
// Other training counts for the muscles it mostly uses; kinds Goku can't place (sport, lift, other) don't count.
const ACT = { run: 'quads hamstrings calves glutes', soccer: 'quads hamstrings calves glutes adductors hips', bike: 'quads glutes calves',
  swim: 'lats shoulders upperback triceps chest', hike: 'quads glutes calves hamstrings' };
// sessions and acts: entries from the last 7 days; moveOf(exId) -> catalog move id or null.
export function bodyWork(sessions, acts, moveOf, today, weekStart) {
  const last = {}, week = {};
  const hit = (r, day, w) => { if (!last[r] || day > last[r]) last[r] = day; if (day >= weekStart) week[r] = (week[r] || 0) + w; };
  for (const s of sessions) for (const set of s.data.sets || []) {
    const mm = musclesOf(moveOf(set.exId)); if (!mm) continue;
    mm[0].forEach(r => hit(r, s.day, 1)); mm[1].forEach(r => hit(r, s.day, 0.5));
  }
  for (const a of acts) for (const r of (ACT[a.data.kind] || '').split(' ').filter(Boolean)) hit(r, a.day, 1);
  const days = Object.fromEntries(Object.entries(last).map(([r, d]) => [r, Math.round((Date.parse(today) - Date.parse(d)) / 864e5)]));
  return { days, week };
}
// What one workout worked (2.49, review 83): the darkest muscles had the most sets. A muscle that only helped counts as half.
export function workedCard(ids) {
  const n = {}; for (const id of ids) { const mm = musclesOf(id); if (!mm) continue; mm[0].forEach(r => { n[r] = (n[r] || 0) + 1; }); mm[1].forEach(r => { n[r] = (n[r] || 0) + 0.5; }); }
  const list = Object.keys(n).sort((a, b) => n[b] - n[a]), top = n[list[0]]; if (!top) return '';
  const map = bodyMap(Object.fromEntries(list.map(r => [r, n[r] >= top * 2 / 3 ? 'var(--mus-main)' : n[r] >= top / 3 ? 'var(--mus-also)' : 'var(--mus-faint)'])), { label: `Worked the most: ${list.filter(r => n[r] >= top * 2 / 3).map(r => REGIONS[r]).join(', ')}.` });
  return map ? `<section class="card worked"><p class="lbl">What You Worked</p>${map}</section>` : '';
}
export function bodyMapCard({ days, week }) {
  const rec = Object.fromEntries(Object.entries(days).filter(([, d]) => d <= 2).map(([r, d]) => [r, ['var(--mus-main)', 'var(--mus-also)', 'var(--mus-faint)'][d]]));
  const wk = Object.fromEntries(Object.entries(week).map(([r, n]) => [r, n >= 10 ? 'var(--mus-main)' : n >= 5 ? 'var(--mus-also)' : 'var(--mus-faint)']));
  const names = l => l.map(r => REGIONS[r]).join(', ') || 'none yet';
  const fresh = Object.keys(REGIONS).filter(r => r !== 'neck' && !(r in days));
  const map = (v, label) => { const m = bodyMap(v, { label }); return m ? `<div class="bmwrap">${m}${hitLayer()}</div>` : '<p class="sub">The body map loads once you’re online.</p>'; };
  return `<section class="card bodymap"><div class="row"><p class="lbl" style="margin:0">Body map</p>
      <div class="seg mini" role="group" aria-label="Body map view"><button data-bm="rec" aria-pressed="true">Recovery</button><button data-bm="week" aria-pressed="false">This week</button></div></div>
    <div class="bm-rec">${map(rec, `Worked today: ${names(Object.keys(days).filter(r => days[r] === 0))}. Rested 3 days or more: ${names(fresh)}.`)}
      <p class="mkey sub" aria-hidden="true"><i style="background:var(--mus-main)"></i>today <i style="background:var(--mus-also)"></i>1 day <i style="background:var(--mus-faint)"></i>2 days <i style="background:#d8d3cb"></i>rested</p></div>
    <div class="bm-week" hidden>${map(wk, `This week: ${names(Object.keys(week))}.`)}
      <p class="mkey sub" aria-hidden="true"><i style="background:var(--mus-main)"></i>10+ sets <i style="background:var(--mus-also)"></i>5–9 <i style="background:var(--mus-faint)"></i>1–4 <i style="background:#d8d3cb"></i>none</p>
      ${fresh.length ? `<p class="sub">Not trained in 7 days: ${esc(names(fresh))}.</p>` : ''}</div>
    <p class="note">Tap a muscle to see its sets this week and the moves that work it. From your circuits and other training. Supporting muscles count as half a set. If something still feels sore, swap or skip it.</p></section>`;
}
// Tap areas for the body map (2.36, review 55, from the "Bodymap" health dashboard on Dribbble): each muscle's outline box,
// measured once from a hidden copy of the drawing. Small areas sit on top, so a tap on the abs isn't the chest.
let boxes = null;
function regionBoxes() {
  if (boxes || !svgInner) return boxes || [];
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;width:407px;height:355px;visibility:hidden';
  host.innerHTML = `<svg viewBox="${VIEW}" width="407" height="355">${svgInner}</svg>`;
  document.body.append(host);
  // getBBox ignores the groups' transforms, so each box goes through the shape's own matrix into the drawing's
  // coordinates (2.38, review 60: the tap areas sat above and left of the figures).
  const place = el => { const b = el.getBBox(), m = el.getCTM(); if (!m) return b;
    const xs = [], ys = []; for (const [x, y] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]) { xs.push(m.a * x + m.c * y + m.e); ys.push(m.b * x + m.d * y + m.f); }
    const x = Math.min(...xs), y = Math.min(...ys); return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }; };
  boxes = [...host.querySelectorAll('.m')].map(el => { const r = [...el.classList].find(c => c.startsWith('m-'))?.slice(2), b = place(el); return { r, x: b.x, y: b.y, w: b.width, h: b.height }; })
    .filter(b => b.r && REGIONS[b.r] && b.r !== 'neck' && b.w > 0).sort((a, b) => b.w * b.h - a.w * a.h);
  host.remove();
  return boxes;
}
export const hitLayer = () => { const bx = regionBoxes(); return bx.length ? `<svg class="bmhit" viewBox="${VIEW}" aria-hidden="true">${bx.map(b => `<rect data-region="${b.r}" x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}"/>`).join('')}</svg>` : ''; };

export function bindBodyMap(root, onRegion = null) {
  root.querySelector('.bodymap')?.addEventListener('click', e => {
    const hit = e.target.closest('[data-region]');
    if (hit && onRegion) return onRegion(hit.dataset.region);
    const b = e.target.closest('[data-bm]'); if (!b) return;
    const card = b.closest('.bodymap');
    card.querySelectorAll('[data-bm]').forEach(x => x.setAttribute('aria-pressed', x === b));
    card.querySelector('.bm-rec').hidden = b.dataset.bm !== 'rec'; card.querySelector('.bm-week').hidden = b.dataset.bm !== 'week';
  });
}
