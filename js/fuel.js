// Fuel ranges. Every number comes from a published position statement and is shown with
// its source in a footnote. No calorie numbers are shown.
import { esc, round, sources } from './ui.js';
import { kgOf, weightUnit } from './units.js';
import { isMinor, proteinIdeas } from './coach.js';
import { minutesNow, clockOf } from './time.js';

export const SOURCES = {
  issn: 'Jäger R, et al. International Society of Sports Nutrition Position Stand: protein and exercise. J Int Soc Sports Nutr. 2017;14:20.',
  timing: 'Kerksick CM, et al. International Society of Sports Nutrition position stand: nutrient timing. J Int Soc Sports Nutr. 2017;14:33.',
  acsm: 'Thomas DT, Erdman KA, Burke LM. Nutrition and Athletic Performance (Academy of Nutrition and Dietetics, Dietitians of Canada, American College of Sports Medicine). Med Sci Sports Exerc. 2016;48(3):543–568.',
};

// Ratios in the person's own units (2.8.1): the sources give g per kg, so pound users see g per lb.
const perLb = x => { const v = x / 2.20462; return String(v < 2 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10); };
// Grams for a g-per-kg figure (2.8.2): pound users get pounds × the per-lb ratio they're shown, so the
// card, Why? and Home all round the same way.
export const gOf = (p, x) => { const kg = kgOf(p); return !kg ? null : weightUnit(p) === 'kg' ? Math.round(kg * x) : Math.round(p.about.weightLb * +perLb(x)); };
export { perLb };
// "Build muscle" aims for the middle of the protein range, about 1.7 g per kg (2.8.2); other goals aim for its bottom.
export const proteinAimPer = p => p.about?.goal === 'muscle' ? 1.7 : 1.4;
export const ratio = (p, a, b) => weightUnit(p) === 'kg' ? `${a}${b != null ? '–' + b : ''} g per kg` : `${perLb(a)}${b != null ? '–' + perLb(b) : ''} g per lb`;

// Carbohydrate tiers from the 2016 joint position statement (g/kg/day). The minutes that
// pick a tier are Goku's reading of "about 1 h a day", "1–3 h" and "4–5 h or more".
const CARB_TIERS = [
  [45, 'Light day (skill work or under 45 min)', 3, 5],
  [90, 'Moderate day (about an hour)', 5, 7],
  [240, 'High day (1–3+ hours)', 6, 10],
  [Infinity, 'Very high day (4+ hours)', 8, 12],
];
export const carbTier = minutes => CARB_TIERS.find(t => minutes < t[0]);
// Minutes of other training that count toward the tier (2.46): the statement's higher tiers are for training loads, so an
// activity counts at effort 5 ("Hard") or above. Walking, stretching and the like count only when rated 7 ("Very hard") or
// above, and never from an Apple Health import, which carries no real effort.
const EASY_KINDS = ['hike', 'stretch', 'yoga', 'pilates', 'golf', 'bowling', 'archery'];
export const hardMinutes = acts => acts.reduce((a, e) => { const d = e.data, easy = EASY_KINDS.includes(d.kind);
  return a + ((easy ? d.source !== 'health' && d.effort >= 7 : (d.effort ?? 5) >= 5) ? d.minutes || 0 : 0); }, 0);
// Losing weight (2.46): the carbohydrate ranges are for fueling training, so the row is left out.
const losing = p => p.about?.goal === 'leaner';

// minutes: training planned for the day. Returns null until a weight is known.
export function fuelRanges(p, minutes) {
  const kg = kgOf(p);
  if (!kg) return null;
  const meals = +(p.about?.meals || 0);
  const t = carbTier(minutes);
  return {
    protein: [gOf(p, 1.4), gOf(p, 2.0)], aim: gOf(p, proteinAimPer(p)),
    // Per meal (2.46): 0.25 to 0.40 g per kg, the whole range, so the meals can add up to the day; snack is set when they cannot.
    perMeal: meals ? gOf(p, 0.25) : null, perMealTop: meals ? gOf(p, 0.4) : null,
    snack: !!meals && meals * gOf(p, 0.4) < gOf(p, proteinAimPer(p)),
    meals,
    carbs: [gOf(p, t[2]), gOf(p, t[3])], tier: t[1],
  };
}

const why = (k, m) => `<button class="why" data-why="${k}" data-arg="${+m || 0}">Why?</button>`;

// hard (2.46): the minutes that set the carbohydrate tier (circuits and practices, plus hardMinutes of other training); all of them when left out.
export function fuelCard(p, minutes, { title = 'Fuel today', planned = 0, hard = null } = {}) {
  const tierMin = hard == null ? minutes : Math.min(hard, minutes), lose = losing(p);
  const r = fuelRanges(p, tierMin);
  if (!r) return `<section class="card"><p class="lbl">${esc(title)}</p>
    <p class="sub">Add your weight and Goku sizes protein and carbohydrate ranges for you.</p>
    <button class="cta2" data-setup="body" style="margin-top:8px;width:100%">Add my weight</button></section>`;
  const likes = p.about?.likes || [];
  const own = p.settings.proteinPer === 'meal' ? null : p.settings.proteinTarget;
  const allowed = proteinIdeas(p);
  const ideas = [...new Set([...likes.filter(x => allowed.includes(x)), ...allowed])].slice(0, 6);
  return `<section class="card"><p class="lbl">${esc(title)}</p>
    <div class="row" style="margin-top:4px"><span>Protein<sup>1</sup> ${why('protein', minutes)}</span><b class="num">${r.protein[0]}–${r.protein[1]} g</b></div>
    ${own ? `<p class="sub" style="text-align:right">your target ${own} g ${own < r.protein[0] ? 'is below this range' : own > r.protein[1] ? 'is above this range' : 'sits inside it ✓'}</p>` : ''}
    ${r.perMeal ? `<p class="sub" style="text-align:right">About ${r.perMeal}–${r.perMealTop} g at each of your ${r.meals} meals.<sup>1</sup>${r.snack ? ` That reaches ${r.meals * r.perMealTop} g at most, so add a protein snack to reach ${r.aim} g.` : ''}</p>` : ''}
    ${lose ? '' : `<div class="row" style="margin-top:8px"><span>Carbohydrate<sup>2</sup> ${why('carbs', tierMin)}</span><b class="num">${r.carbs[0]}–${r.carbs[1]} g</b></div>
    <p class="sub" style="text-align:right">${esc(r.tier)}</p>`}
    ${ideas.length ? `<p class="sub" style="margin-top:8px">Protein ideas: ${ideas.map(esc).join(' · ')}</p>` : ''}
    ${sources([`${ratio(p, 1.4, '2.0')} a day; ${ratio(p, 0.25, '0.40')} per meal. ${esc(SOURCES.issn)}`, ...(lose ? [] : [`${ratio(p, 3, 12)} a day by training load. ${esc(SOURCES.acsm)}`])], { numbered: true })}
    ${minutes ? `<p class="note">Counting ${minutes} minutes of training today${planned ? `, including your planned ${planned}-minute circuit` : ''}.${!lose && tierMin < minutes ? ` The carbohydrate range counts the ${tierMin} minutes at hard effort or above.` : ''}</p>` : ''}
    <p class="note">${isMinor(p) ? 'These ranges come from studies of adults. For athletes under 18, a pediatrician or sports dietitian should confirm them.'
      : 'General ranges, not a prescription. A sports dietitian can fine-tune them.'}</p></section>`;
}

// Fuel timing for a training day, from the ISSN nutrient-timing position stand (2017).
// Caffeine, which the same statement mentions for fast glycogen refuelling, is left out on purpose.
export function timingCard(p, minutes, { open = true } = {}) {
  if (!(minutes > 0)) return '';
  const kg = kgOf(p);
  const dose = kg ? `about ${gOf(p, 0.25)}–${gOf(p, 0.4)} g (${ratio(p, 0.25, '0.40')})` : '20–40 g';
  const rows = [
    ['Through the day', `Protein ${dose} every 3 to 4 hours, so the daily total is spread out.`],
    ['After training', `High-quality protein, ${dose}, within 2 hours of finishing.`],
    ...(minutes > 60 ? [['During long, hard sessions', 'Past about an hour of hard work, 30–60 g of carbohydrate an hour, as sips of a sports drink every 10–15 minutes.']] : []),
    ['Training again within 4 hours', kg ? `Carbohydrate about ${gOf(p, 1.2)} g an hour (${ratio(p, 1.2)}) until the next session, or ${gOf(p, 0.8)} g an hour with ${gOf(p, 0.2)}–${gOf(p, 0.4)} g of protein an hour.`
      : `Carbohydrate about ${ratio(p, 1.2)} of body weight an hour until the next session.`],
  ];
  const body = `<ul class="list">${rows.map(([k, v]) => `<li><span><b>${esc(k)}</b><br><span class="sub">${esc(v)}</span></span></li>`).join('')}</ul>
    ${isMinor(p) ? '<p class="note">Studied in adults; for athletes under 18, a pediatrician or sports dietitian should confirm.</p>' : ''}${sources([esc(SOURCES.timing)])}`;
  // Before any training is logged, it stays folded so Home isn't crowded on days off.
  return open ? `<section class="card"><p class="lbl">Fuel timing</p>${body}</section>`
    : `<details class="card fold"><summary class="lbl">Fuel timing</summary>${body}</details>`;
}

// Fuel now (2.3): a prompt timed to today's practice, with one-tap logging.
//   Before: 1–4 g of carbohydrate per kg in the 1–4 hours before exercise (SOURCES.acsm).
//     Goku reads it as about 1 g per kg for each hour before, so a meal 3 h out gets about 3 g per kg.
//   After: protein 0.25–0.40 g per kg within 2 hours of finishing (SOURCES.timing).
// at = start in minutes after midnight (or null), minutes = how long, lastEnd = ts of training logged today.
const qbtn = (name, label) => `<button class="cta2" data-raw data-qlog="${esc(name)}">${esc(label)}</button>`;
export function fuelNowCard(p, { at = null, minutes = 0, lastEnd = 0 } = {}) {
  const now = minutesNow(p.tz), kg = kgOf(p);
  const minor = isMinor(p) ? ' Studied in adults; under 18, a pediatrician or sports dietitian should confirm.' : '';
  const card = (head, body, btns, src) => `<section class="card fuelnow"><p class="lbl">Fuel now</p><h2>${head}</h2><p>${body}</p>
    ${btns ? `<div class="qlog">${btns}<button class="cta2" data-qadd>Something else</button></div>` : ''}
    ${minor ? `<p class="note">${minor.trim()}</p>` : ''}${sources([esc(src)])}</section>`;
  const sinceLogged = lastEnd ? (Date.now() - lastEnd) / 60000 : Infinity;
  const end = at != null && minutes ? at + minutes : null;
  if (sinceLogged <= 120 || (end != null && now >= end && now - end <= 120)) {
    const left = Math.round(120 - Math.min(sinceLogged, end != null && now >= end ? now - end : Infinity));
    const dose = kg ? `about ${gOf(p, 0.25)}–${gOf(p, 0.4)} g of protein` : '20–40 g of protein';
    return card('Refuel after training', `Have ${dose} within 2 hours of finishing: about ${left} minutes left.`,
      qbtn('Greek yogurt, plain', 'Greek yogurt') + qbtn('Chocolate milk', 'Chocolate milk') + qbtn('String cheese', 'String cheese'), SOURCES.timing);
  }
  if (at == null || now >= at) return '';
  const until = at - now, h = until / 60;
  if (h > 4) return '';
  if (h < 1) return `<section class="card fuelnow"><p class="lbl">Fuel now</p><h2>Practice at ${clockOf(at)}</h2>
    <p>Starts in ${until} minutes. Fill your water bottle.</p><div class="qlog"><button class="cta2" data-qwater>Log a glass of water</button></div></section>`;
  const gpk = Math.min(4, Math.max(1, Math.round(h)));
  const carbs = kg ? `about ${gOf(p, gpk)} g of carbohydrate (${ratio(p, gpk)})` : `about ${ratio(p, gpk)} of body weight of carbohydrate`;
  return card(`Practice at ${clockOf(at)}`, `In ${h >= 1.25 ? `about ${(hh => hh % 1 ? Math.floor(hh) + '½' : hh)(Math.round(h * 2) / 2)} hours` : 'about an hour'}. A meal or snack now with ${carbs} tops up your energy.`,
    qbtn('Banana', 'Banana') + qbtn('Bagel, plain', 'Bagel') + qbtn('Oatmeal, cooked', 'Oatmeal'),
    `${ratio(p, 1, 4)} in the 1–4 hours before; Goku uses about ${ratio(p, 1)} per hour. ${SOURCES.acsm}`);
}
