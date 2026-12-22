/* Turns the gym's spreadsheets into private/members.json, the one file build.mjs reads.
   Run: node scripts/import.mjs            (uses data/sessions.csv, plus data/members.csv and data/extras.csv if they exist)
        node scripts/import.mjs --sample   (uses the made-up data in data/sample-*.csv)

   data/sessions.csv   one row for every session a member ATTENDED this year. Columns:
     member   full name                                   (needed)
     member_id  the booking system's own number for the person (optional; stops two people who share an email being mixed up)
     email    used to tell two people with one name apart (best to have)
     date     2026-03-14 or 14/03/2026                    (needed)
     time     18:30 or 6:30pm, the gym's own clock        (needed)
     minutes  how long the session ran                    (optional, 60 if empty)
     class    the class name as the booking system has it (needed)
     coach    who took it                                 (optional)
   data/members.csv    optional. member, email, joined (the date they first joined, any year)
   data/extras.csv     optional, from a tracking app. member, email, steps, step_days, steps_from, food_days, app_workouts, personal_bests, lifts
     steps_from: leave empty if steps cover the whole year, or write the month they start from, e.g. June */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, norm, readCsv, settings } from './lib.mjs';

const S = settings(); const year = Number(S.year);
const sample = process.argv.includes('--sample');
const file = (n) => path.join(ROOT, 'data', (sample ? 'sample-' : '') + n + '.csv');
if (!fs.existsSync(file('sessions'))) { console.error('Missing ' + file('sessions') + '. See the top of scripts/import.mjs for the columns.'); process.exit(1); }

const pad = (x) => String(x).padStart(2, '0');
function dateOf(s) {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s); if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}`;   // day first, the UK way
  return null;
}
function timeOf(s) {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm)?$/i.exec(String(s).trim()); if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] || 0); const ap = (m[3] || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
  return h > 23 || min > 59 ? null : [h, min];
}
const classRules = (S.classes || []).slice(0, 4).map((c) => ({ label: c.label, match: (c.match || [c.label]).map(norm) }));
const skipWords = (S.notTraining || []).map(norm).filter(Boolean);
const wordIn = (hay, w) => new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(hay);
function classOf(name) {
  const n = norm(name); if (!n) return 'OTHER';
  if (skipWords.some((w) => n.includes(w))) return null;          // not a training session: left out
  const hit = classRules.find((c) => c.match.some((w) => wordIn(n, w)));
  return hit ? hit.label : 'OTHER';
}
const coachNames = Object.fromEntries(Object.entries(S.coachNames || {}).map(([k, v]) => [norm(k), v]));
const coachName = (full) => { const f = String(full || '').trim().split(/\s+/)[0]; return !f ? null : coachNames[norm(full)] || coachNames[norm(f)] || f[0].toUpperCase() + f.slice(1).toLowerCase(); };
const idOf = (r) => norm(r.member_id) || norm(r.email) || norm(r.member || r.name);
const tidy = (n) => { n = String(n || '').trim().replace(/\s+/g, ' '); return n && (n === n.toUpperCase() || n === n.toLowerCase()) ? n.toLowerCase().replace(/(^|[\s'-])\S/g, (x) => x.toUpperCase()) : n; };   // WENDY BOOTH -> Wendy Booth

const leaveOut = new Set((S.leaveOut || []).map(norm)); let leftOut = 0;       // members who asked not to have one: their email or full name in settings.json
const people = new Map(); const bad = []; let skipped = 0, wrongYear = 0; const otherNames = {};
const rows = readCsv(file('sessions'));
rows.forEach((r, i) => {
  const name = tidy(r.member || r.name), id = idOf(r), date = dateOf(r.date || ''), t = timeOf(r.time || r.start || '');
  if (!name || !date || !t) { bad.push(i + 2); return; }
  if (leaveOut.has(norm(r.email)) || leaveOut.has(norm(name))) { leftOut++; return; }
  if (!date.startsWith(String(year))) { wrongYear++; return; }
  const cls = classOf(r.class || r.session || ''); if (cls === null) { skipped++; return; }
  if (cls === 'OTHER') otherNames[r.class || '(blank)'] = (otherNames[r.class || '(blank)'] || 0) + 1;
  const mins = Number(r.minutes) > 0 ? Number(r.minutes) : 60;
  /* times are kept as the gym's own clock, written as if UTC, so no time-zone sums are needed anywhere */
  const start = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), t[0], t[1]);
  if (!people.has(id)) people.set(id, { id, name, first: name.split(/\s+/)[0], email: norm(r.email) || null, firstMembership: null, sessions: [], seen: new Set() });
  const p = people.get(id); const key = start + '|' + cls; if (p.seen.has(key)) return; p.seen.add(key);      // the same session twice counts once
  p.sessions.push({ at: new Date(start).toISOString(), end: new Date(start + mins * 6e4).toISOString(), cls, coach: coachName(r.coach) });
});

/* match a row in members.csv or extras.csv to a person: their id, then email, then exact name. Never a guess between two people. */
const find = (r) => {
  if (r.member_id && people.has(norm(r.member_id))) return people.get(norm(r.member_id));
  const all = [...people.values()], nm = norm(tidy(r.member || r.name)), em = norm(r.email);
  const byEmail = em ? all.filter((p) => p.email === em) : [];
  if (byEmail.length === 1) return byEmail[0];
  if (byEmail.length > 1) return byEmail.find((p) => norm(p.name) === nm) || null;
  const byName = nm ? all.filter((p) => norm(p.name) === nm) : [];
  return byName.length === 1 ? byName[0] : null;
};
if (fs.existsSync(file('members'))) for (const r of readCsv(file('members'))) { const p = find(r); const j = dateOf(r.joined || ''); if (p && j) p.firstMembership = j; }
let extras = 0;
if (fs.existsSync(file('extras'))) for (const r of readCsv(file('extras'))) {
  const p = find(r); if (!p) continue; extras++;
  const num = (k) => Number(String(r[k] || '').replace(/[, ]/g, '')) || 0;
  p.app = { steps: num('steps'), stepDays: num('step_days'), stepsFrom: (r.steps_from || '').trim() || null, foodDays: num('food_days'), appWorkouts: num('app_workouts') };
  if (num('personal_bests') >= 3) p.records = { times: num('personal_bests'), lifts: Math.max(1, num('lifts')), top: [] };
}

const members = [...people.values()].map(({ seen, ...p }) => ({ ...p, sessions: p.sessions.sort((a, b) => (a.at < b.at ? -1 : 1)) })).sort((a, b) => a.name.localeCompare(b.name));
fs.mkdirSync(path.join(ROOT, 'private'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'private', 'members.json'), JSON.stringify({ year, pulled: new Date().toISOString(), members }));
const total = members.reduce((a, m) => a + m.sessions.length, 0);
console.log(`${rows.length} rows read -> ${members.length} members, ${total} sessions in ${year}`);
if (leftOut) console.log(`${leftOut} rows left out: member is on the "leaveOut" list in settings.json`);
if (wrongYear) console.log(`${wrongYear} rows left out: not in ${year}`);
if (skipped) console.log(`${skipped} rows left out: class name matched a "notTraining" word in settings.json`);
if (bad.length) console.log(`${bad.length} rows could not be read (no name, date or time). First few row numbers: ${bad.slice(0, 8).join(', ')}`);
const others = Object.entries(otherNames).sort((a, b) => b[1] - a[1]);
if (others.length) console.log('Class names counted as "Other" (add them to "classes" in settings.json if they should have their own name):\n  ' + others.slice(0, 12).map(([k, v]) => `${k} x${v}`).join('\n  '));
if (extras) console.log(`extras matched for ${extras} members`);
const twins = Object.entries(members.reduce((a, m) => { (a[norm(m.name)] = a[norm(m.name)] || []).push(m); return a; }, {})).filter(([, v]) => v.length > 1);
if (twins.length) console.log(`Check: ${twins.length} names appear more than once (two people, or one person on two accounts?): ${twins.slice(0, 5).map(([k]) => k).join(', ')}`);
