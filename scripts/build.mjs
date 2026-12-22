/* private/members.json (made by import.mjs) -> site/w/<code>.json (first name + numbers only), site/w/gym.json and private/links.csv. Run: node scripts/build.mjs */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, settings } from './lib.mjs';

const CFG = settings();

const MIN_SESSIONS = Number(CFG.minSessions) || 5, EARLY = Number(CFG.earlyBefore) || 8;
const { year, members } = JSON.parse(fs.readFileSync(path.join(ROOT, 'private', 'members.json'), 'utf8'));
const codesFile = path.join(ROOT, 'private', 'codes.json');
const codes = fs.existsSync(codesFile) ? JSON.parse(fs.readFileSync(codesFile, 'utf8')) : {};
const newCode = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (const b of crypto.randomBytes(9)) s += a[b % a.length]; return s; };

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const uk = (iso) => {   // clock parts. import.mjs keeps the gym's own clock written as UTC, so UTC here = the time on the gym's wall
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', hour: '2-digit', minute: '2-digit', month: 'numeric', year: 'numeric', day: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { dow: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), hour: Number(p.hour), min: Number(p.minute), month: Number(p.month) - 1, date: `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}` };
};
const timeLabel = (h, m) => { const ap = h < 12 ? 'am' : 'pm'; const hh = h % 12 || 12; return m ? `${hh}:${String(m).padStart(2, '0')}${ap}` : `${hh}${ap}`; };
const mondayKey = (date) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const top = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])[0] || [null, 0];

/* Road miles from the gym's town, from settings.json. Biggest one under their total wins. */
const PLACES = (CFG.places || []).filter((p) => Number(p[0]) > 0 && p[1]).sort((a, b) => a[0] - b[0]);
if (PLACES.length < 3) console.log('NOTE: fewer than 3 "places" in settings.json, so the steps scene is left out of every film.');
const STEPS_PER_MILE = 2100;

const recordsFor = (m) => (m.records && m.records.times >= 3 ? { times: m.records.times, lifts: m.records.lifts || 1, top: m.records.top || [] } : null);

const totals = members.map((m) => m.sessions.length).filter((n) => n >= MIN_SESSIONS).sort((a, b) => a - b);
const gym = { sessions: members.reduce((a, m) => a + m.sessions.length, 0), hours: 0, members: totals.length };

const out = [], skipped = []; let allEarly = 0;
fs.mkdirSync(path.join(ROOT, 'site', 'w'), { recursive: true });
for (const m of members) {
  const s = m.sessions;
  gym.hours += s.reduce((a, x) => a + (Date.parse(x.end) - Date.parse(x.at)) / 36e5, 0);
  if (s.length < MIN_SESSIONS) { skipped.push(`${m.name} (${s.length})`); continue; }
  const code = (codes[m.id] = codes[m.id] || newCode());
  const byClass = Object.fromEntries([...(CFG.classes || []).slice(0, 4).map((c) => c.label), 'OTHER'].map((k) => [k, 0])), byCoach = {}, byDow = {}, bySlot = {}, byMonth = {}, weeks = new Set();
  let mins = 0, early = 0, earliestMin = 24 * 60;
  const y0 = Date.UTC(year, 0, 1), nDays = (Date.UTC(year + 1, 0, 1) - y0) / 864e5;
  const dayCounts = new Array(nDays).fill(0), weekCounts = new Array(53).fill(0);
  for (const x of s) {
    byClass[x.cls] = (byClass[x.cls] || 0) + 1;
    if (x.coach) byCoach[x.coach] = (byCoach[x.coach] || 0) + 1;
    const u = uk(x.at);
    byDow[u.dow] = (byDow[u.dow] || 0) + 1;
    const slot = `${u.dow}|${u.hour}|${u.min}`; bySlot[slot] = (bySlot[slot] || 0) + 1;
    byMonth[u.month] = (byMonth[u.month] || 0) + 1;
    weeks.add(mondayKey(u.date));
    mins += Math.max(0, (Date.parse(x.end) - Date.parse(x.at)) / 6e4);
    if (u.hour < EARLY) early++;
    earliestMin = Math.min(earliestMin, u.hour * 60 + u.min);
    const doy = Math.round((Date.parse(u.date + 'T00:00:00Z') - y0) / 864e5);
    if (doy >= 0 && doy < nDays) { dayCounts[doy]++; weekCounts[Math.min(52, Math.floor(doy / 7))]++; }
  }
  // longest run of weeks in a row with at least one session
  const wk = [...weeks].sort(); let best = 0, run = 0, prev = null, bestEnd = null;
  for (const w of wk) { run = prev && (Date.parse(w) - Date.parse(prev)) === 7 * 864e5 ? run + 1 : 1; if (run > best) { best = run; bestEnd = w; } prev = w; }
  const streakEndDay = bestEnd ? Math.round((Date.parse(bestEnd) - y0) / 864e5) + 6 : null;
  const streakStartDay = bestEnd ? streakEndDay - best * 7 + 1 : null;
  const [slot, slotN] = top(bySlot); const [sd, sh, sm] = slot.split('|').map(Number);
  const [mon, monN] = top(byMonth); const [dow] = top(byDow); const [coach, coachN] = top(byCoach);
  const beat = totals.filter((n) => n < s.length).length;
  const pct = Math.round((beat / totals.length) * 100);
  const app = m.app || {};
  const fy = { steps: Number(app.steps) || 0, stepDays: Number(app.stepDays) || 0, foodDays: Number(app.foodDays) || 0 };
  const miles = fy.stepDays >= 30 && PLACES.length >= 3 ? Math.round(fy.steps / STEPS_PER_MILE) : null;
  const place = miles ? PLACES.filter(([mi]) => mi <= miles).pop() : null;
  const since = m.firstMembership ? Number(m.firstMembership.slice(0, 4)) : null;
  const d = {
    year, first: m.first,
    sessions: s.length, hours: Math.round(mins / 60),
    classes: Object.fromEntries(Object.entries(byClass).filter(([, n]) => n > 0)),
    favClass: top(Object.fromEntries(Object.entries(byClass).filter(([k]) => k !== 'OTHER')))[0],
    usual: slotN >= 3 ? { day: DAYS[sd], time: timeLabel(sh, sm), times: slotN } : null,
    joined: m.firstMembership && m.firstMembership.startsWith(String(year)) && m.firstMembership.slice(5, 7) !== '01' ? MONTHS[Number(m.firstMembership.slice(5, 7)) - 1] : null,
    favDay: DAYS[dow],
    early: early >= 10 ? early : null,
    bestMonth: { name: MONTHS[mon], sessions: monN },
    streak: best >= 4 ? best : null,
    streakDays: best >= 4 ? [Math.max(0, streakStartDay), Math.min(nDays - 1, streakEndDay)] : null,
    days: dayCounts.map((n) => Math.min(9, n)).join(''),
    weeks: weekCounts,
    usual24: slotN >= 3 ? `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}` : null,
    earliest: timeLabel(Math.floor(earliestMin / 60), earliestMin % 60),
    coaches: Object.entries(byCoach).sort((a, b) => b[1] - a[1]).filter(([, n]) => n >= 3).slice(0, 3).map(([name, n]) => ({ name, n })),
    rank: { beat, of: totals.length },
    weeksTrained: weeks.size,
    coach: coach && coachN >= 5 ? { name: coach, sessions: coachN } : null,
    topPct: pct >= 50 ? 100 - pct : null,        // "top 12%" only when they're in the top half
    since: since && since < year ? since : null,
    steps: miles ? { steps: fy.steps, miles, place: place ? place[1] : null, placeMiles: place ? place[0] : null, since: app.stepsFrom || null } : null,   // since = the month the step count starts from, null when it covers the whole year
    food: fy.foodDays >= 14 ? fy.foodDays : null,
    app: app.appWorkouts >= 5 ? app.appWorkouts : null,
    records: recordsFor(m),
  };
  fs.writeFileSync(path.join(ROOT, 'site', 'w', code + '.json'), JSON.stringify(d));
  allEarly += early;
  out.push({ code, name: m.name, email: m.email, sessions: s.length, d });
}
gym.hours = Math.round(gym.hours);
/* what everyone managed between them, for the last scene */
const sumD = (f) => out.reduce((a, o) => a + (f(o.d) || 0), 0);
gym.all = { steps: sumD((d) => d.steps && d.steps.steps), miles: sumD((d) => d.steps && d.steps.miles), stepPeople: out.filter((o) => o.d.steps).length, pbs: sumD((d) => d.records && d.records.times), early: allEarly };
/* what the film needs to know about the gym, plus which photos are really there */
const has = (f) => fs.existsSync(path.join(ROOT, 'site', f));
const hour = (h) => (h % 12 || 12) + (h < 12 ? 'am' : 'pm');
const brand = {
  gym: CFG.gym, town: CFG.town || '', home: CFG.home || CFG.town || '', instagram: CFG.instagram || '', accent: CFG.accent || '#E1FF01',
  thanksFrom: CFG.thanksFrom || 'From the whole team.', teamCaption: CFG.teamCaption || '', lostLinkLine: CFG.lostLinkLine || '',
  cardFooter: CFG.cardFooter || '', earlyLabel: hour(EARLY), places: PLACES, motto: CFG.motto && CFG.motto.big ? CFG.motto : null,
  has: { logo: has('assets/logo-white.png'), openVideo: has('film/open.mp4'), open: has('film/open.jpg'), runway: has('film/runway.jpg'), slot: has('film/slot.jpg'),
    plates: has('film/plates.jpg'), better: has('film/better.jpg'), team: has('film/team.jpg') },
};
/* take away films for people no longer in the data, so an old link never shows stale numbers */
const keep = new Set(out.map((o) => o.code + '.json').concat('gym.json'));
for (const f of fs.readdirSync(path.join(ROOT, 'site', 'w'))) if (!keep.has(f)) fs.unlinkSync(path.join(ROOT, 'site', 'w', f));
const cards = path.join(ROOT, 'site', 'c'); fs.mkdirSync(cards, { recursive: true });
for (const f of fs.readdirSync(cards)) if (f.endsWith('.png') && !keep.has(f.replace('.png', '.json'))) fs.unlinkSync(path.join(cards, f));
fs.writeFileSync(path.join(ROOT, 'site', 'w', 'gym.json'), JSON.stringify({ year, ...gym, totals, updated: new Date().toISOString().slice(0, 10), brand }));
fs.writeFileSync(codesFile, JSON.stringify(codes, null, 1));
const site = String(CFG.siteUrl || '').replace(/\/+$/, '');
const cell = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v == null ? '' : v));
fs.writeFileSync(path.join(ROOT, 'private', 'links.csv'), 'name,email,sessions,link\n' + out.map((o) => [o.name, o.email, o.sessions, (site || 'https://YOUR-SITE.netlify.app') + '/' + o.code].map(cell).join(',')).join('\n') + '\n');
fs.writeFileSync(path.join(ROOT, 'private', 'skipped.txt'), skipped.join('\n') + '\n');
console.log('films made:', out.length, '| left out (under', MIN_SESSIONS, 'sessions):', skipped.length, '| gym', gym);
const c = (f) => out.filter((o) => f(o.d)).length;
console.log('scenes: steps', c((d) => d.steps), '| food', c((d) => d.food), '| app workouts', c((d) => d.app), '| personal bests', c((d) => d.records), '| coach', c((d) => d.coach), '| early', c((d) => d.early), '| member since', c((d) => d.since));
console.log('missing photos (the film still plays, with a plain dark background):', Object.entries(brand.has).filter(([k, v]) => !v && k !== 'openVideo').map(([k]) => k).join(', ') || 'none');
if (!site) console.log('NOTE: "siteUrl" in settings.json is empty, so private/links.csv has a placeholder address. Fill it in after the first upload and run this again.');
