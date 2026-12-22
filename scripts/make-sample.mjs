/* Writes made-up members to data/sample-*.csv so the kit can be tried before any real data goes in. Run: node scripts/make-sample.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, settings } from './lib.mjs';
const year = Number(settings().year);
let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const pick = (a) => a[Math.floor(rnd() * a.length)];
const FIRST = ['Alex', 'Priya', 'Tom', 'Hannah', 'Marcus', 'Sophie', 'Imran', 'Ellie', 'Josh', 'Naomi', 'Callum', 'Zara', 'Ben', 'Freya', 'Nico', 'Maya', 'Luke', 'Isla', 'Ravi', 'Chloe', 'Sean', 'Amara', 'Jack', 'Leah', 'Kofi', 'Erin', 'Dev', 'Molly', 'Ryan', 'Tess', 'Omar', 'Beth', 'Finn', 'Anya', 'Greg', 'Niamh', 'Theo', 'Carys', 'Will', 'Jade'];
const LAST = ['Sample', 'Example', 'Testcase', 'Demo', 'Placeholder'];
const CLASSES = [['Strength Class', 55], ['Conditioning Circuit', 25], ['PT Session', 12], ['Open Gym', 6], ['Mobility', 2]];
const COACHES = ['Sam Carter', 'Jo Lin', 'Riley Shaw'];
const SLOTS = [[0, '06:15'], [0, '18:30'], [1, '07:00'], [1, '19:30'], [2, '06:15'], [2, '18:30'], [3, '09:30'], [3, '19:30'], [4, '06:15'], [4, '17:30'], [5, '08:00'], [5, '09:00']];
const cls = () => { let r = rnd() * 100; for (const [n, w] of CLASSES) { if ((r -= w) < 0) return n; } return CLASSES[0][0]; };
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const sessions = ['member,email,date,time,minutes,class,coach'], members = ['member,email,joined'], extras = ['member,email,steps,step_days,steps_from,food_days,app_workouts,personal_bests,lifts'];
const today = Math.min(Date.now(), Date.UTC(year, 11, 20));
FIRST.forEach((f, i) => {
  const name = `${f} ${LAST[i % LAST.length]}`, email = `${f.toLowerCase()}${i}@example.com`;
  const perWeek = i === 0 ? 4 : i < 6 ? 3 : i < 26 ? 1 + rnd() * 2 : i < 36 ? .6 : .08;        // a few regulars, most in the middle, a few who barely came
  const start = i % 7 === 3 ? Date.UTC(year, 2 + Math.floor(rnd() * 6), 1) : Date.UTC(year, 0, 2);
  const mine = [pick(SLOTS), pick(SLOTS), pick(SLOTS)], coach = pick(COACHES);
  const awayFrom = Date.UTC(year, 6, 10 + Math.floor(rnd() * 20)), awayTo = awayFrom + 864e5 * (7 + Math.floor(rnd() * 14));
  for (let wk = start; wk < today; wk += 7 * 864e5) {
    const monday = wk - ((new Date(wk).getUTCDay() + 6) % 7) * 864e5;
    if (monday > awayFrom && monday < awayTo) continue;
    const n = Math.floor(perWeek) + (rnd() < perWeek % 1 ? 1 : 0);
    const used = new Set();
    for (let k = 0; k < n; k++) { const [dow, time] = rnd() < .75 ? mine[k % 3] : pick(SLOTS); const day = monday + dow * 864e5; if (day > today || day < start || used.has(dow)) continue; used.add(dow);
      sessions.push([name, email, iso(day), time, 60, cls(), rnd() < .7 ? coach : pick(COACHES)].join(',')); }
  }
  members.push([name, email, i % 7 === 3 ? iso(start) : `${year - 1 - (i % 5)}-0${1 + (i % 9)}-15`].join(','));
  if (i % 3 !== 2) { const days = 60 + Math.floor(rnd() * 290), avg = 5500 + Math.floor(rnd() * 7000);
    extras.push([name, email, days * avg, days, i % 6 === 1 ? 'June' : '', i % 2 ? 20 + Math.floor(rnd() * 250) : 0, i % 4 === 0 ? 10 + Math.floor(rnd() * 60) : 0, i % 5 === 0 ? 5 + Math.floor(rnd() * 40) : 0, i % 5 === 0 ? 3 + Math.floor(rnd() * 12) : 0].join(',')); }
});
const out = (n, rows) => fs.writeFileSync(path.join(ROOT, 'data', n), rows.join('\n') + '\n');
out('sample-sessions.csv', sessions); out('sample-members.csv', members); out('sample-extras.csv', extras);
console.log('sample rows:', sessions.length - 1, 'sessions,', members.length - 1, 'members,', extras.length - 1, 'with app numbers');
