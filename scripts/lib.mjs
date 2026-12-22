import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const norm = (s) => String(s == null ? '' : s).trim().toLowerCase();
export const settings = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'settings.json'), 'utf8'));

/* A small CSV reader: handles quotes, commas inside quotes and Windows line ends. Returns [{header: value}] with lower-case headers. */
export function readCsv(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((c) => c.trim() !== '')) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some((c) => c.trim() !== '')) rows.push(row);
  if (!rows.length) return [];
  const head = rows[0].map((h) => norm(h).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}

/* The film tests and the share cards drive a real Chrome. Finds it on Mac, Windows or Linux. */
export function chromePath() {
  const tries = [process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe') : null,
    '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  const hit = tries.find((p) => fs.existsSync(p));
  if (!hit) throw new Error('Could not find Google Chrome. Install it, or set CHROME_PATH to where chrome is.');
  return hit;
}
export function puppeteer() {
  try { return createRequire(path.join(ROOT, 'package.json'))('puppeteer-core'); }
  catch (e) { throw new Error('Run "npm install" in the kit folder first (it adds the one tool the tests need).'); }
}

/* The first film that exists, for tests run without naming one */
export function firstCode() {
  const dir = path.join(ROOT, 'site', 'w');
  const f = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json') && x !== 'gym.json').sort()[0] : null;
  if (!f) throw new Error('No films built yet. Run: node scripts/import.mjs && node scripts/build.mjs');
  return f.replace('.json', '');
}
