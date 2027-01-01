// The unlock rules: a day runs 4 AM to 4 AM, and missing yesterday's goal makes today's unlock bigger.
export const START = '2027-01-02';                                    // days before this were setup and never add a penalty
export function dayKey(date, back = 0) {
  const d = new Date(date);
  d.setHours(d.getHours() - 4);
  d.setDate(d.getDate() - back);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}
// The numbers that count today. Each day remembers what it opened with, so raising a number works now
// and lowering one waits until tomorrow. Otherwise the minus button is the easiest pushup there is.
// Setup days are the exception, so the whole thing can be tried with a few reps.
export function numbers(data, now) {
  const today = dayKey(now), base = today >= START && data.days[today]?.base || data;
  return { morning: Math.max(base.morning, data.morning), daily: Math.max(base.daily, data.daily) };
}
export function unlockTarget(data, now) {
  const { morning, daily } = numbers(data, now), today = dayKey(now), yesterday = dayKey(now, 1), y = data.days[yesterday];
  const started = yesterday >= START && Object.keys(data.days).some((k) => k >= START && k < today); // no penalty before the first real day
  const short = !started ? 0 : y ? Math.max(0, (y.goal || daily) - y.done) : daily;
  const debt = Math.min(short, Math.max(0, daily - morning)); // the unlock never grows past one full day's goal
  return { target: morning + debt, debt };
}
