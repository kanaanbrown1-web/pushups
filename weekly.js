// Sends day totals to the weekly email script in your own Google account (see weekly/email.gs). Off until a link is pasted in.
import { dayKey, LOW } from './rules.js?v=10';
const KEY = 'pushups-weekly', LINK = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
export const weekly = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const keep = (x) => localStorage.setItem(KEY, JSON.stringify({ ...weekly(), ...x }));

// The last 14 days, oldest first. A day the app was never opened is a real 0, but nothing before the first day counts.
// The goal is the same number the red boxes use: the daily goal, without pushups carried over from the day before.
export function lastDays(data, now) {
  const first = Object.keys(data.days).sort()[0], out = [];
  for (let back = 13; back >= 0; back--) {
    const day = dayKey(now, back), d = data.days[day];
    if (first && day >= first) out.push({ day, done: d?.done || 0, goal: d?.daily || data.daily || LOW });
  }
  return out;
}
export async function send(data, { test } = {}) {
  const { link } = weekly(); if (!link) return false;
  try {
    // Plain text keeps the browser from asking permission first, which Google's script can't answer.
    const res = await fetch(link, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ days: lastDays(data, Date.now()), test: !!test }) });
    const ok = (await res.json()).ok === true;
    if (ok) keep({ at: Date.now() });
    return ok;
  } catch { return false; }
}
export async function connect(link, data) {
  link = link.trim(); if (!LINK.test(link)) return 'badlink';
  const before = weekly(); keep({ link });
  if (await send(data, { test: true })) return 'ok';
  localStorage.setItem(KEY, JSON.stringify(before)); return 'failed';
}
export const disconnect = () => localStorage.removeItem(KEY);
