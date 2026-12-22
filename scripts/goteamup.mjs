/* For gyms on TeamUp (goteamup.com). Reads every session each member ATTENDED this year and writes
   data/sessions.csv and data/members.csv, ready for import.mjs. It only reads. It never changes anything in TeamUp.

   Needs a file called .env in the kit folder with one line (see .env.example):
     TEAMUP_TOKEN=...        an M2M token, made in the TeamUp business dashboard
                             (TeamUp's help guide: "Creating a Machine-to-Machine (M2M) Token")
   Only for a business with more than one location, add:  TEAMUP_PROVIDER_ID=...

   Run:  node scripts/goteamup.mjs      then  node scripts/import.mjs && node scripts/build.mjs

   settings.json:  "timezone" is the gym's own time zone (TeamUp gives times in UTC).
                   "currentMembersOnly": true keeps only people whose TeamUp membership is live today. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, norm, settings, namesSummary, printNames } from './lib.mjs';

const envFile = path.join(ROOT, '.env');
const env = fs.existsSync(envFile) ? Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()])) : {};
if (!env.TEAMUP_TOKEN) { console.error('No TEAMUP_TOKEN. Copy .env.example to .env and put the TeamUp M2M token in it.'); process.exit(1); }

const S = settings(); const year = Number(S.year); const zone = S.timezone || 'Europe/London';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const API = 'https://goteamup.com/api/v2/';
let provider = env.TEAMUP_PROVIDER_ID || null, business = null;
async function tu(p) {                                          // kept well under TeamUp's 250 calls a minute
  for (let i = 0; i < 6; i++) {
    await sleep(260);
    let r;
    try { r = await fetch(p.startsWith('http') ? p : API + p, { headers: { Accept: 'application/json', Authorization: 'Bearer ' + env.TEAMUP_TOKEN, 'Teamup-Request-Mode': 'provider', ...(provider ? { 'Teamup-Provider-ID': String(provider) } : {}) } }); }
    catch { await sleep(2000 * (i + 1)); continue; }
    if (r.status === 401 || r.status === 403) { console.error(`TeamUp said no (${r.status}). Check the token in .env is an M2M token, copied whole, and still switched on.`); process.exit(1); }
    if (r.status === 429 || r.status >= 500) { await sleep(2000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(`TeamUp ${p.split('?')[0]} gave ${r.status}`);
    return r.json();
  }
  throw new Error('TeamUp kept refusing ' + p.split('?')[0]);
}
async function all(p) { const out = []; let url = p; while (url) { const j = await tu(url); out.push(...(j.results || [])); url = j.next || null; } return out; }

if (!provider) {
  const ps = (await tu('providers?page_size=10')).results || [];
  if (ps.length !== 1) { console.error(ps.length ? 'This token covers more than one location. Add TEAMUP_PROVIDER_ID=<the one you want> to .env. Locations: ' + ps.map((x) => `${x.id} ${x.name}`).join(', ') : 'TeamUp returned no business for this token.'); process.exit(1); }
  provider = ps[0].id; business = ps[0];
} else { try { business = await tu('providers/' + provider); } catch { business = null; } }
if (business) console.log('TeamUp business:', business.name);

/* the gym's own clock, from TeamUp's UTC time */
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const local = (iso) => { const p = Object.fromEntries(fmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; };
const cell = (v) => (/[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v == null ? '' : v));
const day = (t) => new Date(t).toISOString().slice(0, 10);

// 1. memberships: when each person first joined, and who is a member today
const cms = await all('customer_memberships?page_size=100&expand=customer&fields=customer.id,start_date,status');
const joined = {}, live = new Set(); const OVER = ['cancelled', 'completed', 'expired'];
for (const m of cms) { const id = String(m.customer && m.customer.id != null ? m.customer.id : m.customer);
  if (m.start_date && (!joined[id] || m.start_date < joined[id])) joined[id] = m.start_date;
  if (!OVER.includes(norm(m.status))) live.add(id); }
console.log('memberships read:', cms.length, '| people with a live membership today:', live.size);
const currentOnly = S.currentMembersOnly !== false;

// 2. every attended session this year, a month at a time
const people = {}; const rows = ['member_id,member,email,date,time,minutes,class,coach']; let dropped = 0;
const today = day(Date.now());
for (let mth = 0; mth < 12; mth++) {
  const a = day(Date.UTC(year, mth, 1) - (mth === 0 ? 864e5 : 0)), b = day(Date.UTC(year, mth + 1, 0) + (mth === 11 ? 864e5 : 0));   // a day spare each end of the year, for time zones
  if (a > today) break;
  const got = await all(`attendances?status=attended&event_starts_at_gte=${a}T00:00:00Z&event_starts_at_lte=${b}T23:59:59Z`
    + '&expand=customer,event,event.offering_type,event.instructors&fields=customer.id,customer.email,customer.first_name,customer.last_name,status,event.starts_at,event.ends_at,event.offering_type.name,event.instructors.name&page_size=100&sort=event_starts_at');
  let kept = 0;
  for (const r of got) {
    const c = r.customer || {}, e = r.event; if (r.status !== 'attended' || !e || !e.starts_at || c.id == null) continue;
    const id = String(c.id); if (currentOnly && !live.has(id)) { dropped++; continue; }
    const name = [c.first_name, c.last_name].filter(Boolean).join(' ').trim(); if (!name) continue;
    const t = local(e.starts_at); if (!t.date.startsWith(String(year))) continue;
    const mins = e.ends_at ? Math.max(10, Math.round((Date.parse(e.ends_at) - Date.parse(e.starts_at)) / 6e4)) : 60;
    people[id] = { name, email: norm(c.email) };
    rows.push(['tu' + id, name, norm(c.email), t.date, t.time, mins, (e.offering_type && e.offering_type.name) || '', (e.instructors && e.instructors[0] && e.instructors[0].name) || ''].map(cell).join(','));
    kept++;
  }
  console.log(`${year}-${String(mth + 1).padStart(2, '0')}: ${got.length} attended, ${kept} kept`);
}

fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data', 'sessions.csv'), rows.join('\n') + '\n');
fs.writeFileSync(path.join(ROOT, 'data', 'members.csv'), 'member_id,member,email,joined\n' + Object.entries(people).map(([id, p]) => ['tu' + id, p.name, p.email, joined[id] || ''].map(cell).join(',')).join('\n') + '\n');
console.log(`Wrote data/sessions.csv (${rows.length - 1} sessions, ${Object.keys(people).length} people) and data/members.csv.`);
if (currentOnly && dropped) console.log(`${dropped} sessions left out: the person has no live TeamUp membership today. To include everyone who trained this year, set "currentMembersOnly": false in settings.json.`);
/* what TeamUp says about the gym itself, so the owner can be asked "is this right?" instead of typing it all */
const sum = namesSummary();
fs.writeFileSync(path.join(ROOT, 'data', 'teamup.json'), JSON.stringify({ gym: business ? business.name : null, logoUrl: business && business.logo ? business.logo.url || null : null, country: business ? business.country || null : null,
  classes: sum ? sum.classes : [], coaches: sum ? sum.coaches : [] }, null, 1));
printNames(sum);
console.log('\nSaved data/teamup.json (gym name, logo address, class and coach names). Suggest settings from it, then: node scripts/import.mjs');
