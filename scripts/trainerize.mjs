/* OPTIONAL. Only for gyms on ABC Trainerize whose plan includes the API.
   Fills data/extras.csv with each member's steps, food-logging days, app workouts and personal bests, so those scenes appear in their film.
   Needs a file called .env in the kit folder with two lines (see .env.example):
     TRAINERIZE_GROUP_ID=...
     TRAINERIZE_API_TOKEN=...
   Run AFTER import.mjs:   node scripts/trainerize.mjs      then run import.mjs and build.mjs again.

   Good to know:
   - Trainerize's API only gives the last 180 days of steps, food and workouts. The film says "since <month>" so the number is honest.
   - Personal bests come from a different feed that covers the whole year.
   - Members are matched by email first, then by exact full name. Anyone not matched just doesn't get these scenes.
   - It only reads. It never changes anything in Trainerize. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, norm, settings } from './lib.mjs';

const envFile = path.join(ROOT, '.env');
if (!fs.existsSync(envFile)) { console.error('No .env file. Copy .env.example to .env and put the Trainerize group ID and API token in it.'); process.exit(1); }
const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
if (!env.TRAINERIZE_GROUP_ID || !env.TRAINERIZE_API_TOKEN) { console.error('.env needs TRAINERIZE_GROUP_ID and TRAINERIZE_API_TOKEN.'); process.exit(1); }
const AUTH = 'Basic ' + Buffer.from(`${env.TRAINERIZE_GROUP_ID}:${env.TRAINERIZE_API_TOKEN}`).toString('base64');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tz(method, body) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch('https://api.trainerize.com/v03/' + method, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: AUTH }, body: JSON.stringify(body) });
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Trainerize said no (' + r.status + '). Check the group ID and API token, and that the plan includes API access.'), { fatal: true });
      if (r.status === 429 || r.status >= 500) { await sleep(2000 * (i + 1)); continue; }
      return await r.json();
    } catch (e) { if (e.fatal) throw e; await sleep(1500); }
  }
  return null;
}

const year = Number(settings().year);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (t) => new Date(t).toISOString().slice(0, 10);
const to = day(Math.min(Date.now(), Date.UTC(year, 11, 31)));
const from = day(Math.max(Date.UTC(year, 0, 1), Date.parse(to) - 179 * 864e5));        // 180 days is the furthest back the API goes
const stepsFrom = from > `${year}-01-01` ? MONTHS[Number(from.slice(5, 7)) - 1] : '';
const LIFT = ['strength', 'endurance', 'timedLongerBetter'];

const membersFile = path.join(ROOT, 'private', 'members.json');
if (!fs.existsSync(membersFile)) { console.error('Run node scripts/import.mjs first.'); process.exit(1); }
const { members } = JSON.parse(fs.readFileSync(membersFile, 'utf8'));
console.log(`Reading Trainerize for ${members.length} members, ${from} to ${to}. About a second each.`);

const rows = ['member,email,steps,step_days,steps_from,food_days,app_workouts,personal_bests,lifts']; let matched = 0;
const cell = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v == null ? '' : v));
for (const m of members) {
  let u = null;
  if (m.email) { const f = await tz('user/find', { searchTerm: norm(m.email), view: 'allClient', start: 0, count: 5 }); u = ((f && f.users) || []).find((x) => norm(x.email) === norm(m.email)); }
  if (!u && m.name) { const f = await tz('user/find', { searchTerm: m.name, view: 'allClient', start: 0, count: 10 });
    const hits = ((f && f.users) || []).filter((x) => norm([x.firstName, x.lastName].join(' ')) === norm(m.name)); u = hits.length === 1 ? hits[0] : null; }       // two people with one name: skip, don't guess
  if (!u) continue;
  matched++;
  const [st, nut, cal] = await Promise.all([
    tz('healthData/getList', { userID: u.id, type: 'step', startDate: from, endDate: to }),
    tz('dailyNutrition/getList', { userID: u.id, startDate: from, endDate: to }),
    tz('calendar/getList', { userID: u.id, startDate: from, endDate: to, unitWeight: 'kg', unitDistance: 'km' })]);
  const stepRows = ((st && st.healthData) || []).filter((x) => x.data && x.data.steps > 0);
  const items = ((cal && cal.calendar) || []).flatMap((d) => d.items || []);
  const acc = []; let start = 0;
  for (let p = 0; p < 80; p++) { const r = await tz('accomplishment/getList', { userID: u.id, start, count: 50 }); const a = (r && r.accomplishments) || []; acc.push(...a); if (a.length < 50) break; start += 50; await sleep(90); }
  const pbs = acc.filter((x) => x.type === 'brokenRecords' && String(x.itemDate || '').startsWith(String(year)) && x.data && LIFT.includes(x.data.recordType));
  rows.push([m.name, m.email || '', stepRows.reduce((a, x) => a + x.data.steps, 0), stepRows.length, stepRows.length ? stepsFrom : '',
    ((nut && nut.nutrition) || []).filter((d) => Number(d.calories) > 0).length,
    items.filter((i) => /^workout/.test(i.type) && i.status === 'tracked').length,
    new Set(pbs.map((x) => x.data.exerciseID + '|' + x.itemDate)).size, new Set(pbs.map((x) => x.data.exerciseID)).size].map(cell).join(','));
  await sleep(120);
}
fs.writeFileSync(path.join(ROOT, 'data', 'extras.csv'), rows.join('\n') + '\n');
console.log(`Matched ${matched} of ${members.length} members on Trainerize. Wrote data/extras.csv. Now run: node scripts/import.mjs && node scripts/build.mjs`);
