/* Reproduces a "press, pause, then drag" swipe and checks the scene is really on screen afterwards.
   node scripts/test-slow-swipe.mjs [code] [--shots] */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, chromePath, firstCode, puppeteer as loadPuppeteer } from './lib.mjs';
import { start } from './serve.mjs';
const puppeteer = loadPuppeteer();
const args = process.argv.slice(2); const SHOTS = args.includes('--shots'); const code = args.find((a) => !a.startsWith('--')) || firstCode();
const page_ = args.find((a) => a.startsWith('--page=')); const PAGE = page_ ? page_.slice(7) : '';
const OUT = process.env.SHOT_DIR || path.join(ROOT, 'private', 'test-shots', 'slow-swipe');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = await start(8790);
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: 'new' });
const page = await browser.newPage(); const cdp = await page.createCDPSession();
const w = 384, h = 832;
await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36');
await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
/* press, hold still for `still` ms, then drag */
const swipe = async (y0, y1, still = 0) => { const x = w / 2; await touch('touchStart', x, y0); if (still) await sleep(still); for (let k = 1; k <= 8; k++) { await sleep(22); await touch('touchMove', x, y0 + (y1 - y0) * k / 8); } await touch('touchEnd'); };
/* where is the scene that should be showing, really? */
const look = () => page.evaluate(() => {
  const film = document.getElementById('film').getBoundingClientRect(); const ls = [...document.querySelectorAll('#film > .scene')];
  const d = (l) => { const r = l.getBoundingClientRect(), c = getComputedStyle(l); return { top: Math.round(r.top - film.top), z: c.zIndex, filter: c.filter, opacity: c.opacity, kids: l.children.length, anims: l.getAnimations().map((a) => a.playState + a.effect.getComputedTiming().fill).join(',') }; };
  const front = window.__bsw.front;
  const hid = [...front.querySelectorAll('.kick, .disp, .line')].filter((e) => +getComputedStyle(e).opacity < .05).length;
  /* is the scene the thing actually on top in the middle of the screen? */
  const hit = document.elementsFromPoint(film.left + film.width / 2, film.top + film.height / 2).find((e) => e.closest('.scene'));
  return { sc: document.getElementById('sc').textContent, n: ls.length, front: d(front), onTop: !!hit && hit.closest('.scene') === front, hiddenText: hid, leftover: ls.filter((l) => l !== front).map(d) }; });
let bad = 0; const say = (ok, msg) => { console.log((ok ? '  ok   ' : '  BAD  ') + msg); if (!ok) bad++; };
const check = async (label, n) => {
  await sleep(1500); const s = await look(); const f = s.front;
  const ok = s.n === 1 && s.onTop && Math.abs(f.top) <= 12 && f.filter === 'none' && f.opacity === '1' && !/forwards|both|finished|paused/.test(f.anims);   // a short camera shake may be running; nothing may be stuck
  say(ok, `${label} → ${s.sc}: ${s.n} scene on the page, top=${f.top}px filter=${f.filter} opacity=${f.opacity} leftover animations="${f.anims}"${s.leftover.length ? ' LEFTOVER ' + JSON.stringify(s.leftover) : ''}`);
  if (SHOTS) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, String(n).padStart(2, '0') + '.png') }); }
};
await page.goto(`http://localhost:8790/${PAGE || code}${PAGE ? '?c=' + code : ''}`, { waitUntil: 'load' });
await sleep(3500);
await swipe(h * .7, h * .3); await sleep(1200);            // title -> cold
await sleep(5200);                                          // cold moves on by itself
let n = 0;
await check('after the cold open', n++);
await swipe(h * .7, h * .3, 320); await check('slow-press swipe up', n++);
await swipe(h * .7, h * .3, 320); await check('slow-press swipe up', n++);
await swipe(h * .3, h * .7, 320); await check('slow-press swipe DOWN', n++);
await swipe(h * .7, h * .3, 320); await check('slow-press swipe up', n++);
await swipe(h * .7, h * .3, 320); await check('slow-press swipe up', n++);
await swipe(h * .7, h * .3, 320); await check('slow-press swipe up (wipe)', n++);
await swipe(h * .7, h * .3, 0); await check('fast swipe up', n++);
await swipe(h * .7, h * .3, 320); await check('slow-press swipe up', n++);
/* press and hold with no drag, let go: must not change or hide anything */
await touch('touchStart', w / 2, h / 2); await sleep(900); await touch('touchEnd'); await check('press, hold, let go', n++);
/* give the scene time to finish: some scenes bring their last line in after 4 or 5 seconds */
let hid = 9; for (let k = 0; k < 20 && hid; k++) { hid = (await look()).hiddenText; if (hid) await sleep(500); }
say(hid === 0, `text still showing after press-and-hold (${hid} hidden)`);
errs.forEach((e) => say(false, 'JS error: ' + e));
await browser.close(); srv.close(); console.log(bad ? `\n${bad} problem(s)` : '\nAll clear'); process.exit(bad ? 1 : 0);
