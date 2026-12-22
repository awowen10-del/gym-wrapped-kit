/* Renders site/c/<code>.png (1080x1920) for every member. node scripts/render.mjs [code ...] */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, chromePath, firstCode, puppeteer as loadPuppeteer } from './lib.mjs';
import { start } from './serve.mjs';
const puppeteer = loadPuppeteer();
const codes = process.argv.slice(2).length ? process.argv.slice(2)
  : fs.readdirSync(path.join(ROOT, 'site', 'w')).filter((f) => f !== 'gym.json').map((f) => f.replace('.json', ''));
const srv = await start(8788);
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
fs.mkdirSync(path.join(ROOT, 'site', 'c'), { recursive: true });
for (const c of codes) {
  await page.goto(`http://localhost:8788/card.html?c=${c}`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
  await page.screenshot({ path: path.join(ROOT, 'site', 'c', c + '.png') });
}
await browser.close(); srv.close();
console.log('rendered', codes.length);
