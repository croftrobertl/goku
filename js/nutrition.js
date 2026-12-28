// Nutrition (1.9): a food log in the style of the big calorie-counting apps, working fully
// offline. Each day is one 'food' entry: { items: [...], water }. Each item keeps its own
// copy of the food's numbers, so history never changes if the food list is updated.
// Symptom check-ins (the old Gut log) live in the same day's 'gut' entry.
import * as db from './db.js';
import { profile, saveProfile, entries, saveEntry, deleteEntry, today, on } from './state.js';
import { esc, toast, overlay, stepper, round, guard, ask, dayPicker, sources, discardGuard, GLY } from './ui.js';
import { addDays, prettyDay } from './time.js';
import { volume, volumeUnit, volumeSteps, length, lengthUnit, lengthStep } from './units.js';
import { fuelRanges } from './fuel.js';
import { whyBtn } from './why.js';
import { bindRows, row as foldRow } from './homelayout.js';
import { feelPatterns } from './insights.js';
import { startPortion, parseAmount, servingFor, missNote, num, tidyName, portionsOf, defaultPortion, scale, sumN, lookupBarcode, NUTRIENTS, SOURCE_NOTE, fmt, kcalOf, kcalText } from './foods.js';
import { foodsReady, findFoods, matchFoods, barcodeFood, commonFood } from './foodclient.js';
import { scanBarcode } from './scan.js';
import { choices, flipChoice, shutChoice, keepFocus, isOpen } from './coach.js';
import { slider, dropWord, popout, closePopout, listSheet } from './compact.js';
import { suppCard, bindSupps, recentSupps, suppNamed } from './supplements.js';
import { noteServing, openAmount, copyItems, dropCopied, weekFood, recipeFood, recipeServing, cleanMakes, whatFits } from './foodplus.js';

// The person's own foods (from a label) shaped like database foods (moved here from foods.js in 2.36).
export async function myFoods() {
  return (await entries('myfood')).map(e => ({ i: 'my:' + e.id, mine: e, name: e.data.name, brand: e.data.brand || '', per: e.data.per, unit: e.data.unit || 'g',
    portions: `${e.data.serving}|${e.data.servingG}`, upc: e.data.upc || '', src: 'mine', ...(e.data.items ? { recipe: true } : {}), key: (e.data.name + ' ' + (e.data.brand || '')).toLowerCase() }));
}

export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snacks', 'Snacks']];
// A small barcode picture, so the scan button is recognizable at a glance.
const BARCODE = '<svg viewBox="0 0 34 22" aria-hidden="true">' + [[0, 2], [3, 1], [5, 3], [9, 1], [11, 2], [14, 1], [16, 3], [20, 1], [22, 2], [25, 1], [27, 1], [29, 3], [33, 1]]
  .map(([x, w]) => `<rect x="${x}" y="1" width="${w}" height="20" fill="currentColor"/>`).join('') + '</svg>';
const ARROW_UP = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 13l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ARROW_DOWN = ARROW_UP.replace('M4 13l6-6 6 6', 'M4 7l6 6 6-6');
const mealName = k => MEALS.find(m => m[0] === k)?.[1] || 'Snacks';
const SYMPTOMS = [['heartburn', 'Heartburn'], ['cramps', 'Cramps'], ['gas', 'Gas'], ['nausea', 'Nausea'], ['lowEnergy', 'Low energy']];
// Symptoms are one grouped list (2.31, reviews 42 and 43). Bloating is a tick like the rest, with
// How bad? 1 to 10 under it once ticked; unticked is stored as 0, as the old 0-to-10 scale did.
const SYM_GROUPS = [['Chest and stomach', ['heartburn', 'nausea']], ['Belly', ['bloat', 'gas', 'cramps']], ['Other', ['lowEnergy']]];
const symName = k => k === 'bloat' ? 'Bloating' : SYMPTOMS.find(x => x[0] === k)[1];
const symOn = (g, k) => k === 'bloat' ? g.bloat >= 1 : !!g[k];
function symptomList(g) {
  const open = isOpen('symptoms'), names = SYM_GROUPS.flatMap(([, ks]) => ks).filter(k => symOn(g, k)).map(symName);
  const text = names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ') || 'None picked. Tap to choose';
  const row = k => `<button class="chr many" data-sym="${k}" aria-pressed="${symOn(g, k)}"><span class="cht"><b>${symName(k)}</b></span><i class="chk" aria-hidden="true"></i></button>`
    + (k === 'bloat' && symOn(g, k) ? `<div class="chsev"><p class="sub">How bad? 1 = mild, 10 = worst</p>${stepper('bloat', g.bloat, 'bloating')}</div>` : '');
  return `<div class="chl"><button class="chfold field${names.length ? '' : ' empty'}" data-open="symptoms" aria-expanded="${open}" aria-label="${esc('Symptoms: ' + text)}"><span>${esc(text)}</span></button>
    ${open ? SYM_GROUPS.map(([h, ks]) => `<p class="chhead">${h}</p>${ks.map(row).join('')}`).join('') + '<button class="chdone" data-open="symptoms">Done</button>' : ''}</div>`;
}
// Daily check-in (2.14, review 9): the short wellness questions coaches use, in Goku's own words, each 1 to 5
// (after Hooper and Mackinnon 1995; McLean et al. 2010). Gymnastics profiles answer these in their own check-in.
const WELL = [['energy', 'Energy', 'Drained', 'Great'], ['soreness', 'Muscle soreness', 'None', 'Very sore'],
  ['stress', 'Stress', 'Calm', 'Very stressed'], ['mood', 'Mood', 'Low', 'Great']];
const wellScale = (g, [k, label, lo, hi]) => `<div class="q"><p class="lbl">${label}</p>${slider('well:' + k, g[k] ?? null, { label, lo, hi, mid: g[k] == null ? '<span class="slno">Not answered</span>' : `<button type="button" class="link slno" data-unwell="${k}" aria-label="Clear ${esc(label.toLowerCase())}">Clear</button>` })}</div>`;

let chainSort = 'best'; // how a restaurant's menu is sorted in food search; kept while the app is open
let navAuto = true; // nobody picked the day, so it follows today (2.45)
let navDay = null, navFor = null, hist = null; // // navFor: the profile the chosen day belongs to
export const forgetHistory = () => { hist = null; };
export const resetNutritionDay = () => { navDay = null; hist = null; navAuto = true; };
export const openNutritionDay = day => { navDay = day; navAuto = day === today(); navFor = profile().id; window.goku.go('nutrition'); };

const foodId = (p, day) => p.id + ':food:' + day;
// An empty day is removed rather than saved, so it never counts as a logged day.
const saveDay = (p, day, food, keep = false) => {
  if (!keep) hist = null; // water taps keep the cached history; foods change the pattern finder
  return food.items.length || food.water ? saveEntry('food', food, { id: foodId(p, day), day }) : db.del('entries', foodId(p, day));
};
export const gutId = (p, day) => p.id + ':gut:' + day;
// The last four weeks of days (2.19, review 12), today at the right end; swipe for older days. Each ring shows how much
// of the calorie target that day logged, or, with no target, whether anything was logged.
async function dayRow(p, day, t, target) {
  const kc = {};
  for (const e of await entries('food', p)) if (e.day >= addDays(t, -27)) kc[e.day] = (e.data.items || []).length ? Math.round(sumN(e.data.items).kcal || 0) || 1 : 0;
  const cell = d => { const k = kc[d] || 0, pct = target ? Math.min(1, k / target) : k ? 1 : 0, r = 15, c = 2 * Math.PI * r, wd = new Date(d + 'T12:00:00Z');
    const on = d === day, name = wd.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
    return `<button class="dcell" data-nday="${d}" aria-pressed="${on}" aria-label="${esc(name)}${d === t ? ', today' : ''}${k ? target ? `, ${k.toLocaleString('en-US')} of ${target.toLocaleString('en-US')} calories` : ', food logged' : ', nothing logged'}">
      <span aria-hidden="true">${'SMTWTFS'[wd.getUTCDay()]}</span><span class="dring"><svg viewBox="0 0 38 38" aria-hidden="true"><circle class="dt" cx="19" cy="19" r="${r}"/>${pct ? `<circle class="df" cx="19" cy="19" r="${r}" stroke-dasharray="${(c * pct).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg><b>${+d.slice(8)}</b></span></button>`; };
  return `<div class="dayrow" role="group" aria-label="Nutrition day">${Array.from({ length: 28 }, (_, i) => cell(addDays(t, i - 27))).join('')}</div>`;
}

async function readDay(p, day) {
  const food = (await db.get('entries', foodId(p, day)))?.data || { items: [], water: null };
  const gut = (await db.get('entries', gutId(p, day)))?.data || null;
  return { food, gut };
}
// Older Gut logs had quick protein taps and fluids; they still count toward the day.
const legacyItems = gut => (gut?.protein || []).map((g, i) => ({ meal: 'snacks', name: 'Protein (quick add)', quick: true, n: { p: g }, legacy: i }));
const waterOf = (food, gut) => food.water ?? gut?.fluidsOz ?? 0;

// Protein in a day, for the weekly recap and anywhere else that needs it.
export const dayProtein = (food, gut) => Math.round(sumN([...(food?.items || []), ...legacyItems(gut)]).p || 0); // the same sum Nutrition shows (2.49)

// One pass over the log for a picker's Recent list: newest first, one per food.
async function recentItems(p) {
  const days = (await entries('food', p)).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 30);
  const seen = new Set(), out = [];
  for (const d of days) for (const it of [...d.data.items].reverse()) {
    const k = (it.name + '|' + it.brand).toLowerCase();
    if (!it.quick && !seen.has(k)) { seen.add(k); out.push(it); }
  }
  return out.slice(0, 40);
}

let movingPantry = false;
// Pantry foods from the old Gut log become "My foods" the first time Nutrition opens.
async function movePantry(p) {
  if (!p.settings.pantry?.length || movingPantry) return;
  movingPantry = true;
  const list = p.settings.pantry;
  p.settings.pantry = []; // cleared in the profile itself, so a restored backup can't copy them twice
  await saveProfile(p);
  for (const x of list) await saveEntry('myfood', { name: x.n, brand: '', upc: '', unit: 'g', serving: '1 serving', servingG: 100,
    per: { kcal: null, p: x.g, c: null, f: null, fib: null, sug: null, na: null, sat: null } }, { day: '1970-01-01' });
  movingPantry = false;
}

// ---------- The tab ----------
export async function nutritionView() {
  const p = profile();
  const t = today();
  const tm = addDays(t, 1); // tomorrow can be planned (2.49, review 83)
  if (!navDay || navAuto || navDay > tm || navFor !== p.id) { navDay = t; navFor = p.id; navAuto = true; } // another profile's day never carries over
  const day = navDay;
  await movePantry(p);
  const { food, gut } = await readDay(p, day);
  const ahead = day === tm, plan = ahead ? food.items.length : (await readDay(p, tm)).food.items.length;
  const dayWord = d => d === t ? 'Today' : d === tm ? 'Tomorrow' : d === addDays(t, -1) ? 'Yesterday' : prettyDay(d);
  const items = [...food.items, ...legacyItems(gut)];
  const prevDay = addDays(day, -1), yd = (await readDay(p, prevDay)).food.items || []; // for the copy lines
  const tot = sumN(items);
  const noKcal = items.filter(it => it.n?.kcal == null).length; // they count as zero, so the day says so (2.46)
  const target = p.settings.kcalTarget || null;
  // Calorie targets and waist size are off on Gymnastics and practice-log profiles until turned on in Settings (2.16, review 10); a target or waist already in use keeps showing.
  const bodyOn = p.kind !== 'perf' || p.settings.bodyGoals === true || !!target || p.settings.trackWaist === true;
  const own = p.settings.proteinPer === 'meal' ? null : p.settings.proteinTarget;
  const range = fuelRanges(p, 0);
  const pGoal = own || range?.aim || null;
  const macroK = (tot.p || 0) * 4 + (tot.c || 0) * 4 + (tot.f || 0) * 9;
  // Whole-number shares that always add up to 100 (2.9): the largest remainders get the leftover points.
  const shares = (() => { if (!macroK) return [0, 0, 0];
    const raw = [(tot.p || 0) * 4, (tot.c || 0) * 4, (tot.f || 0) * 9].map(v => v / macroK * 100), out = raw.map(Math.floor);
    raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - out.reduce((a, b) => a + b, 0)).forEach(([, i]) => out[i]++);
    return out; })();
  const meals = mealRing(items, day === t ? 'today’s' : null, day);
  const symptomsOn = on(p, 'gut');
  // Read the whole history once and reuse it until a symptom or food changes (water taps don't).
  if (symptomsOn && (!hist || hist.id !== p.id)) hist = { id: p.id, gut: await entries('gut', p), food: await entries('food', p), pattern: null };
  const allGut = symptomsOn ? hist.gut : [], allFood = symptomsOn ? hist.food : [];
  if (symptomsOn && !hist.pattern) hist.pattern = patternCard(feelPatterns(mergeForPatterns(allGut, allFood)), p.kind !== 'perf');
  const water = waterOf(food, gut);
  const recent = on(p, 'nutrition') ? await recentSupps(p) : [];

  const known = day === t && (await everLogged(p)); // there is something to suggest
  const save = () => saveDay(p, day, food);
  const g = gut || { bloat: null, foods: [], supplements: [], fluidsOz: 0, protein: [], amWaist: null, pmWaist: null };
  const saveGut = () => { hist = null; return saveEntry('gut', g, { id: gutId(p, day), day }); };
  // The daily check-in shows where the profile has no check-in of its own (Gymnastics has readiness).
  const wellOn = p.kind !== 'perf';
  const healthSleep = wellOn ? (await entries('sleep', p)).find(x => x.day === day)?.data.hours ?? null : null;
  const stomachSet = g.bloat != null || SYMPTOMS.some(([k]) => g[k]) || g.amWaist != null || g.pmWaist != null;
  const stomach = `<p class="lbl" style="margin-top:10px">Symptoms</p>${symptomList(g)}
        ${g.amWaist != null || g.pmWaist != null || p.settings.trackWaist ? `<p class="lbl" style="margin-top:12px">Waist (${lengthUnit(p) === 'cm' ? 'cm' : 'inches'})</p>
          <div class="waist"><span>Morning</span>${stepper('amWaist', length(g.amWaist, p) ?? 'none', 'morning waist')}
          <span>Evening</span>${stepper('pmWaist', length(g.pmWaist, p) ?? 'none', 'evening waist')}</div>`
          : bodyOn ? '<button class="link" id="trackWaist" style="margin-top:8px">Also track waist size</button>' : ''}`;

  const mealCard = ([k, label]) => {
    const list = items.map((it, idx) => [it, idx]).filter(([it]) => (it.meal || 'snacks') === k);
    if (!list.length) return ''; // empty meals fold away; the line under them names what's left
    const kc = sumN(list.map(x => x[0])).kcal; // whole calories per food, as each row shows them (2.46)
    return `<section class="card meal"><div class="row"><h2 style="margin:0">${label}</h2><span class="num sub">${kc.toLocaleString('en-US')} calories</span></div>
      ${list.length ? `<ul class="list">${list.map(([it, idx]) => `<li><button class="itemrow" data-item="${idx}" aria-label="Edit ${esc(it.name)}">
        <span><b>${esc(tidyName(it.name, it.src))}</b>${it.brand ? ` <span class="sub">${esc(it.brand)}</span>` : ''}<br><span class="chain">${esc(amountText(it))}</span></span>
        <span class="num">${kcalText(it.n) ?? '—'}</span></button></li>`).join('')}</ul>` : ''}
      ${list.some(([it]) => it.legacy === undefined) ? `<p class="mealmenu">${dropWord(`data-mealmenu="${k}"`, 'Save or Copy', `${label}: save as a meal, or copy these foods`)}</p>` : ''}
      </section>`;
  };

  return {
    html: `<h1 style="margin:0;text-align:left">Nutrition</h1>${await dayRow(p, day, t, target)}
    ${ahead ? `<p class="sub tmline">Planning tomorrow, ${esc(prettyDay(tm))}. <button class="link" id="tmBack">Back to Today</button></p>`
      : plan ? `<p class="sub tmline">Tomorrow has ${plan} food${plan === 1 ? '' : 's'} planned. <button class="link" id="tmSee">See Tomorrow</button></p>` : ''}
    <div class="cols" style="margin-top:12px"><div>
      <section class="card sum">
        <div class="ringd">${calRing(tot.kcal || 0, target, day === t ? 'today' : 'on ' + prettyDay(day))}
        ${meals ? `<p class="mrlink"><button class="link" id="mealRing" aria-haspopup="dialog">Where ${day === t ? 'Today’s' : 'the'} Calories Came From</button></p>` : ''}
        ${noKcal ? `<p class="sub nobal" style="text-align:center;margin-top:6px">${noKcal === 1 ? '1 food has' : `${noKcal} foods have`} no calorie number.</p>` : ''}
        <div class="macros">
          <div class="mp"><b class="num">${fmt(tot.p)}</b><span>Protein</span></div>
          <div class="mc"><b class="num">${fmt(tot.c)}</b><span>Carbs</span></div>
          <div class="mf"><b class="num">${fmt(tot.f)}</b><span>Fat</span></div>
          <div class="mfb"><b class="num">${fmt(tot.fib)}</b><span>Fiber</span></div></div>
        ${range ? `<p class="sub nobal" style="text-align:center;margin-top:6px">Your protein range: ${range.protein[0]}–${range.protein[1]} g a day ${whyBtn('protein', '0')}</p>` : ''}
        <div class="row" style="justify-content:center;margin-top:8px;gap:8px">${bodyOn ? `<button class="link" id="kcalTarget">${target ? 'Change calorie target' : 'Set a calorie target'}</button>` : ''}
          <button class="link" id="dayDetail">All nutrients ${GLY.right}</button></div></div>
        <div class="qadd"><button class="cta2" id="addFood">+ Food</button>${ahead ? '' : '<button class="cta2" id="addWater">+ Water</button>'}
          <button class="cta2" id="scanFood">${BARCODE}<span>Scan</span></button></div>
        ${day === t && target > (tot.kcal || 0) && known ? '<p class="fitline"><button class="link" id="fitsToday">What Fits Today?</button></p>' : ''}
      </section>
      ${ahead ? '' : await foodRows(p, t, day)}
      ${MEALS.map(mealCard).join('')}
      ${(() => { const empty = MEALS.filter(([k]) => !items.some(it => (it.meal || 'snacks') === k)).map(m => m[1]);
        return empty.length === 4 ? `<p class="sub" style="text-align:center;margin:-6px 0 18px">${day === t ? 'Nothing logged yet. Tap + Food to start the day.' : ahead ? 'Nothing planned yet. Tap + Food to plan a meal.' : `Nothing logged for ${esc(prettyDay(day))}. Tap + Food to add some.`}</p>${yd.length && !items.length ? `<div class="row copyday"><button class="link" id="copyYday">${day === t ? "Copy Yesterday's Foods" : `Copy Foods From ${esc(dayWord(prevDay))}`}</button></div>` : ''}`
          : empty.length ? `<p class="sub" style="text-align:center;margin:-6px 0 18px">${ahead ? 'Not planned yet' : 'Not logged yet'}: ${empty.join(' · ')}</p>` : ''; })()}
    </div>${ahead ? '' : `<div>
      <section class="card"><div class="row"><p class="lbl" style="margin:0">Water</p><span class="num big">${esc(volume(water, p))} <span class="sub">${volumeUnit(p)}</span></span></div>
        ${glasses(water, p)}
        <div class="row" style="justify-content:center;gap:8px;margin-top:8px">${volumeSteps(p).map(([label, oz]) => `<button class="cta2" data-fl="${oz}">${label > 0 ? '+' : '−'}${Math.abs(label)}</button>`).join('')}</div></section>
      ${suppCard(gut, recent, p.settings.meds || [], day === t ? 'today' : 'on ' + prettyDay(day))}
      ${symptomsOn ? `<details class="card fold feel" ${gut || isOpen('symptoms') ? 'open' : ''}><summary class="lbl">${day === t ? 'How you feel today' : 'How you felt on ' + esc(prettyDay(day))}</summary>
        ${wellOn ? `<p class="sub">Optional, about 20 seconds. The pattern finder below shows what lines up with good and bad days.</p>
        ${wellScale(g, WELL[0])}
        <div class="q"><p class="lbl">Sleep last night (hours)</p>${stepper('sleepH', g.sleepH ?? 'none', 'sleep')}</div>
        ${WELL.slice(1).map(w => wellScale(g, w)).join('')}
        <details class="fold" ${stomachSet ? 'open' : ''} style="margin-top:12px"><summary>Stomach</summary>${stomach}</details>`
        : `<p class="sub">Optional. It helps the pattern finder spot foods that line up with bad days.</p>${stomach}`}
      </details>
      ${hist.pattern}` : ''}
      ${sources([esc(SOURCE_NOTE)])}
    </div>`}</div>`,
    bind(root) {
      { const r = root.querySelector('.dayrow'), on = r?.querySelector('[aria-pressed="true"]'); if (r) r.scrollLeft = on ? on.offsetLeft - r.clientWidth + on.offsetWidth + 4 : r.scrollWidth; } // today, or the chosen day, at the right edge
      bindRows(root);
      bindSupps(root, g, async () => { await saveGut(); window.goku.render(); }, recent);
      // Water taps skip the busy guard and save once the tapping stops, so eight quick taps add eight glasses.
      let waterT = null;
      root.addEventListener('click', e => {
        const b = e.target.closest('button[data-fl]'); if (!b || b.closest('.overlay')) return;
        food.water = Math.max(0, round((food.water ?? water) + +b.dataset.fl, 2));
        clearTimeout(waterT); waterT = setTimeout(async () => { await saveDay(p, day, food, true); window.goku.render(); }, 250);
      });
      root.addEventListener('click', guard(async e => {
        const b = e.target.closest('button'); if (!b || b.closest('.overlay') || b.closest('.supps') || b.dataset.fl) return;
        if (b.dataset.nday && b.closest('.dayrow')) { navDay = b.dataset.nday; navAuto = navDay === t; return window.goku.render(); }
        if (b.dataset.nday && b.closest('.foodweek')) return openNutritionDay(b.dataset.nday);
        if (b.id === 'mealRing') return mealSheet(meals);
        if (b.dataset.dayshift) { navDay = addDays(day, +b.dataset.dayshift); if (navDay < addDays(t, -60)) navDay = addDays(t, -60); navAuto = navDay === t; return window.goku.render(); }
        if (b.id === 'tmSee' || b.id === 'tmBack') { navDay = b.id === 'tmSee' ? tm : t; navAuto = navDay === t; await window.goku.render(); return document.getElementById(b.id === 'tmSee' ? 'tmBack' : 'tmSee')?.focus({ preventScroll: true }); }
        if (b.id === 'fitsToday') return fitsSheet(p, day, target, tot);
        if (b.id === 'addFood') return addFood(nowMeal(), day);
        if (b.id === 'addWater') return waterSheet(p, day, food, water);
        if (b.id === 'scanFood') return addFood(nowMeal(), day, { scan: true });
        if (b.dataset.item !== undefined) {
          const it = items[+b.dataset.item];
          if (it.legacy !== undefined) { if (await ask('Delete this quick protein entry?', esc(it.n.p + ' g'), [{ label: 'Delete', value: true, danger: true }])) { g.protein.splice(it.legacy, 1); await saveGut(); window.goku.render(); } return; }
          return editItem(food, food.items.indexOf(it), day);
        }
        if (b.id === 'copyYday') return copyFoods(p, yd, day, null, `from ${ahead ? 'today' : day === t ? 'yesterday' : prettyDay(prevDay)}`);
        // One menu per meal: save it, or copy it. Each copy is a new entry; the foods it came from stay as they are.
        if (b.dataset.mealmenu) { const k = b.dataset.mealmenu, inMeal = l => l.filter(it => (it.meal || 'snacks') === k), mine = inMeal(food.items), prev = inMeal(yd), next = addDays(day, 1);
          return popout(b, [...(mine.length >= 2 ? [['save', 'Save as a Meal']] : []), ['other', day === t ? 'Copy to Another Meal Today' : 'Copy to Another Meal This Day'],
            ...(ahead ? [] : [['next', day === t ? 'Copy to Tomorrow' : next === t ? 'Copy to Today' : `Copy to ${prettyDay(next)}`]]), ...(prev.length ? [['prev', `Copy From ${dayWord(prevDay)}`]] : [])], null, v => {
            if (v === 'save') return saveMeal(mine);
            if (v === 'next') return copyFoods(p, mine, next, k, `to ${day === t ? 'tomorrow' : next === t ? 'today' : prettyDay(next)}`);
            if (v === 'prev') return copyFoods(p, prev, day, k, `from ${ahead ? 'today' : day === t ? 'yesterday' : prettyDay(prevDay)}`);
            popout(b, MEALS.filter(m => m[0] !== k), null, to => copyFoods(p, mine, day, to, `to ${mealName(to)}`), { label: 'Copy to which meal?', width: 200 });
          }, { label: `Save or copy ${mealName(k)}`, width: 280 }); }
        if (b.id === 'kcalTarget') return setTarget(p);
        if (b.id === 'dayDetail') return dayDetail(items, day);
        if (b.id === 'trackWaist') { p.settings.trackWaist = true; await saveProfile(p); return window.goku.render(); }
        const st = b.closest('[data-step]');
        if (st && b.dataset.d) {
          const k = st.dataset.step, d = +b.dataset.d;
          if (k === 'bloat') g.bloat = Math.min(10, Math.max(1, (g.bloat || 1) + d));
          // Sleep starts from the night Apple Health or Scouter recorded, else the last answer, else 7 hours.
          else if (k === 'sleepH') { const base = g.sleepH ?? healthSleep ?? allGut.map(x => x.data.sleepH).filter(v => v != null).pop() ?? 7;
            g.sleepH = g.sleepH == null ? base : Math.min(14, Math.max(0, round(base + d * 0.5, 1))); }
          else { const last = allGut.map(x => x.data.amWaist ?? x.data.pmWaist).filter(v => v != null).pop() ?? 34; g[k] = Math.max(15, round((g[k] ?? last) + d * lengthStep(p), 3)); }
          await saveGut(); return window.goku.render();
        }
        // Redrawing replaces the list, so the keyboard's place is put back on the same button.
        const refocus = sel => window.goku.render().then(() => document.querySelector(sel)?.focus({ preventScroll: true }));
        if (b.dataset.open === 'symptoms') { flipChoice('symptoms'); return refocus(`[data-open="symptoms"]${b.classList.contains('chdone') ? ':not(.chdone)' : ''}`); }
        if (b.dataset.sym) { const k = b.dataset.sym;
          if (k === 'bloat') g.bloat = g.bloat >= 1 ? 0 : 1; else { g[k] = !g[k]; g.bloat ??= 0; } // a ticked list answers bloating too
          await saveGut(); return refocus(`[data-sym="${k}"]`); }
        if (b.dataset.unwell) { const k = b.dataset.unwell; delete g[k]; await saveGut(); return refocus(`[data-sl="well:${k}"]`); }
      }));
      root.addEventListener('change', async e => { const k = e.target.dataset.sl?.split(':'); if (k?.[0] !== 'well') return;
        g[k[1]] = +e.target.value; const keep = document.activeElement === e.target; await saveGut(); await window.goku.render(); if (keep) document.querySelector(`[data-sl="well:${k[1]}"]`)?.focus({ preventScroll: true }); });
    },
  };
}

// The meal guess follows the profile's time zone, like the day itself does.
// The calorie ring (2.5): calories left of a target, or just today's calories without one.
function calRing(kcal, target, when = 'today') { // a past day is named (2.8.2)
  // Without a target a ring would have nothing to fill toward, so it shows the number alone.
  if (!target) return `<span class="ring plain"><span class="rv"><b class="num">${Math.round(kcal).toLocaleString('en-US')}</b><span class="sub">calories ${esc(when)}</span></span></span>`;
  kcal = Math.round(kcal); // rounded once, then subtracted (2.46), so the ring's three numbers always add up
  const R = 52, C = 2 * Math.PI * R, pct = Math.min(1, kcal / target), over = kcal > target;
  const big = Math.abs(target - kcal).toLocaleString('en-US'), small = over ? 'over' : 'left';
  return `<span class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${R}" class="rt"/>
    <circle cx="60" cy="60" r="${R}" class="rf${over ? ' over' : ''}" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 60 60)"/></svg>
    <span class="rv"><b class="num">${big}</b><span class="sub">${small}</span><span class="sub">${Math.round(kcal).toLocaleString('en-US')} of ${target.toLocaleString('en-US')}</span></span></span>`;
}

// Where the day's calories came from (2.36, review 55, from the "Spendly" finance dashboard on Dribbble): a ring by meal,
// once two meals have calories. It opens from a link under the calorie ring (2.51, review 86).
const MEAL_COLOR = { breakfast: '#ff9f43', lunch: '#5ea4ff', dinner: '#8c6cff', snacks: '#19a974' };
function mealSheet(html) {
  const { el, close } = overlay(`<div class="qasheet"><div class="qagrab" aria-hidden="true"></div><div class="row">${html.match(/<h2>.*?<\/h2>/)[0]}<button class="cta2 qax" id="x" data-close aria-label="Close">${GLY.close}</button></div>${html.replace(/<h2>.*?<\/h2>/, '')}</div>`, { label: 'Calories by meal' });
  el.classList.add('kiov'); el.addEventListener('click', e => { if (e.target.closest('#x') || !e.target.closest('.qasheet')) close(); });
}
function mealRing(items, whose, day) {
  const by = MEALS.map(([k, n]) => [k, n, items.filter(it => (it.meal || 'snacks') === k).reduce((a, it) => a + Math.round(it.n?.kcal || 0), 0)]).filter(x => x[2] > 0);
  if (by.length < 2) return '';
  const tot = by.reduce((a, x) => a + x[2], 0), R = 54, C = 2 * Math.PI * R; let at = 0;
  const arcs = by.map(([k, , v]) => { const len = C * v / tot, a = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${MEAL_COLOR[k]}" stroke-width="22" stroke-dasharray="${Math.max(0, len - 3).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-at).toFixed(1)}" transform="rotate(-90 70 70)"/>`; at += len; return a; }).join('');
  const pcts = by.map(x => Math.round(x[2] / tot * 100)); pcts[pcts.indexOf(Math.max(...pcts))] += 100 - pcts.reduce((a, b) => a + b, 0); // they add up to 100
  return `<section class="card mealring"><h2>${whose ? `Where ${whose} calories came from` : `Where the calories came from on ${esc(prettyDay(day))}`}</h2>
    <div class="mrrow"><svg viewBox="0 0 140 140" width="130" height="130" role="img" aria-label="${by.map(([, n], i) => `${n} ${pcts[i]} percent`).join(', ')}">${arcs}
      <text x="70" y="68" text-anchor="middle" class="mrt">${Math.round(tot).toLocaleString('en-US')}</text><text x="70" y="88" text-anchor="middle" class="mrs">calories</text></svg>
    <ul class="list">${by.map(([k, n], i) => `<li><span><i class="mrdot" style="background:${MEAL_COLOR[k]}"></i>${n}</span><b class="num">${pcts[i]}%</b></li>`).join('')}</ul></div></section>`;
}

// Ki charge bar: fills like a power level; the protein one bursts when it reaches the goal.
// (Calories only fill: going past a calorie target isn't a win.)
function kiBar(label, value, goal, unit, note, burst) {
  const pct = Math.min(100, value / goal * 100), full = burst && value >= goal;
  return `<div class="ki${full ? ' full' : ''}"><div class="row"><span class="kil">${label}</span><b class="num">${Math.round(value)}${unit} / ${goal}${unit}</b></div>
    <div class="kibar" role="img" aria-label="${label}: ${Math.round(pct)} percent of ${goal}${unit}"><i style="width:${pct}%"></i></div>
    <p class="sub kin">${esc(note)}</p></div>`;
}
// Water as glasses: one per 8 oz (or 250 ml), eight shown. A picture of what's logged, not a target.
const GLASS = '<svg viewBox="0 0 20 26" aria-hidden="true"><path d="M2 2h16l-2 21a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" class="gl"/><path class="gw" d="M3.2 11h13.6l-1.2 12a1 1 0 0 1-1 1H5.4a1 1 0 0 1-1-1z"/></svg>';
function glasses(waterOz, p) {
  const per = volumeUnit(p) === 'ml' ? 250 / 29.5735 : 8, n = Math.round(waterOz / per * 100) / 100, full = Math.floor(n); // 8 × 250 ml is 8 glasses, though ounces are stored rounded (2.49)
  return `<div class="glasses" role="img" aria-label="${Math.round(n * 10) / 10} glass${Math.round(n * 10) / 10 === 1 ? '' : 'es'} of water">${Array.from({ length: 8 }, (_, i) =>
    `<span class="glass${i < full ? ' on' : i < n ? ' half' : ''}">${GLASS}</span>`).join('')}${n > 8 ? `<span class="sub">+${Math.round(n - 8)}</span>` : ''}</div>
    <p class="sub" style="text-align:center">Each glass is ${volumeUnit(p) === 'ml' ? '250 ml' : '8 oz'}.</p>`;
}

// What Fits Today? (2.49, review 83): foods from their own log that fit the calories left. A tap opens the usual amount sheet.
const everLogged = async p => (await entries('food', p)).some(e => e.day < today(p) && e.data.items.some(it => !it.quick));
async function fitsSheet(p, day, target, tot) {
  const kLeft = target - Math.round(tot.kcal || 0), goal = proteinGoal(p), pLeft = goal ? Math.max(0, Math.round(goal - (tot.p || 0))) : 0, n = v => Math.round(v).toLocaleString('en-US');
  const days = (await entries('food', p)).filter(e => e.day <= day && e.day >= addDays(day, -60)).sort((a, b) => b.day.localeCompare(a.day)).map(e => e.data.items);
  const list = whatFits(days, kLeft, pLeft);
  const it = await listSheet({ title: 'What Fits Today?', sub: `You have ${n(kLeft)} calories${pLeft ? ` and ${n(pLeft)} g of protein` : ''} left.`,
    rows: list.map(o => ({ v: o.it, name: tidyName(o.it.name, o.it.src), sub: `${amountText(o.it)} · You logged this ${o.times === 1 ? 'once' : `${o.times} times`}`, right: kcalText(o.it.n) })),
    note: list.length > 1 ? pLeft ? 'Most protein for the calories comes first.' : 'What you log most comes first.' : '', empty: 'None of the foods you logged lately fit the calories left.' });
  if (it) serving({ ...it }, { meal: nowMeal(), qty: it.qty, portionLabel: it.pl, onDone: async item => { await addItems(day, [item]); toast(`${item.name} added`); window.goku.render(); } });
}

export const nowMeal = () => { const tz = profile().tz; let h; try { h = +new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date()); } catch { h = new Date().getHours(); } return h < (profile().dayEndsAt ?? 3) ? 'snacks' : h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snacks'; };
const amountText = it => it.quick ? (it.name === 'Quick add' ? 'Numbers only' : 'Quick add') : it.qty === 1 ? it.pl : `${round(it.qty, 2)} × ${it.pl}`;

// Pattern finder: the day's foods come from the food log and any older Gut log names.
function mergeForPatterns(guts, foods) {
  const names = Object.fromEntries(foods.map(f => [f.day, f.data.items.filter(i => !i.quick).map(i => i.name.toLowerCase())]));
  return guts.map(e => ({ ...e, data: { ...e.data, foods: [...new Set([...(e.data.foods || []), ...(names[e.day] || [])])] } }));
}
const pctTxt = (n, d) => Math.round(n / d * 100) + '%';
function patternCard(list, well = true) {
  const head = '<section class="card"><p class="lbl">Pattern, not proof</p>';
  const ready = list.filter(g => g.ready);
  if (!ready.length) {
    const most = Math.max(0, ...list.map(g => g.days));
    return `${head}<p class="sub">Once an answer in How you feel today has 14 days, including 3 bad ones (like bloating 6 or more${well ? ', or energy 1 or 2' : ''}), this lists the foods and supplements that show up more often on those days.
    So far: ${most} answered day${most === 1 ? '' : 's'}.</p></section>`;
  }
  // One row per pattern (2.16, review 10): how many days and the top matches; the details open on tap.
  const cap = t => t[0].toUpperCase() + t.slice(1);
  const gist = g => g.rows.length ? g.rows.slice(0, 2).map(r => r.name).join(', ') + (g.rows.length > 2 ? ` and ${g.rows.length - 2} more` : '')
    : g.sleep && Math.abs(g.sleep.bad - g.sleep.other) >= 0.5 ? `${g.sleep.bad < g.sleep.other ? 'less' : 'more'} sleep the night before` : 'nothing stands out yet';
  return `<section class="card"><p class="lbl">Patterns</p>${ready.map(g => `<details class="fold prow"><summary><span><b>${esc(cap(g.bad))}</b><br>
      <span class="chain" data-raw="">${g.high} of ${g.days} days · ${esc(gist(g))}</span></span></summary>
    <p class="sub">Days with ${esc(g.rule)}.</p>
    ${g.rows.length ? `<ul class="list">${g.rows.map(r => `<li><span><b>${esc(r.name)}</b><br><span class="chain">${r.h} of ${g.high} ${esc(g.bad)} · ${r.o} of ${g.other} other days</span></span></li>`).join('')}</ul>`
      : `<p style="margin-top:6px">No food or supplement shows up more on ${esc(g.bad)} yet.</p>`}
    ${g.sleep ? `<p class="sub" style="margin:6px 0 10px">Sleep the night before: ${round(g.sleep.bad, 1)} h on ${esc(g.bad)}, ${round(g.sleep.other, 1)} h on other days.</p>` : ''}</details>`).join('')}
    <p class="note">Showing up together isn't proof that one causes the other. Talk with your doctor or a dietitian before cutting foods out.</p></section>`;
}

// ---------- Add food ----------
function itemFrom(f, qty, portion, meal) {
  return { meal, name: f.name, brand: f.brand || '', src: f.src, per: f.per, unit: f.unit, portions: f.portions || '', pl: portion.label, pg: portion.g, qty, n: scale(f.per, qty * portion.g) };
}
async function addItems(day, list) {
  const p = profile();
  hist = null;
  const { food } = await readDay(p, day);
  food.items.push(...list);
  await saveEntry('food', food, { id: foodId(p, day), day });
  await remember(p, list);
}
// The serving and count used last for each food, kept in the profile so the amount sheet opens there next time.
async function remember(p, list) {
  let mem = p.settings.lastAmt, changed = false;
  for (const it of list) { const nx = noteServing(mem, it); if (nx) { mem = nx; changed = true; } }
  if (changed) { p.settings.lastAmt = mem; await saveProfile(p); }
}
// Copies foods onto a day (and into one meal, or each into its own meal) through the normal log path, then offers Undo.
// Saving gives every new entry its own id; Undo removes exactly those.
async function copyFoods(p, items, toDay, meal, where) {
  const list = copyItems(items, meal); if (!list.length) return;
  await addItems(toDay, list);
  const ids = list.map(x => x.id).filter(Boolean), said = `${list.length} food${list.length === 1 ? '' : 's'} copied ${where}.`;
  await window.goku.render();
  if (ids.length !== list.length) return toast(said);
  toast(said, 2400, ['Undo', async () => { const cur = (await readDay(p, toDay)).food; cur.items = dropCopied(cur.items, ids); await saveDay(p, toDay, cur); window.goku.render(); }]);
}

// Meal first (2.8.2): Add food asks "Which meal is this?" before the search, so nothing lands in a
// meal guessed from the clock. The meal can still be changed on the next screen.
export function addFood(meal, day, opts = {}) {
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Add food</h1><button class="cta2" id="x" data-close>Close</button></div>
    ${day !== today() ? `<p class="sub">Adding to ${esc(prettyDay(day))}</p>` : ''}
    <p class="lbl" style="margin-top:16px">Which meal is this?</p>
    ${MEALS.map(([k, n]) => `<button class="cta2 mealpick" data-pickmeal="${k}">${n}</button>`).join('')}
    <p class="note" style="margin-top:14px">Next you pick the food. You can still change the meal before adding.</p>`, { label: 'Which meal is this?' });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.dataset.pickmeal) { close(); foodSheet(b.dataset.pickmeal, day, opts); }
  });
}

// into: a recipe is being made, so picked foods go to it (a function that takes the list) and not onto the day.
function foodSheet(meal, day, { scan = false, into = null } = {}) {
  // Scan sits above search so people see it first (review 31).
  const p = profile();
  let tab = 'recent', q = '', all = false, mine = [], recent = [], meals = [], failed = false, prevDay = [], thisDay = [];
  const put = list => into ? into(list.map(({ meal: _, ...it }) => it)) : addItems(day, list), okText = into ? 'Add to Recipe' : null;
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">${into ? 'Add to Recipe' : dropWord('id="fmeal"', mealName(meal), `Add food to ${mealName(meal)}. Change the meal`)}</h1><button class="cta2" id="x" data-close>Close</button></div>
    ${!into && day !== today(p) ? `<p class="sub">Adding to ${esc(prettyDay(day))}</p>` : ''}
    <button class="cta2 scanbtn" id="scan">${BARCODE}<span>Scan a barcode</span></button>
    <input id="fq" type="search" placeholder="Search foods, e.g. banana" autocomplete="off" enterkeyhint="search" aria-label="Search foods" style="margin-top:10px">
    <p class="sub sugg" id="fsugg" data-raw></p>
    <div class="seg" id="tabs" role="group" aria-label="Show" style="margin-top:8px"></div>
    <p class="sub" id="fstat" role="status"></p>
    <div class="scroll" id="fres"></div>
    ${into ? '' : '<div class="row" style="gap:8px;margin-top:8px;margin-right:3px"><button class="cta2" id="quick" style="flex:1">Quick add</button><button class="cta2" id="label" style="flex:1">Add from a label</button></div>'}`, { label: into ? 'Add to Recipe' : 'Add food' });
  const $ = s => el.querySelector(s);
  const row = (f, key, sub) => `<li><button class="itemrow" data-pick="${esc(key)}"><span><b>${esc(f.name)}</b>${f.brand ? ` <span class="sub">${esc(f.brand)}</span>` : ''}<br>
    <span class="chain">${esc(sub)}</span></span><span class="num">${f.kc ?? ''}</span></button></li>`;
  const firstPortion = f => { const ps = portionsOf(f); return ps[startPortion(f, ps)]; };
  const sub = f => { const po = firstPortion(f); const k = kcalText(scale(f.per, po.g)); f.kc = k == null ? '' : k; return po.label; };
  let ksl = null, kr = null, listOut = () => ''; // the menu's calorie slider (2.36)
  const paintSlider = () => { if (!ksl) return; el.querySelectorAll('.khist i').forEach(b => { const i = +b.dataset.bin, a = i * ksl.top / 10, z = (i + 1) * ksl.top / 10; b.classList.toggle('on', z > kr.lo && a <= kr.hi); });
    const lo = kr.lo / ksl.top * 100, hi = kr.hi / ksl.top * 100, d = el.querySelector('.kdual'); if (d) d.style.setProperty('--lo', lo + '%'), d.style.setProperty('--hi', hi + '%'); };
  let shown = [], amt = { q: '', qty: null, unit: '' }, fkind = 'all'; shutChoice('fd-kind'); shutChoice('fd-sort');
  // Type a whole meal (2.17): each part is matched and shown for checking; nothing is added until Add All.
  let multi = []; const fixed = new Map(); // fixed: a part's food or amount after the user changed it
  // 2.36 (review 55): the matches come from the food worker; this only picks and shapes them.
  const matchPart = (text, { found, plain: plainFirst }) => {
    if (fixed.has(text)) return fixed.get(text);
    // Plain foods first: "toast" means bread, not a restaurant's Texas Toast, unless the part names the restaurant or brand.
    const a = parseAmount(text);
    const alts = (plainFirst ? [...found.filter(f => !['chain', 'brand'].includes(f.src)), ...found.filter(f => ['chain', 'brand'].includes(f.src))] : found).slice(0, 5), f = alts[0];
    if (!f) return { text, alts: [], n: 0, item: null };
    const sv = servingFor(f, a);
    return { text, alts, n: 0, miss: sv.miss, item: itemFrom(f, sv.qty, sv.ps[sv.i], meal) };
  };
  const drawMulti = async (parts, seq) => {
    const got = await matchFoods(parts, mine); if (seq !== drawn) return;
    multi = parts.map((t, i) => matchPart(t, got[i]));
    const ok = multi.filter(m => m.item), tot = sumN(ok.map(m => m.item));
    $('#fsugg').innerHTML = '';
    $('#fstat').textContent = ok.length ? `Found ${ok.length} of ${multi.length} foods · ${kcalText(tot) ?? 0} calories. Check each one, then add them together.` : 'None of those matched. Try one food at a time.';
    $('#fres').innerHTML = `<ul class="list">${multi.map((m, i) => m.item ? `<li><button class="itemrow" data-mrow="${i}"><span><span class="chain" data-raw>“${esc(m.text)}”</span><br><b>${esc(tidyName(m.item.name, m.item.src))}</b>${m.item.brand ? ` <span class="sub">${esc(m.item.brand)}</span>` : ''}<br>
        <span class="chain" data-raw>${esc(amountText(m.item))} · ${m.miss ? esc(missNote(m.miss)) : 'tap to change the amount'}</span></span><span class="num">${kcalText(m.item.n) ?? ''}</span></button>
        ${m.alts.length > 1 ? `<button class="cta2 rowedit" data-mswap="${i}" aria-label="Not ${esc(m.item.name)}? Show another match for ${esc(m.text)}">Swap</button>` : ''}</li>`
      : `<li><span><span class="chain" data-raw>“${esc(m.text)}”</span><br><b>No match</b><br><span class="chain">Left out. Search it on its own, or add it from its label.</span></span></li>`).join('')}</ul>
      ${ok.length ? `<button class="cta" id="addAll" style="margin-top:12px">Add ${ok.length === 1 ? 'It' : `All ${ok.length}`} to ${into ? 'Recipe' : esc(mealName(meal))}</button>` : ''}`;
  };
  // 2.36 (review 55): searching happens in the food worker, so typing never waits; an answer for older text is dropped.
  // A food from My foods keeps up with its label (2.46): once the label is corrected, Recent adds the corrected numbers.
  const current = it => { const m = it.src === 'mine' && mine.find(x => x.name === it.name && x.brand === (it.brand || '')); if (!m) return it;
    const ps = portionsOf(m); return itemFrom(m, it.qty, ps.find(x => x.label === it.pl) || ps[0], it.meal); };
  let drawn = 0;
  const draw = async () => {
    const seq = ++drawn;
    recent = recent.map(current);
    $('#tabs').innerHTML = q ? '' : [['recent', 'Recent'], ['mine', 'My foods'], ['meals', 'Meals']].map(([k, n]) => `<button data-ftab="${k}" aria-pressed="${tab === k}">${n}</button>`).join('');
    if (q) {
      if (!all) { $('#fstat').textContent = failed ? "The food list couldn't load. Check your connection once, then it works offline." : 'Loading the food list…'; if (failed) { failed = false; foodsReady().then(() => { all = true; draw(); }).catch(() => { failed = true; draw(); }); } return; }
      if (q.length < 2) { $('#fstat').textContent = 'Keep typing…'; $('#fsugg').innerHTML = ''; $('#fres').innerHTML = ''; return; } // one letter matches nearly all 125,000 foods
      const a2 = parseAmount(q); let res;
      try { res = await findFoods(q, a2.q, mine); }
      catch { if (seq === drawn) { $('#fstat').textContent = 'The search stopped working. Change a letter to try again.'; $('#fsugg').innerHTML = ''; $('#fres').innerHTML = ''; } return; } // 2.38 (review 60): never a silent empty list
      if (seq !== drawn) return;
      if (res.parts) return drawMulti(res.parts, seq);
      amt = a2;
      // Filter chips (2.19, review 12): narrow a long list to basic foods, restaurants, brands or your own foods.
      const wide = res.wide, kindOf = f => f.src === 'chain' ? 'rest' : f.src === 'brand' ? 'brand' : f.src === 'mine' ? 'mine' : 'basic';
      const counts = { basic: 0, rest: 0, brand: 0, mine: 0 }; for (const f of wide) counts[kindOf(f)]++;
      if (fkind !== 'all' && !counts[fkind]) fkind = 'all';
      // A restaurant's whole menu stays in the list (2.38, review 60), so sorting and the calorie slider count every item, not the first 60.
      const pool = fkind === 'all' ? wide : wide.filter(f => kindOf(f) === fkind), isOwn = f => res.chain && f.src === 'chain' && f.brand === res.chain;
      shown = Object.assign(pool.slice(0, Math.max(60, pool.filter(isOwn).length)), { suggest: wide.suggest });
      // A dropdown since 2.31 (review 42).
      const chips = wide.length > 8 && Object.values(counts).filter(Boolean).length > 1 ? `<div class="fkindsel" data-raw>${choices([['all', 'All'], ['basic', 'Basic foods'], ['rest', 'Restaurants'], ['brand', 'Brands'], ['mine', 'My foods']]
        .filter(([k]) => k === 'all' || counts[k]).map(([k, n]) => [k, k === 'all' ? n : `${n} ${counts[k] >= 400 ? '400+' : counts[k]}`]), { id: 'fd-kind', attr: 'data-fkind', sel: [fkind], label: 'Show' })}</div>` : '';
      // A restaurant's menu can be sorted (2.17): by what fits the calories left today, by protein, or by name.
      const chain = res.chain, sortable = chain && shown.filter(f => f.src === 'chain' && f.brand === chain).length > 1;
      const eaten = sumN(thisDay), kLeft = p.kind !== 'perf' && p.settings.kcalTarget ? p.settings.kcalTarget - (eaten.kcal || 0) : null;
      const pLeft = p.settings.proteinTarget && p.settings.proteinPer !== 'meal' ? Math.max(0, p.settings.proteinTarget - (eaten.p || 0)) : null;
      if (sortable && chainSort !== 'best') {
        const own = shown.filter(f => f.src === 'chain' && f.brand === chain).map(f => { const po = firstPortion(f), n = scale(f.per, po.g); return { f, k: n.kcal ?? 0, pr: n.p ?? 0 }; });
        if (chainSort === 'fits' && kLeft != null) own.sort((a, b) => (a.k <= kLeft ? 0 : 1) - (b.k <= kLeft ? 0 : 1) || (a.k <= kLeft ? b.pr - a.pr || a.k - b.k : a.k - b.k));
        else if (chainSort === 'az') own.sort((a, b) => a.f.name.localeCompare(b.f.name));
        else own.sort((a, b) => b.pr - a.pr);
        shown = Object.assign([...own.map(x => x.f), ...shown.filter(f => !(f.src === 'chain' && f.brand === chain))], { suggest: shown.suggest });
      }
      const sortPills = sortable ? `<div class="fsort" style="margin:0 0 8px" data-raw>${choices([['best', 'Best match'], ...(kLeft != null ? [['fits', "Fits what's left"]] : []), ['protein', 'Most protein'], ['az', 'A–Z']],
        { id: 'fd-sort', attr: 'data-csort', sel: [chainSort === 'fits' && kLeft == null ? 'best' : chainSort], label: `Sort ${chain}'s menu` })}</div>
        ${chainSort === 'fits' && kLeft != null ? `<p class="sub" style="margin:0 0 8px" data-raw>You have ${Math.max(0, Math.round(kLeft)).toLocaleString('en-US')} calories left${pLeft != null ? ` and ${Math.round(pLeft)} g of protein to go` : ''} today. What fits is listed first, most protein on top.</p>` : ''}` : '';
      // A calorie slider over the menu (2.36, review 55, from the hotel apps' price slider on Dribbble): a small bar chart of
      // the chain's items by calories, and two handles that narrow the list. It starts at what fits today when there is a target.
      let slider = '', full = shown; ksl = null;
      const own2 = sortable ? shown.filter(f => f.src === 'chain' && f.brand === chain) : [];
      if (own2.length > 3) {
        const kc = f => scale(f.per, firstPortion(f).g).kcal ?? 0, top = Math.max(100, Math.ceil(Math.max(...own2.map(kc)) / 100) * 100);
        if (!kr || kr.q !== amt.q) kr = { q: amt.q, lo: 0, hi: kLeft != null && kLeft > 0 ? Math.min(top, Math.ceil(kLeft / 10) * 10) : top };
        const bins = Array(10).fill(0); for (const f of own2) bins[Math.min(9, Math.floor(kc(f) / top * 10))]++; const most = Math.max(...bins);
        ksl = { top, bins, most, apply: () => { shown = Object.assign(full.filter(f => !(f.src === 'chain' && f.brand === chain) || (kc(f) >= kr.lo && kc(f) <= kr.hi)), { suggest: full.suggest }); },
          own: own2.length, name: chain, inRange: () => own2.filter(f => kc(f) >= kr.lo && kc(f) <= kr.hi).length };
        ksl.apply();
        slider = `<div class="kslide" data-raw><div class="row"><b>Calories</b><b class="num" id="ksv">${kr.lo.toLocaleString('en-US')} to ${kr.hi.toLocaleString('en-US')}</b></div>
          <div class="khist" aria-hidden="true">${bins.map((n, i) => `<i data-bin="${i}" style="height:${Math.max(4, n / most * 44)}px"></i>`).join('')}</div>
          <div class="kdual"><input type="range" id="kLo" min="0" max="${top}" step="10" value="${kr.lo}" aria-label="Fewest calories">
            <input type="range" id="kHi" min="0" max="${top}" step="10" value="${kr.hi}" aria-label="Most calories"></div>
          <p class="sub" id="ksn">${ksl.inRange()} of ${own2.length} ${esc(chain)} items</p></div>`;
      }
      // A spelling fix is only ever offered as a suggestion; what you typed is what's searched.
      // One plain line with the best two (2.46): "Did you mean chicken or chickpeas?" Each word is a link that searches it.
      const mean = [...new Set([shown.suggest, ...res.sugg].filter(Boolean))].slice(0, 2).map(s => `<button class="link" data-fsugg="${esc(s)}" style="min-height:0;padding:0;font-size:inherit;text-decoration:underline">${esc(s)}</button>`);
      $('#fsugg').innerHTML = mean.length ? `Did you mean ${mean.join(' or ')}?` : '';
      $('#fstat').textContent = shown.length ? `${shown.length >= 60 ? 'Top 60' : shown.length} match${shown.length === 1 ? '' : 'es'}` : `No “${q}” in the food list yet.`;
      const sp = p.modules?.nutrition !== false ? suppNamed(amt.q) : null;
      listOut = () => shown.length ? `<ul class="list">${shown.map((f, i) => row(f, 's:' + i, (f.src === 'brand' ? '' : f.src === 'mine' ? 'My food · ' : '') + sub(f) + (sortable && chainSort !== 'best' && f.src === 'chain' && f.brand === chain ? ` · ${Math.round(scale(f.per, firstPortion(f).g).p ?? 0)} g protein` : ''))).join('')}</ul>`
        : sp ? '' : '<div class="empty"><p>Try fewer words, or add it from its label below.</p></div>';
      $('#fres').innerHTML = chips + sortPills + slider + (sp ? `<ul class="list"><li><button class="itemrow" data-tosupp="${esc(sp.name)}"><span><b>${esc(sp.name)} is a supplement</b><br>
        <span class="chain">Log it under Supplements</span></span><span class="sub">Open</span></button></li></ul>` : '') + `<div id="fresList">${listOut()}</div>`;
      paintSlider();
      return;
    }
    $('#fstat').textContent = ''; $('#fsugg').innerHTML = '';
    // Same meal as the day before (2.8.2): only while this meal is still empty, so it never adds twice.
    const prev = prevDay.filter(it => (it.meal || 'snacks') === meal && !it.quick), empty = !thisDay.some(it => (it.meal || 'snacks') === meal);
    const same = prev.length && empty && !into ? `<ul class="list"><li><button class="itemrow" data-same="1"><span><b>Same ${esc(mealName(meal).toLowerCase())} as ${day === today(p) ? 'yesterday' : esc(prettyDay(addDays(day, -1)))}</b><br>
      <span class="chain">${esc(prev.map(it => tidyName(it.name, it.src)).slice(0, 4).join(' · '))}${prev.length > 4 ? ` and ${prev.length - 4} more` : ''}</span></span><span class="num">${kcalText(sumN(prev)) ?? ''}</span></button></li></ul>` : '';
    if (tab === 'recent') $('#fres').innerHTML = same + (recent.length ? `<ul class="list">${recent.map((it, i) => { const f = { ...it, kc: kcalText(it.n) }; return row(f, 'r:' + i, amountText(it)); }).join('')}</ul>`
      : same ? '' : '<div class="empty"><p>Foods you log show up here for one-tap adding.</p></div>');
    if (tab === 'mine') $('#fres').innerHTML = (mine.length ? `<ul class="list">${mine.map((f, i) => row(f, 'm:' + i, sub(f)).replace('</li>', `<button class="cta2 rowedit" data-editmine="${i}" aria-label="Edit ${esc(f.name)}">Edit</button></li>`)).join('')}</ul>`
      : '<div class="empty"><p>Foods you add from a label show up here.</p></div>') + (into ? '' : '<div class="row" style="justify-content:center;margin-top:4px"><button class="link" id="mkRecipe">Make a Recipe</button></div>');
    if (tab === 'meals') $('#fres').innerHTML = meals.length ? `<ul class="list">${meals.map((m, i) => `<li><button class="itemrow" data-pick="ml:${i}"><span><b>${esc(m.data.name)}</b><br>
      <span class="chain">${m.data.items.length} foods</span></span><span class="num">${kcalText(sumN(m.data.items))}</span></button><button class="cta2 rowedit" data-editmeal="${i}" aria-label="Edit ${esc(m.data.name)}">Edit</button></li>`).join('')}</ul>`
      : '<div class="empty"><p>Save a breakfast you often eat as a meal, then add it here in one tap.</p></div>';
  };
  const pick = async key => {
    const [kind, n] = key.split(':'), i = +n;
    if (kind === 'ml') {
      const m = meals[i];
      await put(m.data.items.map(it => ({ ...it, meal })));
      toast(`${m.data.name} added`); close(); return window.goku.render();
    }
    const f = kind === 's' ? shown[i] : kind === 'm' ? mine[i] : kind === 'r' ? { ...recent[i] } : null;
    if (!f) return;
    // A typed amount ("2 slices pizza") opens at that amount and serving (2.8.2).
    // 2.46: a unit this food has no serving for is said, not quietly logged on another serving.
    // Otherwise it opens on the serving and count used last time for this food; a typed amount wins.
    const sv = kind === 'r' ? { qty: recent[i].qty, portionLabel: recent[i].pl } : openAmount(f, kind === 's' ? amt : null, p.settings.lastAmt);
    if (sv.miss) toast(missNote(sv.miss), 4000);
    serving(f, { meal, qty: sv.qty, portionLabel: sv.portionLabel, same: sv.same, okText, onDone: async item => {
      await put([item]); toast(`${item.name} added`); close(); window.goku.render();
    } });
  };
  el.addEventListener('input', e => { if (e.target.id === 'fq') { q = e.target.value.trim(); fkind = 'all'; /* a new search starts unfiltered */ clearTimeout(el._t); el._t = setTimeout(draw, 120); }
    // Dragging a slider handle filters the list in place, so the handle never jumps.
    if ((e.target.id === 'kLo' || e.target.id === 'kHi') && ksl && kr) {
      const v = +e.target.value;
      if (e.target.id === 'kLo') kr.lo = Math.min(v, kr.hi); else kr.hi = Math.max(v, kr.lo);
      e.target.value = e.target.id === 'kLo' ? kr.lo : kr.hi;
      ksl.apply(); $('#fresList').innerHTML = listOut();
      $('#ksv').textContent = `${kr.lo.toLocaleString('en-US')} to ${kr.hi.toLocaleString('en-US')}`; $('#ksn').textContent = `${ksl.inRange()} of ${ksl.own} ${ksl.name} items`;
      $('#fstat').textContent = `${shown.length >= 60 ? 'Top 60' : shown.length} match${shown.length === 1 ? '' : 'es'}`;
      paintSlider();
    } });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.id === 'fmeal') return popout(b, MEALS, meal, v => { meal = v; b.querySelector('[data-raw]').textContent = mealName(meal); b.setAttribute('aria-label', `Add food to ${mealName(meal)}. Change the meal`); draw(); }, { label: 'Meal', width: 190 });
    if (b.dataset.same) {
      const prev = prevDay.filter(it => (it.meal || 'snacks') === meal && !it.quick).map(it => ({ ...structuredClone(it), meal }));
      await put(prev); toast(`${mealName(meal)} added: ${prev.length} food${prev.length === 1 ? '' : 's'}`); close(); return window.goku.render();
    }
    if (b.dataset.ftab) { tab = b.dataset.ftab; return draw(); }
    if (b.dataset.open && b.closest('.chl')) { flipChoice(b.dataset.open); return keepFocus(el, draw); }
    if (b.dataset.csort) { chainSort = b.dataset.csort; shutChoice('fd-sort'); return keepFocus(el, draw); }
    if (b.dataset.fkind) { fkind = b.dataset.fkind; shutChoice('fd-kind'); return keepFocus(el, draw); }
    if (b.dataset.mswap) { const m = multi[+b.dataset.mswap]; m.n = (m.n + 1) % m.alts.length; // the next-best match, at the amount already shown
      const f = m.alts[m.n], sv = servingFor(f, parseAmount(m.text));
      m.item = itemFrom(f, sv.qty, sv.ps[sv.i], meal); m.miss = sv.miss; fixed.set(m.text, m); return draw(); }
    if (b.dataset.mrow) { const m = multi[+b.dataset.mrow], f = m.alts[m.n] || m.item;
      return serving({ ...f }, { meal, qty: m.item.qty, portionLabel: m.item.pl, okText, onDone: async item => { m.item = item; m.miss = null; fixed.set(m.text, m); draw(); } }); }
    if (b.id === 'addAll') { const items = multi.filter(m => m.item).map(m => ({ ...m.item, meal }));
      await put(items); toast(`${items.length} food${items.length === 1 ? '' : 's'} added to ${into ? 'the recipe' : mealName(meal)}`); close(); return window.goku.render(); }
    if (b.dataset.fsugg) { q = b.dataset.fsugg; const i = $('#fq'); i.value = q + ' '; i.focus(); return draw(); }
    // My foods and saved meals can be fixed or deleted (2.15).
    if (b.dataset.editmine) { const e = mine[+b.dataset.editmine].mine, again = async () => { mine = await myFoods(); draw(); };
      return e.data.items ? recipeSheet(e, again) : labelFood({ edit: e }, again, again); }
    if (b.id === 'mkRecipe') return recipeSheet(null, async () => { mine = await myFoods(); draw(); });
    if (b.dataset.editmeal) return editMeal(meals[+b.dataset.editmeal], async () => { meals = (await entries('meal')).reverse(); draw(); });
    if (b.dataset.pick) return pick(b.dataset.pick);
    if (b.dataset.tosupp) { // "creatine" in food search opens Supplements, already searched (2.8.2)
      close(); await window.goku.render();
      const add = document.getElementById('addSupp'); if (!add) return toast('Log it in Nutrition, under Supplements');
      add.click(); const sq = document.getElementById('sq'); if (sq) { sq.value = b.dataset.tosupp; sq.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    if (b.id === 'quick') return quickAdd(meal, async item => { await addItems(day, [item]); close(); window.goku.render(); });
    if (b.id === 'label') return labelFood({}, async f => { mine = await myFoods(); serving(f, { meal, onDone: async item => { await addItems(day, [item]); close(); window.goku.render(); } }); });
    if (b.id === 'scan') {
      const codes = await scanBarcode(); if (!codes) return;
      const code = codes.split(',')[0]; // a typed short code arrives with its long form after a comma
      // The search list first, then the scan-only barcode files (2.11).
      let f = await barcodeFood(codes, mine).catch(() => null);
      if (!f) { $('#fstat').textContent = 'Looking up the barcode…'; f = await lookupBarcode(codes); $('#fstat').textContent = ''; }
      if (f && f !== 'offline') { const sv = openAmount(f, null, p.settings.lastAmt);
        return serving(f, { meal, qty: sv.qty, portionLabel: sv.portionLabel, same: sv.same, okText, onDone: async item => { await put([item]); close(); window.goku.render(); } }); }
      if (await ask(f === 'offline' ? 'Needs internet this once' : 'Not in the food list yet',
        f === 'offline' ? `Goku looks up barcode ${esc(code)} online the first time, then remembers it. Connect and scan again, or add it from the label now.`
          : `Barcode ${esc(code)} isn't in USDA's product list. Add it from the label once, and the next scan finds it.`, [{ label: 'Add from the label', value: true }]))
        labelFood({ upc: code }, async nf => { mine = await myFoods(); serving(nf, { meal, okText, onDone: async item => { await put([item]); close(); window.goku.render(); } }); });
    }
  }));
  Promise.all([myFoods(), recentItems(p), entries('meal'), readDay(p, addDays(day, -1)), readDay(p, day)]).then(([m, r, ml, y, td]) => {
    mine = m; recent = r; meals = ml; prevDay = y.food.items || []; thisDay = td.food.items || []; draw(); });
  if (scan) el.querySelector('#scan').click(); // Scan on the Nutrition panel goes straight to the camera
  foodsReady().then(() => { all = true; if (q) draw(); }).catch(() => { failed = true; draw(); });
  draw();
  setTimeout(() => $('#fq')?.focus(), 50);
}

// Amount and serving for one food, with its nutrition for that amount.
// When editing a logged food (move: { day }), its meal and day can change too (2.8); onDone then gets (item, { meal, day }).
// same: it opened on the amount used last time, and says so until the amount is changed. okText: the button's words when it isn't a meal.
function serving(f, { meal, qty = 1, portionLabel = null, onDone, onRemove = null, move = null, same = false, okText = null }) {
  const ps = portionsOf(f);
  let pi = portionLabel ? Math.max(0, ps.findIndex(x => x.label === portionLabel)) : startPortion(f, ps);
  if (portionLabel && ps.findIndex(x => x.label === portionLabel) < 0) ps.unshift({ label: portionLabel, g: f.pg || 100 }), pi = 0;
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left" data-raw>${esc(f.name)}</h1><button class="cta2" id="x" data-close>Back</button></div>
    ${f.brand ? `<p class="sub" style="text-align:center">${esc(f.brand)}</p>` : ''}
    <div class="scroll">
      <div class="row" style="gap:8px;margin-top:8px">
        <div style="width:170px"><label class="f" for="qty" style="margin:0"><span>Amount</span></label>
          <div class="amt"><button class="cta2" data-qd="-1" aria-label="Less">${ARROW_DOWN}</button><input id="qty" inputmode="decimal" value="${round(qty, 2)}" aria-label="Amount"><button class="cta2" data-qd="1" aria-label="More">${ARROW_UP}</button></div></div>
        <label class="f" style="flex:1;margin:0"><span>Serving</span><select id="por">${ps.map((x, i) => `<option value="${i}" ${i === pi ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label></div>
      ${same ? '<p class="sub" id="sameAmt" style="margin:6px 0 0">Same amount as last time.</p>' : ''}
      ${move ? `<div class="seg meals" role="group" aria-label="Meal" style="margin-top:12px">${MEALS.map(([k, n]) => `<button data-mmeal="${k}" aria-pressed="${k === meal}">${n}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><span class="lbl" style="margin:0">Day</span><span id="mday">${dayPicker(move.day, today(), 'Day this food was eaten')}</span></div>` : ''}
      <div id="nt"></div>
      <p class="note">${f.src === 'brand' ? 'From the maker’s label (USDA Branded Foods).' : f.src === 'mine' ? (f.recipe || /recipe\)/.test(f.portions || '') ? 'Your own recipe.' : 'Your own food, from its label.')
        : f.src === 'chain' ? `From ${esc(f.from)}. <a href="${esc(f.url)}" target="_blank" rel="noopener">See the chain's page</a>` : 'USDA FoodData Central.'}</p>
    </div>
    <button class="cta" id="ok">${onRemove ? 'Save' : okText || 'Add to ' + esc(mealName(meal))}</button>
    ${onRemove ? '<button class="cta2 danger" id="rm" style="width:100%;margin-top:8px">Delete</button>' : ''}`, { label: f.name });
  const $ = s => el.querySelector(s);
  const amount = () => Math.max(0, num($('#qty').value) || 0); // "1,200", "1/2" and "1 1/2" all read as typed (2.46)
  const fresh = () => $('#sameAmt')?.remove(); // the amount changed, so it is no longer last time's
  const draw = () => {
    const n = scale(f.per, amount() * ps[pi].g);
    $('#nt').innerHTML = `<p class="big num" style="text-align:center;margin-top:12px">${kcalText(n) ?? '—'} <span class="sub">calories</span></p>
      <ul class="list">${NUTRIENTS.slice(1).map(([k, label, u]) => `<li><span>${label}</span><span class="num">${fmt(n[k], u)}</span></li>`).join('')}</ul>
      ${f.unit === 'srv' ? '' : `<p class="sub" style="text-align:center">${round(amount() * ps[pi].g, 1)} ${f.unit === 'ml' ? 'ml' : 'g'} in all</p>`}`; // a chain with no published weight: servings only (2.8.2)
  };
  el.addEventListener('input', e => { if (e.target.id === 'qty') { closePopout(); fresh(); draw(); } });
  // Tap the number for the quick amounts (2.45, review 80); typing your own puts them away.
  const quick = e => { if (e.target.id === 'qty') popout(e.target, [[0.5, '½'], [1, '1'], [1.5, '1½'], [2, '2'], [3, '3']], amount(), v => { $('#qty').value = v; $('#qty').blur(); fresh(); draw(); }, { label: 'Quick amounts', width: 120, typing: true }); };
  el.addEventListener('focusin', quick); el.addEventListener('click', quick);
  el.addEventListener('change', e => { if (e.target.id === 'por') { pi = +e.target.value; fresh(); draw(); } });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.dataset.mmeal) { meal = b.dataset.mmeal; el.querySelectorAll('[data-mmeal]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mmeal === meal)); return; }
    if (b.dataset.dayshift && move) { const nd = addDays(move.day, +b.dataset.dayshift); if (nd <= today() && nd >= addDays(today(), -60)) move.day = nd; $('#mday').innerHTML = dayPicker(move.day, today(), 'Day this food was eaten'); return; }
    if (b.dataset.qd) { const stepBy = ps[pi].g <= 1 ? 10 : ps[pi].g >= 100 && /^100 /.test(ps[pi].label) ? 0.25 : 0.5; $('#qty').value = round(Math.max(0, amount() + +b.dataset.qd * stepBy), 2); fresh(); return draw(); }
    if (b.id === 'ok') { if (!(amount() > 0)) return toast('Enter an amount'); close(); await onDone(itemFrom(f, amount(), ps[pi], meal), { meal, day: move?.day }); }
    if (b.id === 'rm') { close(); await onRemove(); }
  }));
  draw();
}

function editItem(food, idx, day) {
  const it = food.items[idx]; if (!it) return;
  const p = profile();
  const store = async () => { await saveDay(p, day, food); window.goku.render(); };
  if (it.quick) return quickAdd(it.meal, async nx => { food.items[idx] = nx; await store(); }, it, async () => { food.items.splice(idx, 1); await store(); });
  serving({ ...it }, { meal: it.meal, qty: it.qty, portionLabel: it.pl, move: { day },
    onDone: async (nx, to) => {
      const moved = { ...it, ...nx, meal: to.meal };
      await remember(p, [moved]);
      if (to.day === day) { food.items[idx] = moved; return store(); }
      // Moved to another day: off this one, onto that one.
      food.items.splice(idx, 1); await saveDay(p, day, food);
      const there = (await readDay(p, to.day)).food; there.items = [...(there.items || []), moved]; await saveDay(p, to.day, there);
      window.goku.render(); toast(`Moved to ${prettyDay(to.day)}`);
    },
    onRemove: async () => {
      const [gone] = food.items.splice(idx, 1); await store();
      toast(`${gone.name} deleted`, 2400, ['Undo', async () => { // put it back into the day as it is now (2.15), so water or food added since is kept
        const cur = (await readDay(p, day)).food; cur.items = cur.items || []; cur.items.splice(Math.min(idx, cur.items.length), 0, gone); await saveDay(p, day, cur); window.goku.render(); }]);
    } });
}

// weigh: the row sits in a recipe, so it can have a weight.
function quickAdd(meal, onDone, existing = null, onRemove = null, weigh = false) {
  const v = existing?.n || {};
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Quick add</h1><button class="cta2" id="x" data-close>Close</button></div>
    <p class="sub" style="text-align:center">For when you know the numbers but not the food. Leave anything blank.</p>
    <div class="scroll">
      <label class="f"><span>Name (optional)</span><input id="qn" maxlength="40" value="${esc(existing?.name && existing.name !== 'Quick add' ? existing.name : '')}"></label>
      ${[['kcal', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbohydrate (g)'], ['f', 'Fat (g)']].map(([k, n]) => `<label class="f"><span>${n}</span><input data-k="${k}" inputmode="decimal" value="${v[k] ?? ''}"></label>`).join('')}
      ${weigh ? `<label class="f"><span>Weight (g, optional)</span><input id="qg" inputmode="decimal" value="${existing?.g ?? ''}"></label><p class="note">With a weight, you can log the recipe in grams too.</p>` : ''}
    </div>
    <p class="msg" id="qm" role="status"></p>
    <button class="cta" id="ok">${existing ? 'Save' : 'Add to ' + esc(mealName(meal))}</button>
    ${onRemove ? '<button class="cta2 danger" id="rm" style="width:100%;margin-top:8px">Delete</button>' : ''}`, { label: 'Quick add' });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.id === 'rm') { close(); return onRemove(); }
    if (b.id !== 'ok') return;
    const n = {}, bad = [];
    el.querySelectorAll('[data-k]').forEach(i => { const x = num(i.value), ok = x >= 0 && x < 20000;
      if (i.value.trim() && !ok) bad.push(i.closest('label').querySelector('span').textContent);
      n[i.dataset.k] = i.value.trim() && ok ? round(x, 1) : null; });
    const msg = el.querySelector('#qm');
    if (bad.length) { msg.textContent = `${bad.join(', ')}: enter a number from 0 to 19,999.`; return; }
    if (Object.values(n).every(x => x == null)) { msg.textContent = 'Enter at least one number.'; return; }
    const gt = el.querySelector('#qg')?.value.trim(), g = gt ? num(gt) : null;
    if (gt && !(g > 0 && g <= 5000)) { msg.textContent = 'Enter a weight from 1 to 5,000 g, or leave it blank.'; return; }
    close();
    await onDone({ meal, name: el.querySelector('#qn').value.trim().slice(0, 40) || 'Quick add', brand: '', quick: true, n, ...(g ? { g: round(g, 1) } : {}) });
  }));
}

// A food typed in from its Nutrition Facts label, saved to My foods.
export function labelFood(pre = {}, onSaved = () => {}, onDeleted = () => {}) {
  // Editing a saved food (2.15): the form opens filled in with the label's per-serving numbers.
  const ed = pre.edit || null, eg = ed?.data.servingG || 0, back = k => ed && ed.data.per?.[k] != null ? round(ed.data.per[k] * eg / 100, 1) : '';
  if (ed) pre = { name: ed.data.name, brand: ed.data.brand, upc: ed.data.upc };
  const F = [['kcal', 'Calories', ''], ['f', 'Total fat', 'g'], ['sat', 'Saturated fat', 'g'], ['na', 'Sodium', 'mg'], ['c', 'Total carbohydrate', 'g'],
    ['fib', 'Dietary fiber', 'g'], ['sug', 'Total sugars', 'g'], ['p', 'Protein', 'g']];
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">${ed ? 'Edit food' : 'Add from a label'}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <p class="sub" style="text-align:center">Copy the Nutrition Facts panel for one serving. It saves to My foods.</p>
    <div class="scroll">
      <label class="f"><span>Food name</span><input id="ln" maxlength="60" value="${esc(pre.name || '')}" placeholder="e.g. Caramel flan"></label>
      <label class="f"><span>Brand (optional)</span><input id="lb" maxlength="40" value="${esc(pre.brand || '')}"></label>
      <div class="row" style="gap:8px"><label class="f" style="flex:1"><span>Serving size</span><input id="ls" maxlength="30" placeholder="e.g. 1 cup" value="${ed ? esc(String(ed.data.serving || '').replace(/\s*\([^)]*\)\s*$/, '')) : ''}"></label>
        <label class="f" style="width:90px"><span>Weight</span><input id="lg" inputmode="decimal" placeholder="g" value="${ed ? esc(eg) : ''}"></label>
        <label class="f" style="width:70px"><span>Unit</span><select id="lu"><option>g</option><option${ed?.data.unit === 'ml' ? ' selected' : ''}>ml</option></select></label></div>
      ${F.map(([k, n, u]) => `<label class="f"><span>${n}${u ? ' (' + u + ')' : ''}</span><input data-k="${k}" inputmode="decimal" value="${esc(back(k))}"></label>`).join('')}
      <label class="f"><span>Barcode (optional)</span><input id="lc" inputmode="numeric" maxlength="14" value="${esc(pre.upc || '')}"></label>
    </div>
    <p class="msg" id="lm" role="status"></p>
    <button class="cta" id="ok">Save</button>
    ${ed ? '<button class="cta2 danger" id="delfood" style="width:100%;margin-top:8px">Delete</button>' : ''}`, { label: ed ? 'Edit food' : 'Add from a label' });
  const $ = s => el.querySelector(s);
  const leave = discardGuard(el);
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') { if (await leave.ok()) close(); return; }
    if (b.id === 'delfood') { if (await ask(`Delete ${ed.data.name}?`, 'Days you already logged keep it. It leaves My foods and barcode results.', [{ label: 'Delete', value: true, danger: true }])) { await deleteEntry(ed.id); close(); toast('Food deleted'); onDeleted(); } return; }
    if (b.id !== 'ok') return;
    const name = $('#ln').value.trim().slice(0, 60), g = num($('#lg').value);
    if (!name || !(g > 0 && g <= 5000)) { $('#lm').textContent = 'Add the food name and the serving weight from the label (the number in g or ml).'; return; }
    const per = {}, bad = [];
    el.querySelectorAll('[data-k]').forEach(i => { const x = num(i.value), ok = x >= 0 && x <= (i.dataset.k === 'na' ? 20000 : 5000);
      if (i.value.trim() && !ok) bad.push(i.closest('label').querySelector('span').textContent);
      per[i.dataset.k] = i.value.trim() && ok ? round(x * 100 / g, 2) : null; });
    if (bad.length) { $('#lm').textContent = `${bad.join(', ')}: that number is too big or below zero. Check the label.`; return; }
    if (per.kcal == null) { $('#lm').textContent = 'Add the calories from the label.'; return; }
    const unit = $('#lu').value === 'ml' ? 'ml' : 'g';
    const serving = (($('#ls').value.trim().replace(/\|/g, '/').replace(/;/g, ',') || '1 serving') + ` (${round(g, 1)} ${unit})`).slice(0, 48);
    const e2 = await saveEntry('myfood', { name, brand: $('#lb').value.trim().slice(0, 40), upc: $('#lc').value.replace(/\D/g, '').slice(0, 14), unit, serving, servingG: round(g, 1), per }, ed ? { id: ed.id, day: ed.day, ts: ed.ts } : { day: '1970-01-01' });
    close(); toast(ed ? 'Food saved' : 'Saved to My foods');
    onSaved({ i: 'my:' + e2.id, mine: e2, name, brand: e2.data.brand, per, unit, portions: `${serving}|${round(g, 1)}`, upc: e2.data.upc, src: 'mine' });
  }));
}

// A recipe: a name, a list of foods with amounts, and how many servings it makes. It saves to My foods as one food whose
// serving is the totals divided by that number. Foods are picked with the same search and amount sheet as the log.
// Days already logged keep their numbers, as they do when a label is corrected.
function recipeSheet(ed, onDone = () => {}) {
  const items = ed ? structuredClone(ed.data.items || []) : [];
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">${ed ? 'Edit Recipe' : 'Make a Recipe'}</h1><button class="cta2" id="x" data-close>Close</button></div>
    <p class="sub" style="text-align:center">Add each food and its amount. One serving is the total divided by the servings it makes.</p>
    <div class="scroll">
      <label class="f"><span>Recipe name</span><input id="rn" maxlength="60" value="${esc(ed?.data.name || '')}" placeholder="e.g. Turkey chili"></label>
      <div class="row rmakes"><label for="rmk">Makes</label><input id="rmk" inputmode="numeric" maxlength="3" value="${ed?.data.makes || 4}" aria-label="Servings this recipe makes"><span>servings</span></div>
      <label class="f"><span>Weight After Cooking (g, optional)</span><input id="rck" inputmode="decimal" maxlength="7" value="${ed?.data.cooked ?? ''}" aria-describedby="rckn"></label>
      <p class="note" id="rckn" style="margin-top:4px">Weigh the whole recipe once it is cooked. Then you can log a portion by its weight.</p>
      <div id="rlist"></div>
      <button class="cta2" id="radd" style="width:100%;margin-top:10px">Add a Food</button>
    </div>
    <p class="msg" id="rmsg" role="status"></p>
    <button class="cta" id="ok">Save</button>
    ${ed ? '<button class="cta2 danger" id="rdel" style="width:100%;margin-top:8px">Delete</button>' : ''}`, { label: ed ? 'Edit recipe' : 'Make a recipe' });
  const $ = s => el.querySelector(s), leave = discardGuard(el);
  const draw = () => { const n = cleanMakes($('#rmk').value), one = items.length && n ? recipeServing(items, n) : null;
    $('#rlist').innerHTML = (items.length ? `<ul class="list" style="margin-top:10px">${items.map((it, i) => `<li><button class="itemrow" data-ri="${i}" aria-label="Change ${esc(it.name)}"><span><b>${esc(tidyName(it.name, it.src))}</b>${it.brand ? ` <span class="sub">${esc(it.brand)}</span>` : ''}<br>
        <span class="chain">${esc(amountText(it))}</span></span><span class="num">${kcalText(it.n) ?? ''}</span></button></li>`).join('')}</ul>` : '<p class="sub" style="text-align:center;margin-top:12px">No foods yet.</p>')
      + (one ? `<p class="sub" style="text-align:center;margin-top:8px">One serving has ${kcalText(one) ?? 0} calories and ${fmt(one.p ?? 0)} of protein.</p>` : '')
      + (() => { const bare = num($('#rck').value) > 0 ? [] : items.filter(it => it.quick && !(it.g > 0)); return bare.length ? `<p class="sub" style="text-align:center;margin-top:4px">${bare.length === 1 ? `${esc(bare[0].name)} has no weight, so this recipe is logged by the serving. Tap it to add one.` : 'Some foods have no weight, so this recipe is logged by the serving. Tap one to add its weight.'}</p>` : ''; })(); };
  el.addEventListener('input', e => { if (e.target.id === 'rmk' || e.target.id === 'rck') draw(); });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') { if (await leave.ok()) close(); return; }
    if (b.id === 'radd') return foodSheet('snacks', today(), { into: list => { items.push(...list); leave.touch(); draw(); } });
    if (b.dataset.ri) { const i = +b.dataset.ri, it = items[i], drop = async () => { items.splice(i, 1); leave.touch(); draw(); };
      if (it.quick) return quickAdd('snacks', async nx => { const { meal, ...rest } = nx; items[i] = rest; leave.touch(); draw(); }, it, drop, true); // it has numbers only, so it opens where they are typed (2.49)
      return serving({ ...it }, { qty: it.qty, portionLabel: it.pl, okText: 'Save', onDone: async nx => { const { meal, ...rest } = nx; items[i] = rest; leave.touch(); draw(); },
        onRemove: drop }); }
    if (b.id === 'rdel') { if (await ask(`Delete ${ed.data.name}?`, 'Days you already logged keep it. It leaves My foods.', [{ label: 'Delete', value: true, danger: true }])) { await deleteEntry(ed.id); close(); toast('Recipe deleted'); onDone(); } return; }
    if (b.id !== 'ok') return;
    const name = $('#rn').value.trim().slice(0, 60), makes = cleanMakes($('#rmk').value);
    if (!name) { $('#rmsg').textContent = 'Give the recipe a name.'; return; }
    if (!makes) { $('#rmsg').textContent = 'Enter how many servings it makes, from 1 to 100.'; return; }
    if (!items.length) { $('#rmsg').textContent = 'Add at least one food.'; return; }
    const ct = $('#rck').value.trim(), cooked = ct ? num(ct) : null;
    if (ct && !(cooked >= 1 && cooked <= 100000)) { $('#rmsg').textContent = 'Enter the cooked weight in grams, or leave it blank.'; return; }
    if (cooked && cooked / makes > 5000) { $('#rmsg').textContent = 'That is more than 5,000 g a serving. Check the weight and the number of servings.'; return; }
    await saveEntry('myfood', { name, brand: '', upc: '', ...recipeFood(items, makes, cooked), items: items.slice(0, 60), makes, ...(cooked ? { cooked } : {}) }, ed ? { id: ed.id, day: ed.day, ts: ed.ts } : { day: '1970-01-01' });
    close(); toast(ed ? 'Recipe saved' : 'Saved to My foods'); onDone();
  }));
  draw();
}

// A saved meal can be renamed or deleted (2.15).
function editMeal(m, onDone) {
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Edit meal</h1><button class="cta2" id="x" data-close>Close</button></div>
    <p class="sub" style="text-align:center">${m.data.items.length} foods, ${kcalText(sumN(m.data.items))} calories.</p>
    <label class="f" style="margin-top:12px"><span>Meal name</span><input id="mn" maxlength="40" value="${esc(m.data.name)}"></label>
    <button class="cta" id="ok" style="margin-top:12px">Save</button>
    <button class="cta2 danger" id="del" style="width:100%;margin-top:8px">Delete</button>`, { label: 'Edit meal' });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.id === 'del') { if (await ask(`Delete ${m.data.name}?`, 'Days you already logged keep their foods.', [{ label: 'Delete', value: true, danger: true }])) { await deleteEntry(m.id); close(); toast('Meal deleted'); onDone(); } return; }
    if (b.id !== 'ok') return;
    const name = el.querySelector('#mn').value.trim().slice(0, 40);
    if (!name) return toast('Give the meal a name');
    await saveEntry('meal', { ...m.data, name }, { id: m.id, day: m.day, ts: m.ts });
    close(); toast('Meal saved'); onDone();
  }));
}

async function saveMeal(items) {
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Save as a meal</h1><button class="cta2" id="x" data-close>Close</button></div>
    <p class="sub" style="text-align:center">${items.length} foods, ${kcalText(sumN(items))} calories. Add them all in one tap next time.</p>
    <label class="f" style="margin-top:12px"><span>Meal name</span><input id="mn" maxlength="40" placeholder="e.g. My usual breakfast"></label>
    <button class="cta" id="ok" style="margin-top:12px">Save meal</button>`, { label: 'Save as a meal' });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.id !== 'ok') return;
    const name = el.querySelector('#mn').value.trim().slice(0, 40);
    if (!name) return toast('Give the meal a name');
    await saveEntry('meal', { name, items: items.map(({ meal, ...it }) => it) }, { day: '1970-01-01' });
    close(); toast(`${name} saved. Find it under Meals when you add food.`);
  }));
}

export function setTarget(p) {
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">Calorie target</h1><button class="cta2" id="x" data-close>Close</button></div>
    <p class="sub" style="text-align:center">Optional. Goku doesn't pick a number for you: needs depend on age, growth, size and training. A doctor or registered dietitian can help you choose one.</p>
    <label class="f" style="margin-top:12px"><span>Calories a day</span><input id="kt" inputmode="numeric" value="${p.settings.kcalTarget ?? ''}"></label>
    <button class="cta" id="ok" style="margin-top:12px">Save</button>
    ${p.settings.kcalTarget ? '<button class="cta2" id="clr" style="width:100%;margin-top:8px">No target</button>' : ''}`, { label: 'Calorie target' });
  el.addEventListener('click', guard(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'x') return close();
    if (b.id === 'clr') { p.settings.kcalTarget = null; await saveProfile(p); close(); return window.goku.render(); }
    if (b.id !== 'ok') return;
    const v = Math.round(+el.querySelector('#kt').value.replace(/\D/g, ''));
    if (!(v >= 800 && v <= 6000)) return toast('Enter a number between 800 and 6,000');
    p.settings.kcalTarget = v; await saveProfile(p); close(); window.goku.render();
  }));
}

function dayDetail(items, day) {
  const tot = sumN(items);
  const { el, close } = overlay(`<div class="row"><h1 style="text-align:left">All nutrients</h1><button class="cta2" id="x" data-close>Close</button></div>
    <div class="scroll"><ul class="list">${NUTRIENTS.map(([k, label, u]) => `<li><span>${label}</span><b class="num">${k === 'kcal' ? Math.round(tot.kcal || 0).toLocaleString('en-US') : fmt(tot[k], u)}</b></li>`).join('')}</ul>
    <p class="note">Totals for ${esc(prettyDay(day))}. Foods missing a number (some labels skip fiber or sugar) count as zero for it.</p></div>`, { label: 'All nutrients' });
  el.addEventListener('click', e => { if (e.target.closest('#x')) close(); });
}

// The day's protein goal: your own daily target, else the bottom of the coach range.
export function proteinGoal(p) {
  const own = p.settings.proteinPer === 'meal' ? null : p.settings.proteinTarget;
  return own || fuelRanges(p, 0)?.aim || null;
}
// True when today's protein reached the goal: the avatar's aura powers up.
export async function poweredUp(p) {
  if (p.modules?.nutrition === false) return false;
  const goal = proteinGoal(p);
  return !!goal && (await dayTotals(p, today(p))).p >= goal;
}

// One glass of water from the Ki menu: 8 oz, or 250 ml in metric.
// + Water (2.25, review 27): a sheet with the day's total and the same −/+ steps as the Water card,
// so every tap shows what changed. Nothing is added until a step is tapped.
function waterSheet(p, day, food, water) {
  let oz = food.water ?? water, saveT = null;
  const body = () => `<p style="text-align:center;margin:0"><span class="num big">${esc(volume(oz, p))} <span class="sub">${volumeUnit(p)}</span></span></p>${glasses(oz, p)}
    <div class="row" style="justify-content:center;gap:8px;margin-top:8px">${volumeSteps(p).map(([label, v]) => `<button class="cta2" data-ws="${v}" aria-label="${label > 0 ? 'Add' : 'Remove'} ${Math.abs(label)} ${volumeUnit(p)}">${label > 0 ? '+' : '−'}${Math.abs(label)}</button>`).join('')}</div>`;
  const { el, close } = overlay(`<div class="scroll" style="display:flex;flex-direction:column;justify-content:center"><h1>Water</h1>
    <p class="sub" style="text-align:center;margin:4px 0 12px">${day === today(p) ? 'Today so far' : 'On ' + esc(prettyDay(day))}</p>
    <div id="wbody" role="status" aria-live="polite">${body()}</div>
    <button class="cta" data-close style="margin-top:16px">Done</button></div>`, { label: 'Water' });
  const save = () => { clearTimeout(saveT); food.water = oz; return saveDay(p, day, food, true); };
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ws) { oz = Math.max(0, round(oz + +b.dataset.ws, 2)); el.querySelector('#wbody').innerHTML = body(); clearTimeout(saveT); saveT = setTimeout(save, 250); return; }
    if (b.hasAttribute('data-close')) { e.preventDefault(); await save(); close(); window.goku.render(); } // Done waits for the save
  });
}

export async function quickWater(p = profile()) {
  const day = today(p), { food, gut } = await readDay(p, day);
  food.water = round(waterOf(food, gut) + (volumeUnit(p) === 'ml' ? 250 / 29.5735 : 8), 2);
  await saveDay(p, day, food, true);
  return food.water;
}

// One-tap log (2.3): adds one first serving of an everyday food to the meal for now.
export async function quickLog(name, p = profile()) {
  const f = await commonFood(name).catch(() => null);
  if (!f) { toast("That food isn't in the list. Try Add food."); return null; }
  const po = portionsOf(f)[0]; // the everyday list puts its friendly serving first
  await addItems(today(p), [itemFrom(f, 1, po, nowMeal())]);
  toast(`Logged ${f.name.toLowerCase()}, ${po.label.replace(/,? \(?NFS\)?/g, '')}`);
  return f;
}

// Home's "Food today" card.
export async function dayTotals(p, day) {
  const { food, gut } = await readDay(p, day);
  const items = [...food.items, ...legacyItems(gut)];
  return { kcal: Math.round(sumN(items).kcal || 0), p: dayProtein(food, gut), n: items.length };
}

// History: one row per day with food or a check-in.
export async function nutritionDays(p) {
  const food = await entries('food', p), gut = await entries('gut', p);
  const days = {};
  for (const f of food) days[f.day] = { ...(days[f.day] || {}), kcal: Math.round(sumN(f.data.items).kcal || 0), n: f.data.items.length };
  for (const g of gut) days[g.day] = { ...(days[g.day] || {}), bloat: g.data.bloat };
  return Object.entries(days).sort((a, b) => b[0].localeCompare(a[0])).map(([day, v]) => ({ day, ...v }));
}

// Two lines above the meals (2.51, review 86): Food This Week and the Fuel Guide, which were cards on Workouts.
async function foodRows(p, t, day) {
  const { html, sum } = await foodWeek(p, t);
  const [much, when] = day === t && on(p, 'fuel') ? await (await import(p.kind === 'perf' ? './perf.js' : './engine.js')).fuelGuide(p) : ['', ''];
  const guide = much ? `<p class="lbl fghead">How Much</p>${much}${when ? `<p class="lbl fghead">When</p>${when}` : ''}` : '';
  return html || guide ? `<div class="foodrows">${html ? foldRow('foodweek', html, ['Food This Week', sum]) : ''}${guide ? foldRow('fuelguide', guide, ['Fuel Guide', when ? 'How much and when' : 'How much']) : ''}</div>` : '';
}
// Food This Week: the seven days ending today, newest first. Each day shows calories and protein against the
// targets, when there are targets; a day with nothing logged says so. A tap opens Nutrition on that day.
async function foodWeek(p, t) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, -i)), tots = await Promise.all(days.map(d => dayTotals(p, d))), wk = weekFood(tots);
  if (!wk.logged) return { html: '', sum: '' };
  const kGoal = p.settings.kcalTarget || null, pGoal = proteinGoal(p), n = v => Math.round(v).toLocaleString('en-US');
  const bar = (v, goal, y) => `<rect class="tb" x="0" y="${y}" width="100" height="3" rx="1" ry="1.5"/><rect class="tb now" x="0" y="${y}" width="${Math.min(100, v / goal * 100).toFixed(1)}" height="3" rx="1" ry="1.5"/>`;
  const row = (d, x) => { const name = d === t ? 'Today' : prettyDay(d), long = new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
    const said = x.n ? `${n(x.kcal)}${kGoal ? ` of ${n(kGoal)}` : ''} calories · ${n(x.p)}${pGoal ? ` of ${n(pGoal)}` : ''} g protein` : 'Nothing logged.';
    return `<li><button class="itemrow" data-nday="${d}" aria-label="${esc(`Open Nutrition for ${long}. ${said.replace(' ·', ',')}`)}"><span><b>${esc(name)}</b><br><span class="chain">${esc(said)}</span>
      ${x.n && (kGoal || pGoal) ? `<svg class="fwbar" viewBox="0 0 100 ${kGoal && pGoal ? 9 : 3}" style="height:${kGoal && pGoal ? 18 : 6}px" preserveAspectRatio="none" aria-hidden="true">${kGoal ? bar(x.kcal, kGoal, 0) : ''}${pGoal ? bar(x.p, pGoal, kGoal ? 6 : 0) : ''}</svg>` : ''}</span>
      <span class="chev" aria-hidden="true">${GLY.right}</span></button></li>`; };
  return { sum: wk.kcal != null ? `${n(wk.kcal)} calories and ${n(wk.p)} g of protein a day` : 'Only today so far', html: `<section class="card trend foodweek"><p class="lbl">Food This Week</p><p class="sub nobal" style="margin:4px 0 6px">${esc(wk.text)}</p>
    <ul class="list">${days.map((d, i) => row(d, tots[i])).join('')}</ul>
    ${kGoal || pGoal ? `<p class="note">${kGoal && pGoal ? 'For each day, the top bar is calories and the bottom bar is protein, each against your target.' : `The bar is ${kGoal ? 'calories' : 'protein'} against your target.`}</p>` : ''}</section>` };
}
