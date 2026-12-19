// Adds the drawings of the stretches, yoga poses and Pilates moves: node tools/poses.mjs <folder of cut drawings> [ids to leave out, comma separated]
// Each <id>.png becomes img/moves/pose/<id>.png (16 colours, at most 520 px on the long side), and js/poses.js and sw.js get the list.
// A move without a drawing is named at the end and shows its muscle map in the app.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as lib from '../js/library.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), [from, skip = ''] = process.argv.slice(2);
if (!from) { console.error('usage: node tools/poses.mjs <folder> [ids to leave out]'); process.exit(2); }
const left = new Set(skip.split(',').filter(Boolean)), out = path.join(root, 'img/moves/pose');
// Stretches that were in the app before the library and never had a drawing.
const OLDER = ['cat-cow', 'cobra', 'down-dog', 'hip-flexor', 'pigeon', 'ham-stretch', 'quad-stretch', 'calf-stretch', 'butterfly', 'figure-four', 'open-book', 'leg-swings', 'doorway-stretch', 'clamshell', 'arm-circles'];
const ids = [...new Set([...Object.values(lib).filter(Array.isArray).flat().filter(m => m?.steps).map(m => m.id), ...OLDER])];
fs.mkdirSync(out, { recursive: true });
const done = [], none = [];
for (const id of ids) {
  const src = path.join(from, `${id}.png`), to = path.join(out, `${id}.png`);
  if (left.has(id) || !fs.existsSync(src)) { none.push(id); fs.rmSync(to, { force: true }); continue; }
  const png = execFileSync('/opt/homebrew/bin/ffmpeg', ['-v', 'error', '-i', src, '-vf', "scale='min(520,iw)':'min(520,ih)':force_original_aspect_ratio=decrease:flags=lanczos", '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1e8 });
  fs.writeFileSync(to, execFileSync('/opt/homebrew/bin/pngquant', ['16', '--strip', '--speed', '1', '-'], { input: png, maxBuffer: 1e8 }));
  done.push(id);
}
const list = done.map(i => `'${i}'`).join(', ');
const swap = (f, re, text) => { const p = path.join(root, f), s = fs.readFileSync(p, 'utf8'); if (!re.test(s)) throw new Error(`${f}: the list was not found`); fs.writeFileSync(p, s.replace(re, () => text)); };
swap('js/poses.js', /new Set\(\[[^\]]*\]\)/, `new Set([${list}])`);
swap('sw.js', /\[\/\*poses\*\/[^\]]*\]/, `[/*poses*/${list}]`);
const size = done.reduce((a, i) => a + fs.statSync(path.join(out, `${i}.png`)).size, 0);
console.log(`${done.length} drawings, ${Math.round(size / 1024)} KB`, none.length ? `\nno drawing: ${none.join(', ')}` : '');
