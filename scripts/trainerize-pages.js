/* OPTIONAL. For gyms on ABC Trainerize WITHOUT API access (or who want steps and food for the whole year, which the API can't give).
   This file is NOT run by Node. Claude runs it INSIDE the Trainerize web app, in a browser where the owner has signed in themselves.
   It only looks at pages the owner can already see: the Clients list, and each client's Progress > Steps and Progress > Nutrition graphs.
   It never changes anything, never sends anything anywhere, and never talks to Trainerize's API itself. The page loads its own graph; this reads the graph.

   How Claude uses it (the full routine is in the skill, step 7):
   1. Owner signs in to Trainerize in the browser. Open the Clients page with every coaching client showing (clear the trainer filter).
   2. Run this whole file in that page once. It adds window.__gw.
   3. __gw.clients()                 -> ["id|Full Name", ...]   save to private/tz-clients.txt
   4. __gw.steps(ids, year)          -> starts in the background. Poll __gw.state('steps'). Lines: "id|steps|days|firstDateOnGraph|bestDay" or "id|none"
   5. __gw.food(ids, year)           -> same, poll __gw.state('food').  Lines: "id|days|Jan,Feb,...,Dec|ok"
   6. Save the lines to private/tz-steps.txt and private/tz-food.txt, then: node scripts/trainerize-pages.mjs

   Lines ending TIMEOUT, SKIPPED, NOARROW or ERR mean that client wasn't read properly: run those ids again. SIGNEDOUT means the owner needs to sign in again.
   Go gently: the default is 3 clients at a time for steps and 2 for food. Don't raise it.
   Worked on Trainerize's web app in December 2026. If Trainerize changes its pages, this will stop working and return TIMEOUT for everyone. */
window.__gw = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const out = { steps: [], food: [] }, done = { steps: true, food: true }, total = { steps: 0, food: 0 };
  const frame = () => { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:800px;border:0'; document.body.appendChild(f); return f; };

  /* every client row showing on the Clients page. Scroll to the bottom first if the list loads more as you scroll. */
  const clients = () => [...document.querySelectorAll('.trGrid-item[data-id]')].map((r) => { const a = r.querySelector('.clientGrid-static-username a'); return r.getAttribute('data-id') + '|' + (a ? a.textContent.trim().replace(/\s+/g, ' ') : ''); });

  /* Progress > Steps on the 1-year view. One graph holds a point per day. */
  const steps = (ids, year, conc) => { out.steps = []; done.steps = false; total.steps = ids.length; const q = ids.slice(); const a = year + '-01-01', b = year + '-12-31';
    const summarize = (id, data) => { const all = data.filter((p) => p && p.x).map((p) => [String(p.x).slice(0, 10), Math.round(p.y || 0)]);
      const pts = all.filter(([d, y]) => y > 0 && d >= a && d <= b); const best = pts.reduce((m, p) => (!m || p[1] > m[1] ? p : m), null);
      return [id, pts.reduce((s, p) => s + p[1], 0), pts.length, all.map(([d]) => d).sort()[0] || '-', best ? best[0] + '=' + best[1] : '-'].join('|'); };
    const worker = async () => { const f = frame();
      while (q.length) { const id = q.shift(); f.src = '/app/client/' + id + '/progress/steps?duration=12'; const t0 = Date.now(); let res = null, lastN = -1, stable = 0; await sleep(1200);
        while (Date.now() - t0 < 25000 && !res) { try { const w = f.contentWindow, d = f.contentDocument;
            if (w && d && d.body && w.location.pathname.includes('/' + id + '/')) { const c = d.querySelector('canvas.chartjs-render-monitor');
              const ch = c && w.Chart && Object.values(w.Chart.instances).find((x) => x.canvas === c || (x.chart && x.chart.canvas === c));
              const ds = ch && (ch.data || ch.config.data).datasets.find((s) => /Steps/i.test(s.label));
              if (ds) { if (ds.data.length === lastN) stable++; else { stable = 0; lastN = ds.data.length; } if ((ds.data.length >= 360 && stable >= 1) || (stable >= 6 && Date.now() - t0 > 3500)) res = summarize(id, ds.data); }
              else if (Date.now() - t0 > 11000 && /No Data Added/i.test(d.body.innerText)) res = id + '|none';   /* the page says "No data" for a few seconds before a graph loads, so wait */
              else if (d.querySelector('input[type=password]')) res = id + '|SIGNEDOUT'; } } catch (e) { if (Date.now() - t0 > 20000) res = id + '|ERR ' + String(e).slice(0, 60); }
          if (!res) await sleep(300); }
        out.steps.push(res || id + '|TIMEOUT'); }
      f.remove(); };
    Promise.all(Array.from({ length: Math.min(conc || 3, 4) }, worker)).then(() => { done.steps = true; }); return 'started ' + ids.length; };

  /* Progress > Nutrition graph (calories). It shows one month at a time, so this steps back a month at a time to January and counts the days with food logged. */
  const food = (ids, year, conc) => { out.food = []; done.food = false; total.food = ids.length; const q = ids.slice();
    const worker = async () => { while (q.length) { const id = q.shift(); const f = frame(); f.src = '/app/client/' + id + '/progress/caloriesintake'; let prevArr = null, flag = ''; const months = Array(12).fill(0);
        const state = () => { try { const w = f.contentWindow, d = f.contentDocument; if (!w || !d || !d.body || !w.location.pathname.includes('/' + id + '/')) return { k: 'load' };
            const lab = ((d.querySelector('.currentDate p') || {}).textContent || '').trim(); const cs = w.Chart ? Object.values(w.Chart.instances) : [];
            const s = cs.map((c) => (c.data || c.config.data).datasets.find((x) => x.label === 'Calories')).find(Boolean);
            if (s) return { k: 'chart', lab, arr: s.data }; if (/no meals logged in this time period/i.test(d.body.innerText)) return { k: 'none', lab };
            if (d.querySelector('input[type=password]')) return { k: 'out', lab }; return { k: 'load', lab }; } catch (e) { return { k: 'load' }; } };
        const click = () => { try { const a = f.contentDocument.querySelector('.currentDate svg[name="outline/backArrow"]'); if (!a || a.classList.contains('disabled')) return false; a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: f.contentWindow })); return true; } catch (e) { return false; } };
        const parse = (lab) => { const m = /^([A-Z][a-z]{2})[a-z]* (\d{4})$/.exec(lab || ''); return m && MON.indexOf(m[1]) >= 0 ? [MON.indexOf(m[1]), +m[2]] : null; };
        /* wait until the graph for the month we want has really loaded. want = null on the first load (take whatever month the page opens on). */
        const settle = async (want, prev) => { const first = !want; const t0 = Date.now(); let sawLoad = false, tLab = 0, tClick = Date.now(), clicks = 1;
          while (Date.now() - t0 < (first ? 35000 : 15000)) { await sleep(100); const s = state(); if (s.k === 'out') { flag = 'SIGNEDOUT'; return null; }
            if (first && !want) { if (parse(s.lab)) want = s.lab; else continue; }
            if (s.lab !== want) { if (!first && s.lab === prev && Date.now() - tClick > 2500 && clicks < 4) { click(); tClick = Date.now(); clicks++; } else if (!first && s.lab && s.lab !== prev) { flag = 'SKIPPED@' + want + ':' + s.lab; return null; } continue; }
            if (!tLab) tLab = Date.now();
            if (s.k === 'load') { sawLoad = true; continue; }
            const [mi, y] = parse(want); const dim = new Date(y, mi + 1, 0).getDate();
            if (s.k === 'chart' && s.arr !== prevArr && s.arr.length === dim) return s;
            if (s.k === 'none' && (first ? Date.now() - tLab > 4000 : (sawLoad || Date.now() - tLab > 1500))) return s; }
          flag = 'TIMEOUT@' + (want || 'first') + ':' + state().k; return null; };
        let cur = await settle(null, null);
        while (cur) { const [mi, y] = parse(cur.lab); if (y < year) break;
          if (cur.k === 'chart') { prevArr = cur.arr; if (y === year) months[mi] = cur.arr.filter((x) => (x && x.y != null ? x.y : x) > 0).length; }
          if (y === year && mi === 0) break;
          const want = MON[(mi + 11) % 12] + ' ' + (mi === 0 ? y - 1 : y); await sleep(250);
          if (!click()) { flag = 'NOARROW@' + cur.lab; break; }
          cur = await settle(want, cur.lab); }
        out.food.push(id + '|' + months.reduce((s, x) => s + x, 0) + '|' + months.join(',') + '|' + (flag || 'ok')); f.remove(); } };
    Promise.all(Array.from({ length: Math.min(conc || 2, 3) }, worker)).then(() => { done.food = true; }); return 'started ' + ids.length; };

  /* how far along a run is, and the lines so far from line `from` */
  const state = (kind, from) => ({ done: done[kind], read: out[kind].length, of: total[kind], lines: out[kind].slice(from || 0) });
  return { clients, steps, food, state };
})();
'ready';
