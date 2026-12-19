// Breathing (2.45, review 78): a circle to follow on breathing moves, and poses that are measured in breaths.
const IN = 'Breathe in', OUT = 'Breathe out';
const PATTERN = { 'belly-breathing': [[4, IN], [6, OUT]], 'pil-breathing': [[4, IN], [6, OUT]], 'humming-breath': [[4, IN], [6, 'Hum softly']], 'equal-breathing': [[3, IN], [3, OUT]],
  'alternate-nostril': [[4, 'In through the left'], [6, 'Out through the right'], [4, 'In through the right'], [6, 'Out through the left']] };
export const breathing = id => id in PATTERN;
// "count of 4" is a version of equal breathing: both halves last that long.
const patternOf = (id, stage) => { const n = /count of (\d)/.exec(stage || ''); return n ? PATTERN[id].map(([, w]) => [+n[1], w]) : PATTERN[id]; };
export const cycleSecs = (id, stage) => patternOf(id, stage).reduce((a, [s]) => a + s, 0);
// Where the breath is after t seconds: the words, the round, and whether the circle grows.
export function breathAt(id, t, stage) {
  const list = patternOf(id, stage), total = cycleSecs(id, stage); let left = t % total, i = 0;
  while (left >= list[i][0]) left -= list[i++][0];
  return { word: list[i][1], round: Math.floor(t / total) + 1, grow: i % 2 === 0, secs: list[i][0], key: Math.floor(t / total) + ':' + i };
}
export const CIRCLE = '<span class="bcirc" id="bcirc" aria-hidden="true"><i></i><b></b></span>';
// Moves the circle and changes its words; nothing is touched until the breath turns.
export function drawCircle(root, id, t, { stage = '', still = false } = {}) {
  const c = root.querySelector('#bcirc'); if (!c) return;
  const b = breathAt(id, Math.max(0, t), stage), key = still ? 'still' : b.key; if (c.dataset.key === key) return;
  c.dataset.key = key; c.querySelector('b').textContent = still ? 'Get ready' : b.word;
  const i = c.querySelector('i'); i.style.transitionDuration = still ? '0s' : b.secs + 's'; i.style.transform = `scale(${!still && b.grow ? 1 : .62})`;
}

// "5 breaths" or "Hold 3 to 5 breaths" is the fewest named. One breath is about 5 seconds: 2 in, 3 out.
export const BREATH = 5;
export const breathsOf = text => { const m = /(\d+)(?:\s*to\s*\d+)?\s*breaths?\b/.exec(text || ''); return m ? +m[1] : 0; };
export const breathCount = t => ({ n: Math.floor(t / BREATH) + 1, word: t % BREATH < 2 ? 'Breathe in' : 'Breathe out' });
