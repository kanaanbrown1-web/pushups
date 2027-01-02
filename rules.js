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

// Days in a row that pass a test. Today only helps: it can't break a streak before it's over.
export function streak(data, now, passes) {
  let n = passes(data.days[dayKey(now)]) ? 1 : 0;
  for (let back = 1; passes(data.days[dayKey(now, back)]); back++) n++;
  return n;
}
export const didMorning = (day) => onCamera(day) >= MORNING;
export const hitGoal = (day) => !!day && day.done >= (day.goal || LOW);

export function totals(data, now) {
  const days = Object.values(data.days), sum = (from, to) => { let n = 0; for (let b = from; b <= to; b++) n += data.days[dayKey(now, b)]?.done || 0; return n; };
  return {
    all: days.reduce((n, d) => n + d.done, 0),
    best: Math.max(0, ...days.map((d) => d.done)),
    active: days.filter((d) => d.done > 0).length,
    week: sum(0, 6), before: sum(7, 13)
  };
}
