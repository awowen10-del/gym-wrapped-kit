/* Plays the whole film on a set of phone sizes with real touch swipes and reports anything that breaks.
   node scripts/test-phones.mjs [code ...] [--slow] [--shots]     (uses Chrome's engine: Android Chrome, Samsung Internet and in-app browsers) */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, chromePath, firstCode, puppeteer as loadPuppeteer } from './lib.mjs';
import { start } from './serve.mjs';
const puppeteer = loadPuppeteer();
const args = process.argv.slice(2);
const SLOW = args.includes('--slow'), SHOTS = args.includes('--shots'), FORCE_LITE = args.includes('--lite');
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7);
const codes = args.filter((a) => !a.startsWith('--')); if (!codes.length) codes.push(firstCode());
const OUT = process.env.SHOT_DIR || path.join(ROOT, 'private', 'test-shots');
const PHONES = [
  ['Old small Android 320x568', 320, 568, 2],
  ['Galaxy A / S (address bar showing) 360x640', 360, 640, 3],
  ['Galaxy S 360x740', 360, 740, 3],
  ['Galaxy A54 384x854', 384, 854, 2.8125],
  ['Pixel 8 412x915', 412, 915, 2.625],
  ['Galaxy S Ultra 480x1040', 480, 1040, 3],
  ['Galaxy Fold cover 344x882', 344, 882, 3],
  ['iPhone SE size 375x667', 375, 667, 2],
  ['iPhone 15 size 393x852', 393, 852, 3],
  ['Tablet 800x1280', 800, 1280, 2],
].filter((p) => !only || p[0].toLowerCase().includes(only.toLowerCase()));
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = await start(8789);
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: 'new', args: ['--autoplay-policy=user-gesture-required'] });
let bad = 0;
for (const code of codes) for (const [name, w, h, dpr] of PHONES) {
  const page = await browser.newPage(); const cdp = await page.createCDPSession();
  await page.setUserAgent(UA); await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
  if (SLOW) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const problems = [];
  page.on('pageerror', (e) => problems.push('JS error: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/vibrate|favicon|status of 404/.test(m.text())) problems.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure().errorText)) problems.push('failed to load ' + r.url()); });
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) problems.push(r.status() + ' ' + r.url()); });
  await page.evaluateOnNewDocument(() => { window.__f = []; let l = performance.now(); const t = (n) => { window.__f.push(n - l); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t);
    window.__vib = 0; const v = navigator.vibrate && navigator.vibrate.bind(navigator); if (v) navigator.vibrate = (p) => { window.__vib++; return true; }; });
  if (FORCE_LITE) await page.evaluateOnNewDocument(() => { Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 }); });
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (y0, y1, x = w / 2) => { await touch('touchStart', x, y0); for (let k = 1; k <= 6; k++) { await sleep(16); await touch('touchMove', x, y0 + (y1 - y0) * k / 6); } await touch('touchEnd'); };
  const tap = async (x, y) => { await touch('touchStart', x, y); await sleep(40); await touch('touchEnd'); };
  const st = () => page.evaluate(() => ({ i: __bsw.i, key: __bsw.key, clock: __bsw.clock, paused: __bsw.paused, next: document.getElementById('film').classList.contains('can-next') }));
  const waitScene = async (i, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await st()).i === i) return true; await sleep(60); } return false; };
  const waitDone = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await st()).next) return true; await sleep(100); } return false; };
  /* nothing that should be readable may hang off the screen or sit under the phone's edges */
  const layout = (key) => page.evaluate((key) => {
    const film = document.getElementById('film').getBoundingClientRect(), out = [], front = __bsw.front;
    const vis = (e) => { for (let x = e; x && x !== front.parentNode; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < .05) return false; } return true; };
    front.querySelectorAll('.disp, .line, .sub, .kick, .btn, .hint, .tag, .presents, .clock, .axis, .ahead, .youtag, .dotcap, .cardwrap, .stop span, .n, .k, .board, .cal, .weeks, .dots, .yrs, .tally').forEach((e) => {
      if (e.closest('.roll') || e.closest('.ticker') || !vis(e)) return; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
      const what = (e.className || e.tagName) + ' "' + (e.textContent || '').trim().slice(0, 24) + '"';
      if (r.left < film.left - 1.5 || r.right > film.right + 1.5) out.push(`${key}: ${what} runs off the side (${Math.round(r.left - film.left)}..${Math.round(r.right - film.left)} of ${Math.round(film.width)})`);
      if (r.top < film.top - 1.5 || r.bottom > film.bottom + 1.5) out.push(`${key}: ${what} runs off the top or bottom (${Math.round(r.top - film.top)}..${Math.round(r.bottom - film.top)} of ${Math.round(film.height)})`);
    });
    front.querySelectorAll('canvas.fx').forEach((c) => { const r = c.getBoundingClientRect(); if (Math.abs(r.width - film.width) > 2 || Math.abs(r.height - film.height) > 2) out.push(`${key}: effects canvas is ${Math.round(r.width)}x${Math.round(r.height)}, screen is ${Math.round(film.width)}x${Math.round(film.height)}`); });
    /* stacked text blocks in the same column must not sit on top of each other */
    const blocks = [...front.querySelectorAll('.pad > *, .foot > *, .fin > *')].filter((e) => vis(e) && !e.matches('.cal, .route, .foot, .fin, .duo, .stack')).map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.height > 4);
    for (let a = 0; a < blocks.length; a++) for (let b = a + 1; b < blocks.length; b++) { const [ea, ra] = blocks[a], [eb, rb] = blocks[b]; if (ea.contains(eb) || eb.contains(ea)) continue;
      const ov = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top), ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      if (ov > Math.min(ra.height, rb.height) * .45 && ox > 20) out.push(`${key}: "${ea.textContent.trim().slice(0, 18)}" overlaps "${eb.textContent.trim().slice(0, 18)}" by ${Math.round(ov)}px`); }
    return out; }, key);
  const fps = async () => page.evaluate(() => { const f = window.__f.splice(0); if (f.length < 5) return null; f.sort((a, b) => a - b); return { avg: Math.round(1000 / (f.reduce((a, b) => a + b, 0) / f.length)), worst: Math.round(f[Math.floor(f.length * .95)]) }; });
  const log = [];
  try {
    await page.goto(`http://localhost:8789/${code}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__bsw && __bsw.i === 0, { timeout: 15000 });
    await sleep(SLOW ? 5000 : 3200);
    const keys = await page.evaluate(() => __bsw.keys);
    problems.push(...await layout('title'));
    if (SHOTS) { fs.mkdirSync(path.join(OUT, name.replace(/[^a-z0-9]+/gi, '-')), { recursive: true }); await page.screenshot({ path: path.join(OUT, name.replace(/[^a-z0-9]+/gi, '-'), '00-title.png') }); }
    await fps();
    /* a small sloppy swipe must not move on; a real swipe must */
    await swipe(h * .6, h * .6 - 12); await sleep(300); if ((await st()).i !== 0) problems.push('title: a 12px nudge moved to the next scene');
    await swipe(h * .72, h * .3);
    if (!await waitScene(1)) problems.push('title: swipe up did not start the film');
    const fs1 = await page.evaluate(() => !!document.fullscreenElement);
    if (!await waitScene(2, 12000)) problems.push('cold open did not move on by itself');
    for (let k = 2; k < keys.length; k++) {
      const key = keys[k]; const s0 = await st(); if (s0.i !== k) { problems.push(`${key}: expected scene ${k}, on ${s0.i} (${s0.key})`); break; }
      if (key === 'poster') { await sleep(SLOW ? 4500 : 2600); }
      else if (!await waitDone(key === 'credits' ? 30000 : (SLOW ? 40000 : 16000))) problems.push(`${key}: never finished playing (stuck at ${(await st()).clock | 0}ms)`);
      const f = await fps(); log.push(`${key} ${f ? f.avg + 'fps' : ''}${f && f.worst > 90 ? ' (worst frame ' + f.worst + 'ms)' : ''}`);
      problems.push(...await layout(key));
      if (SHOTS) await page.screenshot({ path: path.join(OUT, name.replace(/[^a-z0-9]+/gi, '-'), String(k).padStart(2, '0') + '-' + key + '.png') });
      if (k === 3) {   // gestures, tested once: back, forward by tap, press-and-hold pause
        await swipe(h * .3, h * .72); if (!await waitScene(2)) problems.push('swipe down did not go back');
        await sleep(900); await tap(w * .85, h * .5); if (!await waitScene(3)) problems.push('tap on the right did not go forward');
        await sleep(900); await tap(w * .1, h * .5); if (!await waitScene(2)) problems.push('tap on the left did not go back');
        await sleep(900); await swipe(h * .72, h * .3); if (!await waitScene(3)) problems.push('second swipe up did not go forward');
        await sleep(700); await touch('touchStart', w / 2, h / 2); await sleep(500); const a = await st(); await sleep(500); const b = await st(); await touch('touchEnd');
        if (!a.paused || Math.abs(b.clock - a.clock) > 5) problems.push('press and hold did not pause the film');
        await sleep(300); if ((await st()).paused) problems.push('letting go did not carry on'); if ((await st()).i !== 3) problems.push('press and hold changed scene');
        await waitDone(16000);
      }
      if (k < keys.length - 1) { await swipe(h * .72, h * .3); if (!await waitScene(k + 1)) { problems.push(`${key}: swipe up did not move on`); break; } }
    }
    const last = await st(); if (last.key !== 'poster') problems.push('never reached the share poster (ended on ' + last.key + ')');
    else {
      const ok = await page.evaluate(() => { const im = document.querySelector('#card'); return im && im.complete && im.naturalWidth > 0; }); if (!ok) problems.push('poster image did not load');
      await swipe(h * .72, h * .3); await sleep(500); if ((await st()).key !== 'poster') problems.push('swiping up on the poster left it');
      const b = await page.$('#again'); const bb = await b.boundingBox(); await tap(bb.x + bb.width / 2, bb.y + bb.height / 2); if (!await waitScene(0)) problems.push('"Watch again" did not go back to the start');
    }
    const vibs = await page.evaluate(() => window.__vib);
    const lite = await page.evaluate(() => __bsw.lite);
    console.log(`${problems.length ? '✗' : '✓'} ${name} · ${code}${SLOW ? ' · slow phone' : ''} · full screen ${fs1 ? 'on' : 'off'} · ${vibs} buzzes${lite ? ' · went lite' : ''}\n    ${log.join(' · ')}`);
  } catch (e) { problems.push('test crashed: ' + e.message); console.log(`✗ ${name} · ${code}`); }
  [...new Set(problems)].forEach((p) => console.log('    - ' + p)); bad += problems.length;
  await page.close();
}
await browser.close(); srv.close();
console.log(bad ? `\n${bad} problem(s)` : '\nAll clear'); process.exit(bad ? 1 : 0);
