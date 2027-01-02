// What the app remembers: one record per day, with every set in it. Nothing in the app can wipe it.
// { v: 3, daily: 50, buy: 0 (or minutes per unlock, when the scrolling lock is on), days: { '2027-01-02': { done, hand, daily, goal, sets: [{ at, n, hand? }], hitAt, opened, openedAt, buys: [{ at, until }] } } }
import { LOW, HIGH } from './rules.js?v=10';
const KEY = 'pushups-v1';
const number = (x, low, high) => Math.max(low, Math.min(high, Math.round(Number(x)) || 0));

export function upgrade(raw) {
  const old = raw && typeof raw === 'object' ? raw : {}, data = { v: 3, daily: number(old.daily || LOW, LOW, HIGH), buy: [30, 60].includes(old.buy) ? old.buy : 0, days: {} };
  for (const [key, d] of Object.entries(old.days || {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(key) || !d) continue;
    const day = { ...d, done: number(d.done, 0, 5000), hand: number(d.hand, 0, 5000), daily: number(d.daily || d.goal || LOW, LOW, HIGH), sets: Array.isArray(d.sets) ? d.sets : [] };
    day.goal = number(d.goal || day.daily, LOW, HIGH);
    delete day.base;
    if (!day.sets.length && day.done) day.sets = [{ at: d.hitAt || null, n: day.done }];
    data.days[key] = day;
  }
  // The first real day was counted across test pages that kept getting reset. It was 25.
  if (!(old.v >= 3)) {
    const d = data.days['2027-01-01'] ||= { done: 0, hand: 0, daily: LOW, goal: LOW, sets: [] };
    if (d.done < 25) { d.sets.unshift({ at: null, n: 25 - d.done }); d.done = 25; }
  }
  return data;
}
export function load() {
  let raw; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch {}
  const data = upgrade(raw); save(data); return data;
}
export function save(data) { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; } }

// Bringing a backup in only ever adds: for each day, whichever side has more pushups wins.
export function merge(data, backup) {
  if (!backup || typeof backup.days !== 'object') throw new Error('not a backup');
  for (const [key, d] of Object.entries(upgrade(backup).days)) if (d.done > (data.days[key]?.done || 0)) data.days[key] = d;
  return data;
}
