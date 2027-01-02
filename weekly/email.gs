// Pushups weekly email. Runs in your own Google account, for free. It can send you email. It can't read any.
// What a bad week costs. Change these two numbers, then Deploy > Manage deployments > edit > New version.
const TIKTOK_DAYS_PER_RED = 1;   // each red day = this many days without TikTok
const INSTAGRAM_AT = 3;          // this many red days = Instagram goes too, for the same number of days

const ZONE = 'America/Chicago', DAY = 86400000, KEEP = 60;
const store = () => PropertiesService.getScriptProperties();
const read = (k, none) => JSON.parse(store().getProperty(k) || 'null') || none;
const write = (k, v) => store().setProperty(k, JSON.stringify(v));
const reply = (x) => ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);

// A pushup day runs 4 AM to 4 AM. Days are handled as 'YYYY-MM-DD'.
const today = () => { const [d, h] = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd HH').split(' '); return Number(h) < 4 ? plus(d, -1) : d; };
const plus = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const weekday = (day) => (new Date(day).getUTCDay() + 6) % 7;             // Monday is 0
const monday = (day) => plus(day, -weekday(day));
const name = (day, long) => new Date(day).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', ...(long ? { month: 'short', day: 'numeric' } : {}) });
const many = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

// Opening the link once switches on the Monday backup email and mails you the link for your phone.
function doGet() {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (!ScriptApp.getProjectTriggers().length) ScriptApp.newTrigger('mondayNoon').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(12).inTimezone(ZONE).create();
    if (!read('welcomed')) {
      mail('Connect your Pushups app', '<p>On your iPhone, copy this link:</p><p>' + ScriptApp.getService().getUrl() + '</p><p>Then open your Pushups icon, go to Settings, paste it under Weekly email, and tap Connect. Keep the link to yourself.</p>');
      write('welcomed', true);
    }
  } finally { lock.releaseLock(); }
  return HtmlService.createHtmlOutput('<p style="font:18px system-ui;padding:24px">It’s on. Check your Gmail on your iPhone for the link to paste into your Pushups app.</p>');
}

// The phone sends its last two weeks here. Nothing can be read back out through this link.
function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    let sent; try { sent = JSON.parse(e.postData.contents); } catch (x) { return reply({ ok: false }); }
    if (!sent || !Array.isArray(sent.days)) return reply({ ok: false });
    const days = read('days', {}), now = today();
    for (const d of sent.days.slice(0, 21)) {
      if (!d || !/^\d{4}-\d\d-\d\d$/.test(d.day) || isNaN(Date.parse(d.day)) || d.day > now || d.day < plus(now, -21)) continue;
      const done = Math.round(d.done), goal = Math.round(d.goal);
      if (!(done >= 0 && done <= 5000 && goal >= 1 && goal <= 1000)) continue;
      days[d.day] = { done, goal, final: d.day < now };                  // final once that day is over
    }
    for (const k of Object.keys(days)) if (k < plus(now, -KEEP)) delete days[k];
    write('days', days); write('heard', Date.now());
    if (sent.test) {
      if (Date.now() - read('tested', 0) < 60000) return reply({ ok: true, test: 'wait' });
      const w = week(monday(now), now); mail('Test: ' + w.subject, '<p>This is a test. It covers this week so far.</p>' + w.html); write('tested', Date.now());
    }
    sendLast(false);
    return reply({ ok: true });
  } finally { lock.releaseLock(); }
}

// Backup, in case the phone hasn't checked in by Monday noon.
function mondayNoon() { const lock = LockService.getScriptLock(); lock.waitLock(20000); try { sendLast(true); } finally { lock.releaseLock(); } }

function sendLast(backup) {
  const now = today(), start = plus(monday(now), -7), state = read('sent', {});
  if (state.week === start && (state.complete || backup)) return;
  const days = read('days', {}), first = Object.keys(days).sort()[0];
  if (first && first >= monday(now)) return;                             // started after that week
  const w = week(start, now);
  if (!w.complete && !backup) return;                                    // wait for the full numbers
  mail((state.week === start ? 'Updated: ' : '') + w.subject, w.html);
  write('sent', { week: start, complete: w.complete });
}

function week(start, now) {
  const days = read('days', {}), first = Object.keys(days).sort()[0], rows = [];
  for (let i = 0; i < 7; i++) {
    const day = plus(start, i), d = days[day];
    if (day > now || (first && day < first)) continue;
    const state = !d ? 'none' : d.done >= d.goal ? 'hit' : d.final ? 'red' : day === now ? 'open' : 'none';
    rows.push({ day, d, state });
  }
  const is = (s) => rows.filter((r) => r.state === s), red = is('red').length, none = is('none').length;
  const total = rows.reduce((n, r) => n + (r.d ? r.d.done : 0), 0), complete = rows.length > 0 && !none;
  const lost = Math.min(7, red * TIKTOK_DAYS_PER_RED), both = red >= INSTAGRAM_AT, apps = both ? 'TikTok and Instagram' : 'TikTok';
  const from = now >= plus(start, 7) ? now : plus(start, 7), last = plus(from, lost - 1);
  const until = name(from, true) + (lost > 1 ? ' through ' + name(last, true) : '');
  const color = { hit: '#1f8a4c', red: '#d12f2f', open: '#666666', none: '#9a6a00' };
  const label = (r) => r.state === 'none' ? (r.d ? 'Not confirmed. Last count I got: ' + r.d.done + ' of ' + r.d.goal : 'No numbers from your phone') :
    r.d.done + ' of ' + r.d.goal + { hit: '', open: ', still going', red: '. Missed by ' + (r.d.goal - r.d.done) }[r.state];

  const subject = !rows.length || none === rows.length ? 'Your phone never sent your pushups this week' :
    red ? many(red, 'red day') + '. You lost ' + apps + ' for ' + many(lost, 'day') + '.' :
    none ? many(none, 'day') + ' of pushups not confirmed' : 'No red days. You keep your apps.';
  let html = red ? '<h2 style="color:#d12f2f">You missed your pushups on ' + many(red, 'day') + '.</h2><p>Missed: <b>' + is('red').map((r) => name(r.day)).join(', ') + '</b>.</p>' +
      '<p>So you lost <b>' + apps + '</b> for <b>' + many(lost, 'day') + '</b>. Delete ' + (both ? 'them' : 'it') + ' now and keep ' + (both ? 'them' : 'it') + ' off your phone ' + until + '.</p>' :
    complete ? '<h2 style="color:#1f8a4c">No red days.</h2><p>You keep TikTok and Instagram.</p>' : '';
  if (none || !rows.length) html += '<p><b>I don’t have every day.</b> ' + (read('heard') ? 'I last heard from your phone ' + Utilities.formatDate(new Date(read('heard')), ZONE, "EEEE 'at' h:mm a") + '.' : 'Your phone has never sent me anything.') +
    ' I’m not calling those days red and I’m not guessing. Open your Pushups app and I’ll send the real result.</p>';
  html += '<table cellpadding="8" style="border-collapse:collapse">' + rows.map((r) => '<tr><td style="background:' + color[r.state] + ';width:12px"></td><td><b>' + name(r.day, true) + '</b></td><td>' + label(r) + '</td></tr>').join('') + '</table>';
  return { subject, html: html + (rows.length ? '<p>Total: ' + many(total, 'pushup') + '.</p>' : ''), complete };
}

function mail(subject, html) {
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: 'Pushups', subject, htmlBody: '<div style="font:16px/1.5 system-ui,sans-serif;max-width:520px">' + html + '</div>' });
}
