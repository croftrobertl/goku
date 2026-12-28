// Offline cache. Release with tools/release.sh, which bumps CACHE_VERSION here and
// VERSION in js/version.js together. The app then offers "Update" and never reloads on its own.
const CACHE_VERSION = '2.51.1';
const CACHE = 'goku-app-' + CACHE_VERSION;
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/compact.js', './js/foodclient.js', './js/foodworker.js', './js/notes.js', './js/auras.js', './js/db.js', './js/time.js', './js/crypto.js', './js/sync.js', './js/synccrypto.js', './js/syncui.js', './js/ui.js', './js/state.js', './js/validate.js',
  './js/lock.js', './js/daymerge.js', './js/profmerge.js', './js/library.js', './js/poses.js', './js/setrun.js', './js/sets.js', './js/tight.js', './js/breath.js', './js/steady.js', './js/stretch.js', './js/onboarding.js', './js/engine.js', './js/perf.js', './js/settings.js', './js/devcheck.js', './js/themes.js', './js/units.js', './js/avatar.js', './js/coach.js', './js/fuel.js', './js/activity.js', './js/insights.js', './js/homecards.js', './js/perf-score.js', './js/why.js', './js/trend.js', './js/weight.js', './js/plan.js', './js/routine.js', './js/kid.js', './js/rewards.js', './js/demo.js', './js/compare.js', './js/skills.js', './js/milestones.js', './js/homelayout.js', './js/duel.js', './js/figure.js', './js/moves.js', './js/gear.js', './js/movepicker.js', './js/movesview.js', './js/moverun.js', './js/videos.js', './js/foods.js', './js/foodplus.js', './js/fuzzy.js', './js/scouter.js', './js/saga.js', './js/calendar.js', './js/muscles.js', './js/steppics.js', './js/supplements.js', './data/interactions.json', './data/everyday.json', './data/restaurants.json', './js/nutrition.js', './js/scan.js', './js/health.js', './js/skins.js', './js/version.js',
  './img/ic/home.png', './img/ic/library.png', './img/ic/week.png', './img/ic/food.png', './img/ic/protein.png', './img/ic/history.png', './img/ic/settings.png', './img/ic/skills.png', './img/ic/you.png', './img/ic/water.png', './img/ic/supplements.png', './img/ic/workout.png', './img/ic/sport.png', './img/ic/rest.png', './img/ic/checkin.png', './img/ic/weigh.png', './img/ic/calories.png',
  './fonts/cinzel.woff2', './fonts/lora.woff2',
  './icons/apple-touch-icon.png', './icons/favicon-32.png', './icons/favicon-48.png', './icons/favicon-192.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

// The food list and barcode scanner are big and rarely change, so they live in their own
// cache that survives app updates; bump DATA_VERSION only when tools/build-foods.py or build-foundation.py runs again,
// or when tools/build-vocab.mjs says the spelling list changed.
const DATA_VERSION = 'foods-2026-11-06b';
const DATA = 'goku-data-' + DATA_VERSION;
const DATA_FILES = ['./data/foods.json', './data/foodvocab.json', './vendor/zxing.min.js']; // 2.36: foodvocab.json is new, so phones fetch only it
// Exercise drawings and the muscle map (2.4), kept across app updates; bump ART_VERSION when they change.
// The drawing list matches ART in js/muscles.js.
// Scan-only barcode files (2.11, data/upc/*.json): fetched one at a time on first scan and kept here.
// Bump UPC_VERSION only when tools/build-barcodes.py runs again.
const UPC_VERSION = 'upc-2026-11-05';
const UPC = 'goku-upc-' + UPC_VERSION;
const ART_VERSION = 'art-2026-12-28';
const ART = 'goku-art-' + ART_VERSION;
const ART_FILES = ['./img/muscles.svg', ...['goku', 'gokusleep', 'vegeta', 'gohan', 'piccolo', 'krillin', 'trunks', 'roshi', 'bulma', 'tien', 'yamcha', 'frieza', 'cell', 'buu', 'android18', 'broly', 'beerus', 'whis', 'jiren'].map(n => `./img/char/${n}.png`), ...['coach', 'wave', 'think', 'cheer', 'letstrain', 'yougotthis', 'restday', 'recharge', 'protips', 'senzu', 'scouter', 'shenron'].map(n => `./img/pose/${n}.png`), ...[1, 2, 3, 4, 5, 6, 7].flatMap(n => [`./img/balls/lit-${n}.png`, `./img/balls/dim-${n}.png`]), ...['0077', '0075', '0162', '0055', '0018', '0033', '0056', '0198', '0042', '0020', '0086', '0087', '0224', '0227',
  '0261', '0105', '0122', '0152', '0129', '0115', '0121', '0137', '0109', '0118', '0107', '0099', '0101', '0113', '0291', '0284', '0287', '0021', '0032',
  '0004', '0024', '0025', '0046', '0048', '0061', '0066', '0091', '0092', '0103', '0114', '0116', '0117', '0119', '0123', '0124', '0127', '0138',
  '0142', '0156', '0157', '0181', '0183', '0204', '0205', '0212', '0239', '0282', '0288']
  .flatMap(n => [`./img/moves/${n}-relaxation.svg`, `./img/moves/${n}-tension.svg`]),
  ...['bar-support', 'bar-pushup', 'bar-climber', 'bar-dip', 'bar-tuck', 'bar-l-sit', 'wall-pushup', 'knee-pushup', 'curl-up', 'bw-squat', 'knee-plank', 'plank', 'star-jump', 'slider-side-lunge', 'slider-climber', 'slider-knee-elbow', 'slider-arm-slide', 'aw-side-leg-lift', 'aw-hip-abduction', 'aw-kickback', 'aw-hamstring-curl', 'vest-walk', 'vest-squat', 'vest-plank', 'slider-reverse-lunge', 'slider-bridge-curl', 'vest-reverse-lunge', 'dome-balance', 'dome-step-up', 'dome-walk-over', 'dome-kneel', 'dome-plank', 'dome-toe-tap', 'dome-lunge', 'db-floor-press', 'db-floor-fly', 'db-squeeze-press', 'db-floor-pullover', 'incline-pushup', 'db-shoulder-press', 'box-squat', 'dead-bug', 'db-row', 'bird-dog', 'ab-wheel', 'calf-raise', 'crown-spot', 'child-pose', 'tripod-tuck', 'tripod-headstand', 'headstand-straddle', 'crow', 'dolphin', 'wall-l-shape', 'forearm-stand', 'legs-up-wall', 'front-splits', 'middle-splits', 'pike-fold', 'bridge-pose', 'wall-handstand',
    'arch-hold', 'arnold-press', 'assisted-pullup', 'ball-slam', 'band-chest-press', 'band-row', 'band-walk', 'battle-ropes', 'bb-row', 'bear-hold', 'box-jump', 'broad-jump', 'bulgarian', 'burpee', 'butt-kicks', 'cable-pull-through', 'copenhagen', 'cossack', 'db-front-squat', 'db-push-press', 'db-snatch', 'db-thruster', 'dead-hang', 'farmer-carry', 'goblet-squat', 'handstand-pushup', 'hanging-knee-raise', 'hanging-leg-raise', 'high-knees', 'hip-thrust', 'hollow-hold', 'hollow-rock', 'jump-rope', 'jump-squat', 'jumping-jack', 'kb-clean', 'kb-press', 'kb-snatch', 'kb-swing', 'l-sit', 'lat-pulldown', 'lateral-lunge', 'machine-row', 'machine-shoulder-press', 'mountain-climber', 'muscle-up', 'nordic-curl', 'pec-deck', 'pistol-squat', 'renegade-row', 'reverse-pec-deck', 'rowing-machine', 'russian-twist', 'scap-pullup', 'shadow-box', 'single-leg-bridge', 'single-leg-rdl', 'split-squat', 'suitcase-carry', 'tib-raise', 'trx-chest-press', 'trx-row', 'tuck-jump', 'v-up', 'wall-sit', 'ytw', 'cable-lateral-raise', 'cable-woodchop', 'pallof-press', 'negative-pullup', 'bb-hip-thrust', 'skater', 'kb-halo', 'side-plank', 'cable-face-pull', 'face-pull', 'pike-pushup'].flatMap(n => [`./img/moves/gpt/${n}-start.png`, `./img/moves/gpt/${n}-end.png`]),
  ...['air-bike', 'ankle-hops', 'elliptical', 'sled-push', 'stair-climber', 'stationary-bike', 'treadmill-run', 'treadmill-walk'].map(n => `./img/moves/gpt/${n}-end.png`),
  ...['tripod-up', 'headstand-scissor', 'headstand-diamond', 'walking-lunge'].map(n => `./img/moves/gpt/video/${n}.png`),
  ...[/*poses*/'neck-side-stretch', 'neck-diagonal-stretch', 'neck-turns', 'chin-tuck', 'cross-body-shoulder', 'floor-overhead-reach', 'hands-clasped-back', 'one-arm-wall-chest', 'overhead-triceps-stretch', 'seated-biceps-slide', 'palm-up-wrist', 'palm-down-wrist', 'palms-together-wrist', 'forearm-turns', 'standing-side-bend', 'knee-to-chest', 'lying-knee-rocks', 'chair-twist', 'counter-lean-back', 'bench-lat-stretch', 'chair-upper-back-arch', 'chair-round-reach', 'straddle-side-bend', 'standing-back-bend', 'ninety-ninety', 'couch-stretch', 'chair-figure-four', 'bed-edge-hip', 'knee-across-body', 'frog-stretch', 'outer-hip-lean', 'lunge-heel-pull', 'towel-hamstring', 'chair-hamstring', 'heel-up-hamstring', 'half-split', 'splits-over-pillows', 'side-lying-quad', 'side-shift-inner-thigh', 'kneeling-inner-thigh-rock', 'chair-inner-thigh', 'wall-straddle', 'strap-across-body', 'straddle-leg-reach', 'bent-knee-calf', 'towel-calf', 'step-heel-drop', 'toes-up-wall', 'toe-pull-back', 'foot-ball-roll', 'ankle-alphabet', 'seated-shin', 'kneeling-shin', 'march-in-place', 'heel-digs', 'shoulder-rolls', 'hip-circles', 'torso-twists', 'side-leg-swings', 'gate-openers', 'walking-knee-hugs', 'walking-quad-pulls', 'toy-soldiers', 'inchworm', 'lunge-twist-reach', 'squat-to-stand', 'spider-lunges', 'half-kneel-ankle-rock', 'mountain-pose', 'upward-salute', 'ragdoll', 'yoga-forward-fold', 'halfway-lift', 'chair-pose', 'low-lunge', 'high-lunge', 'warrior-1', 'warrior-2', 'reverse-warrior', 'triangle-pose', 'side-angle', 'pyramid-pose', 'goddess-pose', 'yoga-squat', 'gate-pose', 'revolved-triangle', 'tree-pose', 'chair-tree', 'eagle-pose', 'warrior-3', 'half-moon', 'dancer-pose', 'hand-to-toe-balance', 'standing-split', 'easy-pose', 'staff-pose', 'hero-pose', 'cow-face-pose', 'head-to-knee', 'seated-side-bend-leg', 'seated-twist-easy', 'half-fish-twist', 'heron-pose', 'chair-cat-cow', 'chair-side-bend', 'chair-forward-rest', 'chair-warrior-2', 'sphinx-pose', 'upward-dog', 'locust-pose', 'bow-pose', 'camel-pose', 'puppy-pose', 'supported-fish', 'wheel', 'boat-pose', 'low-pushup', 'reverse-plank-yoga', 'side-crow', 'eight-angle', 'firefly-pose', 'three-legged-dog', 'chair-down-dog', 'wide-legged-fold', 'final-rest', 'side-lying-rest', 'crocodile-pose', 'happy-baby', 'knees-to-chest', 'reclined-twist', 'reclined-butterfly', 'supported-bridge', 'legs-on-chair', 'belly-breathing', 'equal-breathing', 'alternate-nostril', 'humming-breath', 'pil-breathing', 'pil-neutral-spine', 'pil-pelvic-tilt', 'pil-pelvic-curl', 'pil-heel-slide', 'pil-knee-fold', 'pil-toe-tap', 'pil-knee-fallout', 'pil-knee-sway', 'pil-chest-lift', 'pil-hundred-prep', 'pil-hundred', 'pil-half-roll-back', 'pil-roll-up', 'pil-leg-circle', 'pil-rolling-ball', 'pil-single-leg-stretch', 'pil-double-leg-stretch', 'pil-scissors', 'pil-double-straight-leg', 'pil-criss-cross', 'pil-corkscrew', 'pil-neck-pull', 'pil-teaser-prep', 'pil-teaser', 'pil-hip-circle', 'pil-seal', 'pil-spine-stretch', 'pil-saw', 'pil-spine-twist', 'pil-dart', 'pil-swan-prep', 'pil-swimming', 'pil-single-leg-kick', 'pil-double-leg-kick', 'pil-shoulder-bridge', 'pil-side-kick', 'pil-side-up-down', 'pil-side-circles', 'pil-inner-thigh-lift', 'pil-mermaid', 'pil-side-bend-prep', 'pil-side-bend', 'pil-leg-pull-front', 'pil-back-support', 'pil-leg-pull-back', 'pil-kneeling-side-kick', 'pil-push-up', 'pil-wall-roll-down', 'pil-wall-bridge', 'pil-footwork', 'pil-toy-soldier', 'pil-dumb-waiter', 'pil-bow-and-arrow', 'pil-standing-leg-circle', 'shoulder-turn', 'face-down-arm-lift', 'face-down-arm-turn', 'ceiling-reach', 'seated-arm-raise', 'cat-cow', 'cobra', 'down-dog', 'hip-flexor', 'pigeon', 'ham-stretch', 'quad-stretch', 'calf-stretch', 'butterfly', 'figure-four', 'open-book', 'leg-swings', 'doorway-stretch', 'clamshell', 'arm-circles', 'single-leg-balance'].map(n => `./img/moves/pose/${n}.png`)]; // the harder versions on two headstand pages

// Drawings not on the phone yet. One that fails is tried again the next time the app opens with a connection (2.49, review 83).
async function getArt(art) {
  const have = new Set((await art.keys().catch(() => [])).map(r => new URL(r.url).pathname));
  const need = ART_FILES.filter(f => !have.has(new URL(f, self.location.href).pathname));
  let full = false;
  const one = async f => { if (full) return; try { const res = await fetch(new Request(f + '?v=' + ART_VERSION, { cache: 'reload' })); if (res.ok) await art.put(f, res); } catch (e) { if (e?.name === 'QuotaExceededError') full = true; } };
  await Promise.all(Array.from({ length: 8 }, async () => { while (need.length && !full) await one(need.shift()); }));
}
let filling = null;

// Each file is fetched with ?v=<version> so GitHub's CDN can't hand back a stale copy
// from before the release, then stored under its plain address.
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async f => {
      const res = await fetch(new Request(f + (f.includes('?') ? '&' : '?') + 'v=' + CACHE_VERSION, { cache: 'reload' }));
      if (!res.ok) throw new Error('Missing ' + f);
      await cache.put(f, res);
    }));
    const data = await caches.open(DATA);
    await Promise.all(DATA_FILES.map(async f => {
      if (await data.match(f)) return;
      const res = await fetch(new Request(f + '?v=' + DATA_VERSION, { cache: 'reload' }));
      if (res.ok) await data.put(f, res);
    }).map(x => x.catch(() => {}))); // 2.15: a big file that fails on a weak connection no longer fails the whole install; it is kept on first use instead
    const art = await caches.open(ART);
    await getArt(art); // a drawing that fails to download, or doesn't fit, never blocks the update (2.49)
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith('goku-app-') && k !== CACHE) || (k.startsWith('goku-data-') && k !== DATA) || (k.startsWith('goku-art-') && k !== ART) || (k.startsWith('goku-upc-') && k !== UPC)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data === 'FILL_ART') e.waitUntil(filling ||= caches.open(ART).then(getArt).catch(() => {}).finally(() => { filling = null; }));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') return (await cache.match('./index.html')) || fetch(req);
    if (new URL(req.url).pathname.includes('/data/upc/')) {
      const upc = await caches.open(UPC), hit = await upc.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(new Request(req.url.split('?')[0] + '?v=' + UPC_VERSION, { cache: 'reload' }));
      if (res.ok) await upc.put(req.url.split('?')[0], res.clone()).catch(() => {}); // a full phone still gets its answer (2.49)
      return res;
    }
    const hit = (await cache.match(req, { ignoreSearch: true })) || (await (await caches.open(DATA)).match(req, { ignoreSearch: true }))
      || (await (await caches.open(ART)).match(req, { ignoreSearch: true }));
    if (hit) return hit;
    // Not kept at install (2.15): data files and drawings fetched now are stored for offline use.
    const path = './' + new URL(req.url).pathname.split('/').slice(-2).join('/'), keep = DATA_FILES.includes(path) ? [DATA, DATA_VERSION] : new URL(req.url).pathname.includes('/img/') ? [ART, ART_VERSION] : null;
    if (!keep) return fetch(req);
    const res = await fetch(new Request(req.url.split('?')[0] + '?v=' + keep[1], { cache: 'reload' }));
    if (res.ok) await (await caches.open(keep[0])).put(req.url.split('?')[0], res.clone()).catch(() => {});
    return res;
  })());
});
