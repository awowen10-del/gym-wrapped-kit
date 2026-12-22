/* Checks the sound start on a pretend iPhone that refuses sound until a tap (as real iPhones do after a swipe), and on Android.
   node scripts/test-sound.mjs [code] [--shots] */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, chromePath, firstCode, puppeteer as loadPuppeteer } from './lib.mjs';
import { start } from './serve.mjs';
const puppeteer = loadPuppeteer();
const args = process.argv.slice(2); const SHOTS = args.includes('--shots'); const code = args.find((a) => !a.startsWith('--')) || firstCode();
const OUT = process.env.SHOT_DIR || path.join(ROOT, 'private', 'test-shots', 'sound');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = await start(8792);
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: 'new' });
let bad = 0; const say = (ok, msg) => { console.log((ok ? '  ok   ' : '  BAD  ') + msg); if (!ok) bad++; };
async function run(name, ua, w, h, locked) {
  console.log(name + ` ${w}x${h}`);
  const page = await browser.newPage(); const cdp = await page.createCDPSession();
  await page.setUserAgent(ua); await page.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  if (locked) await page.evaluateOnNewDocument(() => {   // sound engine that stays shut until a tap is allowed
    const Real = window.AudioContext; window.__tapOK = false;
    window.AudioContext = class extends Real {
      constructor() { super(); this.__locked = true; }
      get state() { return this.__locked ? 'suspended' : super.state; }
      resume() { if (!window.__tapOK) return Promise.resolve(); this.__locked = false; const p = super.resume(); p.then(() => { if (this.onstatechange) this.onstatechange(); }); return p; }
    };
  });
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (y0, y1) => { const x = w / 2; await touch('touchStart', x, y0); for (let k = 1; k <= 8; k++) { await sleep(22); await touch('touchMove', x, y0 + (y1 - y0) * k / 8); } await touch('touchEnd'); };
  const tapEl = async (sel) => { const r = await page.evaluate((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); await touch('touchStart', r[0], r[1]); await sleep(40); await touch('touchEnd'); };
  const st = () => page.evaluate(() => { const m = document.getElementById('mute'), a = m.querySelector('.ask'); const r = m.getBoundingClientRect(), f = document.getElementById('film').getBoundingClientRect();
    const logo = document.querySelector('.title-on .logo, .film.title-on img[src*="logo"]'); const lr = logo ? logo.getBoundingClientRect() : null;
    return { need: m.classList.contains('need'), off: m.classList.contains('off'), askShown: getComputedStyle(a).display !== 'none', key: __bsw.key, inFilm: r.left >= f.left && r.right <= f.right + 1, hitsLogo: !!lr && r.left < lr.right && r.right > lr.left && r.top < lr.bottom && r.bottom > lr.top, left: Math.round(r.left), logoRight: lr && Math.round(lr.right) }; });
  let n = 0; const shot = async () => { if (SHOTS) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, `${name.replace(/\W+/g, '-')}-${w}-${n++}.png`) }); } };
  await page.goto(`http://localhost:8792/${code}`, { waitUntil: 'load' }); await sleep(3200);
  let s = await st(); await shot();
  if (locked) {
    say(s.need && s.askShown, 'title: "Tap for sound" is showing before anything is touched'); say(s.inFilm && !s.hitsLogo, `title: the prompt fits and clears the logo (prompt starts ${s.left}px, logo ends ${s.logoRight}px)`);
    await swipe(h * .7, h * .3); await sleep(1500); s = await st(); await shot();
    say(s.key === 'cold' && s.need, 'after a swipe up: film started, sound still shut, prompt still showing');
    await sleep(6500); await swipe(h * .7, h * .3); await sleep(2500); s = await st(); await shot();
    say(s.need && s.inFilm, `two scenes in (${s.key}): prompt still showing and inside the film`);
    await page.evaluate(() => { window.__tapOK = true; }); await tapEl('#mute'); await sleep(700); s = await st(); await shot();
    say(!s.need && !s.off && s.key === 'mix', 'tap on the prompt: sound is on, speaker shows on, the scene did not change');
    await tapEl('#mute'); await sleep(400); s = await st(); say(s.off && !s.need, 'tap the speaker again: sound off');
    await tapEl('#mute'); await sleep(400); s = await st(); say(!s.off && !s.need, 'and again: sound back on');
  } else {
    say(!s.need, 'title: no prompt'); await swipe(h * .7, h * .3); await sleep(1800); s = await st(); await shot();
    say(!s.need && !s.off, 'after a swipe up: sound started by itself, no prompt');
    await touch('touchStart', w / 2, h / 2); await sleep(900); await touch('touchEnd'); await sleep(500); s = await st(); say(!s.need, 'after press-and-hold: sound still running');
  }
  errs.forEach((e) => say(false, 'JS error: ' + e)); await page.close();
}
const IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const AN = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
await run('iPhone (sound shut until a tap)', IP, 393, 852, true);
await run('iPhone SE size (sound shut until a tap)', IP, 320, 568, true);
await run('Android', AN, 384, 854, false);
await browser.close(); srv.close(); console.log(bad ? `\n${bad} problem(s)` : '\nAll clear'); process.exit(bad ? 1 : 0);
