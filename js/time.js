// Each profile has a time zone (profiles made before 1.3 stay on US Eastern). A "day" runs
// until the profile's dayEndsAt hour (default 3 AM), so a 1 AM entry counts toward the day before.
export const TZ = 'America/New_York';
const DAY = 86400000;

export const deviceTZ = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || TZ; } catch { return TZ; } };
export const validTZ = tz => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };

const fmts = {};
function local(ts, tz) {
  const f = fmts[tz] ||= new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  });
  const o = {};
  for (const p of f.formatToParts(new Date(ts))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour };
}

// Minutes since local midnight in a time zone (2.3: the fuel prompt's clock).
export function minutesNow(tz = TZ, ts = Date.now()) {
  try {
    const o = {};
    for (const x of new Intl.DateTimeFormat('en-US', { timeZone: validTZ(tz) ? tz : TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ts))) o[x.type] = x.value;
    return +o.hour * 60 + +o.minute;
  } catch { const d = new Date(ts); return d.getHours() * 60 + d.getMinutes(); }
}
export const clockOf = m => { const h = Math.floor(m / 60) % 24, mm = String(m % 60).padStart(2, '0'); return `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`; };

// ISO date string (YYYY-MM-DD) of the training day that ts falls in.
export function dayKey(ts = Date.now(), dayEndsAt = 3, tz = TZ) {
  const e = local(ts, validTZ(tz) ? tz : TZ);
  const date = new Date(Date.UTC(e.y, e.m - 1, e.d));
  if (e.h < dayEndsAt) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

// A time-zone change waits for the next training day (2.8.2), so today's entries keep their date.
// Returns when the current training day ends in tz, to the minute.
export function nextDayStart(dayEndsAt = 3, tz = TZ, now = Date.now()) {
  const k = dayKey(now, dayEndsAt, tz);
  let t = now - now % 900000;
  while (dayKey(t + 900000, dayEndsAt, tz) === k) t += 900000;
  t += 900000;
  while (dayKey(t - 60000, dayEndsAt, tz) !== k) t -= 60000;
  return t;
}
// The zone in force: a pending change takes over once its day has started.
export const zoneOf = (p, now = Date.now()) => p?.tzNext && now >= p.tzNext.at ? p.tzNext.tz : p?.tz;

export function addDays(key, n) {
  const d = new Date(key + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const weekday = key => new Date(key + 'T00:00:00Z').getUTCDay(); // 0 = Sunday

// Sunday that starts the week containing key.
export const weekStart = key => addDays(key, -weekday(key));

export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function prettyDay(key) {
  const d = new Date(key + 'T12:00:00Z');
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

export const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / DAY);

// When training ended (2.51.2): circuits and the ready-made sets are filed under their start, anything typed in under the moment it was logged.
export const trainedAt = e => Math.min(Date.now(), e.data.endedAt || (String(e.id).startsWith('set-') ? e.ts + (e.data.minutes || 0) * 60000 : e.ts));

// A workout's training time in seconds (2.40, review 61): any stretch over 10 minutes without a rep, like a break to
// answer the door, is left out. Workouts with no rep times (samples, older ones) count from start to end.
const LONG_BREAK = 600;
export function activeSecs(d) {
  const total = Math.max(0, (d.endedAt - d.startedAt) / 1000);
  if (!d.repTimes?.length) return total;
  let at = 0, idle = 0;
  for (const x of [...d.repTimes, total]) { if (x - at > LONG_BREAK) idle += x - at; at = Math.max(at, x); }
  return Math.max(0, total - idle);
}
