// The rules. A day runs 4 AM to 4 AM. The first 20 in front of the camera unlock the apps, every day, no setting.
export const MORNING = 20, LOW = 50, HIGH = 100;               // the daily goal can move between LOW and HIGH
const START = '2027-01-02';                                    // misses before this day don't carry over

export function dayKey(date, back = 0) {
  const d = new Date(date);
  d.setHours(d.getHours() - 4);
  d.setDate(d.getDate() - back);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
// Pushups typed in by hand count for the day, but never toward unlocking.
export const onCamera = (day) => (day?.done || 0) - (day?.hand || 0);

// Today's goal: the daily goal plus whatever was missed yesterday, never more than HIGH.
export function goalFor(data, now) {
  const day = data.days[dayKey(now)], yesterday = dayKey(now, 1), y = data.days[yesterday];
  const daily = Math.max(day?.daily || 0, data.daily);         // raising it counts now, lowering it waits until tomorrow
  const counts = yesterday >= START && Object.keys(data.days).some((k) => k <= yesterday);
  const missed = !counts ? 0 : y ? Math.max(0, (y.daily || data.daily) - y.done) : data.daily;
  const goal = Math.min(HIGH, daily + missed);
  return { goal, daily, owed: goal - daily };
}

// The scrolling lock. The morning 20 buys the first stretch of open apps, every 10 after that buys one more.
// Unused ones keep until the day ends at 4 AM.
export const EACH = 10;
export function openTime(day, now) {
  const cam = onCamera(day), buys = day?.buys || [], last = buys.at(-1);
  const earned = cam < MORNING ? 0 : 1 + Math.floor((cam - MORNING) / EACH);
  return {
    left: Math.max(0, earned - buys.length),
    until: last && last.until > now ? last.until : 0,
    next: cam < MORNING ? MORNING - cam : EACH - (cam - MORNING) % EACH
  };
}
// Foqos can't run a pause past midnight, so it ends there.
export function pauseEnd(now, minutes) {
  const end = new Date(now); end.setHours(23, 59, 59, 0);
  return Math.min(now + minutes * 60000, end.getTime());
}

// Days in a row that pass a test. Today only helps: it can't break a streak before it's over.
export function streak(data, now, passes) {
  let n = passes(data.days[dayKey(now)]) ? 1 : 0;
  for (let back = 1; passes(data.days[dayKey(now, back)]); back++) n++;
  return n;
}
export const didMorning = (day) => onCamera(day) >= MORNING;
export const hitGoal = (day) => !!day && day.done >= (day.goal || LOW);

// What color a day gets. A day that's over with fewer than the daily goal is red, and so is a day with none at all.
const FIRST = '2027-01-01';
export function dayLook(data, key, now) {
  const d = data.days[key], done = d?.done || 0, today = dayKey(now);
  if (key > today || key < FIRST) return 'none';
  if (key === today) return done >= goalFor(data, now).goal ? 'hit' : 'now';
  return done >= (d?.daily || data.daily) ? 'hit' : 'red';
}
// Every day of the week around now, Monday to Sunday.
export function weekOf(now) {
  const back = (new Date(dayKey(now) + 'T12:00').getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => dayKey(now, back - i));
}
export function redDays(data, now) {
  let all = 0; for (let b = 1, k; (k = dayKey(now, b)) >= FIRST; b++) if (dayLook(data, k, now) === 'red') all++;
  return { all, week: weekOf(now).filter((k) => dayLook(data, k, now) === 'red').length };
}

export function totals(data, now) {
  const days = Object.values(data.days), sum = (from, to) => { let n = 0; for (let b = from; b <= to; b++) n += data.days[dayKey(now, b)]?.done || 0; return n; };
  return {
    all: days.reduce((n, d) => n + d.done, 0),
    best: Math.max(0, ...days.map((d) => d.done)),
    active: days.filter((d) => d.done > 0).length,
    week: sum(0, 6), before: sum(7, 13)
  };
}
