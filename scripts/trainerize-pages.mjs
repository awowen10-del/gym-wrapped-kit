/* OPTIONAL. Second half of the "read it in the browser" route for ABC Trainerize (see scripts/trainerize-pages.js and step 7 of the skill).
   Turns what was read from the owner's own Trainerize pages into data/extras.csv, so steps and food logging appear in members' films.
   Needs, in the private folder:
     private/tz-clients.txt   one line per client:  id|Full Name
     private/tz-steps.txt     one line per client:  id|steps|days|firstDateOnGraph|bestDay      or  id|none
     private/tz-food.txt      one line per client:  id|days|Jan,Feb,...,Dec|ok
   Run: node scripts/trainerize-pages.mjs      then: node scripts/import.mjs && node scripts/build.mjs

   - Members are matched to their booking-system record by exact full name (import.mjs does that). Anyone not matched just doesn't get these scenes.
   - If data/extras.csv already exists (from the Trainerize API script), its personal bests and app workouts are kept and only steps and food are replaced.
   - Lines that didn't read cleanly (TIMEOUT, SKIPPED, NOARROW, ERR, SIGNEDOUT) are listed and left out. Read those clients again.
   - Personal bests for the year can't be read this way: the web app only shows lifetime totals. They need the API. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, norm, settings, readCsv } from './lib.mjs';

const P = (f) => path.join(ROOT, 'private', f);
const lines = (f) => (fs.existsSync(P(f)) ? fs.readFileSync(P(f), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : []);
const year = settings.year || new Date().getFullYear();
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const clients = new Map(lines('tz-clients.txt').map((l) => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1).trim()]; }).filter(([id, n]) => /^\d+$/.test(id) && n));
if (!clients.size) { console.error('private/tz-clients.txt is missing or empty. It needs one line per client: id|Full Name'); process.exit(1); }

const bad = [], steps = new Map(), food = new Map();
for (const l of lines('tz-steps.txt')) { const p = l.split('|');
  if (p[1] === 'none') { steps.set(p[0], null); continue; }
  if (p.length < 4 || !/^\d+$/.test(p[1]) || !/^\d+$/.test(p[2])) { bad.push('steps  ' + l); continue; }
  steps.set(p[0], { steps: +p[1], days: +p[2], first: p[3] }); }
for (const l of lines('tz-food.txt')) { const p = l.split('|');
  if (p.length < 4 || p[3] !== 'ok' || !/^\d+$/.test(p[1])) { bad.push('food   ' + l); continue; }
  food.set(p[0], +p[1]); }

/* keep anything already in extras.csv (personal bests and app workouts from the API script) */
const COLS = ['member', 'email', 'steps', 'step_days', 'steps_from', 'food_days', 'app_workouts', 'personal_bests', 'lifts'];
const file = path.join(ROOT, 'data', 'extras.csv');
const rows = new Map();
if (fs.existsSync(file)) for (const r of readCsv(file)) if (r.member) rows.set(norm(r.member), Object.fromEntries(COLS.map((c) => [c, r[c] || ''])));

/* The 1-year graph starts 12 months before the day it was read. Read in December, it covers the whole year.
   Read later (say 20 January), it has lost the first weeks of January, so the film says "since January" to stay honest.
   The earliest date on anyone's graph tells us where the graphs started. */
const viewStart = [...steps.values()].filter((s) => s && /^\d{4}-\d{2}-\d{2}$/.test(s.first)).map((s) => s.first).sort()[0] || '';
const stepsFrom = viewStart > `${year}-01-07` ? MONTHS[+viewStart.slice(5, 7) - 1] : '';
if (stepsFrom) console.log(`The step graphs only go back to ${viewStart}, so films will say "since ${stepsFrom}".`);

let withSteps = 0, withFood = 0, twice = 0; const seen = new Set();
for (const [id, name] of clients) {
  const k = norm(name); if (seen.has(k)) { twice++; continue; } seen.add(k);   /* two clients with the same name: skip the second, never guess */
  const row = rows.get(k) || Object.fromEntries(COLS.map((c) => [c, c === 'member' ? name : '']));
  if (steps.has(id)) { const s = steps.get(id);
    if (s && s.days > 0) { withSteps++; row.steps = s.steps; row.step_days = s.days;
      row.steps_from = stepsFrom; }
    else { row.steps = ''; row.step_days = ''; row.steps_from = ''; } }
  if (food.has(id)) { const d = food.get(id); if (d > 0) withFood++; row.food_days = d || ''; }
  rows.set(k, row);
}
const cell = (v) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, [COLS.join(','), ...[...rows.values()].map((r) => COLS.map((c) => cell(r[c])).join(','))].join('\n') + '\n');

const noSteps = [...clients.keys()].filter((id) => !steps.has(id)).length, noFood = [...clients.keys()].filter((id) => !food.has(id)).length;
console.log(`${clients.size} clients on the list. Steps for ${withSteps}, food logging for ${withFood}. Wrote data/extras.csv.`);
if (twice) console.log(`${twice} left out because another client has the same name.`);
if (noSteps || noFood) console.log(`Not read yet: steps for ${noSteps} clients, food for ${noFood}.`);
if (bad.length) { console.log(`\n${bad.length} lines didn't read cleanly. Read these clients again:`); for (const b of bad.slice(0, 40)) console.log('  ' + b); }
console.log('\nNext: node scripts/import.mjs && node scripts/build.mjs');
