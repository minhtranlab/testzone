// #61 (v1.19.2, URGENT — SML #132 / MSB #85 / SML #129) iPad pen lag fix: pointer events only collect points, ONE repaint per
// animation frame, a cached base layer (not redrawn while a stroke is drawn; a pen stroke is added to it, a highlighter rebuilds
// it once), a live stroke repaints only its area, a scroll moves the base; one highlighter stroke = one even colour; canvas
// ≤ 16 M px; the stroke lands under the pointer at 80–200 % (single page + split panes, scrolled); frame time with 40 + 40
// strokes (iPad, CPU 4×); Snapshot = question + whole passage + ink as one PNG (teacher only).
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-61-PEN';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC);
  const fd = G.ctx.formData_(SAT), m1 = fd.questions.find(q => q.part === 'M1' && q.display_no === 1), rw = fd.questions.find(q => q.part === 'RW1' && q.display_no === 1);
  const para = '<p>' + 'The committee reviewed the long-term data from every station along the river and found that the pattern held in each season. '.repeat(4) + '</p>';
  const pk = ['passage_html', 'passage', 'stimulus_html'].find(k => rw[k]) || 'passage_html';
  rw[pk] = (rw[pk] || '') + para.repeat(14) + '<p id="pass-end">END OF THE PASSAGE.</p>';   // a long passage (scrolls)
  submitSat(G, 'T03');
  let errs = 0;
  const open = async (page, qid) => { await page.click('#btn-view-back').catch(() => {}); await page.waitForSelector('#scr-result.on .rgrid'); await page.click(`#result-body .rgrid .rcell[data-qid="${qid}"]`); await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(300); };
  const st = page => page.evaluate(() => window.TZ.penStats());
  const sumA = page => page.evaluate(() => { const c = document.querySelector('canvas.pen-cv'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 4 === 3 ? a + v : a, 0); });
  try {
    const { page, ctx } = await E.newPage('ipad'); page.on('pageerror', e => { errs++; console.error(e.message); });
    const cdp = await ctx.newCDPSession(page);
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card'); await page.click('.t-open'); await page.waitForSelector('#scr-result.on .rgrid');
    await open(page, m1.qid);
    await page.click('#tool-pen'); await sleep(200);
    const bb = await (await page.$('canvas.pen-cv')).boundingBox();
    const stroke = async (x, y, n, dx) => { await page.mouse.move(bb.x + x, bb.y + y); await page.mouse.down(); for (let i = 1; i <= n; i++) await page.mouse.move(bb.x + x + i * (dx || 10), bb.y + y + Math.sin(i / 2) * 8); await page.mouse.up(); await sleep(60); };
    await page.click('#pen-bar [data-pc="blue"]'); for (let k = 0; k < 4; k++) await stroke(60, 30 + k * 30, 12);
    await page.click('#pen-bar [data-pc="yellow"]'); for (let k = 0; k < 3; k++) await stroke(80, 170 + k * 40, 12);

    console.log('[one repaint per frame, cached base]');
    for (const col of ['blue', 'yellow']) {
      await page.click('#pen-bar [data-pc="' + col + '"]'); await sleep(150);
      const r = await page.evaluate(async () => {
        const c = document.querySelector('canvas.pen-cv'), b = c.getBoundingClientRect();
        const ev = (t, x, y) => new PointerEvent(t, { pointerId: 9, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: b.left + x, clientY: b.top + y, bubbles: true, cancelable: true });
        const fr = () => new Promise(res => requestAnimationFrame(() => setTimeout(res, 0)));
        c.dispatchEvent(ev('pointerdown', 100, 330)); await fr();
        const s0 = window.TZ.penStats();
        for (let i = 1; i <= 30; i++) c.dispatchEvent(ev('pointermove', 100 + i * 8, 330 + (i % 5)));
        const s1 = window.TZ.penStats(); await fr(); const s2 = window.TZ.penStats();
        for (let k = 0; k < 5; k++) { for (let i = 1; i <= 4; i++) c.dispatchEvent(ev('pointermove', 340 + k * 20 + i * 4, 335)); await fr(); }
        const s3 = window.TZ.penStats();
        c.dispatchEvent(ev('pointerup', 440, 335)); await fr(); const s4 = window.TZ.penStats();
        return { syncPaints: s1.paints - s0.paints, frame: s2.frames - s1.frames, paints: s2.paints - s1.paints, parts: s2.parts - s1.parts, live5: s3.frames - s2.frames, rbLive: s3.rebuilds - s0.rebuilds, rbEnd: s4.rebuilds - s3.rebuilds };
      });
      const name = col === 'blue' ? 'pen' : 'highlighter';
      check(r.syncPaints === 0 && r.frame === 1 && r.paints === 1 && r.parts === 1, name + ': 30 pointer moves at once → no repaint during the events, ONE repaint at the next frame (of the stroke\'s area only)');
      check(r.live5 === 5, name + ': 4 moves per frame (an Apple Pencil) × 5 frames → 5 repaints');
      check(r.rbLive === 0, name + ': the finished strokes (base layer) are NOT redrawn while the stroke is drawn');
      check(name === 'pen' ? r.rbEnd === 0 : r.rbEnd === 1, name + ' done: ' + (name === 'pen' ? 'added to the base as it is (no redraw of the others)' : 'the base redrawn once (the highlighter goes under the ink)'));
    }

    console.log('[highlighter = one even stroke]');
    const px = (x, y) => page.$eval('canvas.pen-cv', (c, [x, y]) => { const r = c.width / c.getBoundingClientRect().width; return Array.from(c.getContext('2d').getImageData(Math.round(x * r), Math.round(y * r), 1, 1).data); }, [x, y]);
    await page.click('#pen-bar [data-pc="yellow"]');
    await page.mouse.move(bb.x + 150, bb.y + 470); await page.mouse.down();
    for (const [x, y] of [[450, 470], [150, 472], [450, 470], [500, 430], [480, 530], [420, 470], [350, 470]]) await page.mouse.move(bb.x + x, bb.y + y, { steps: 6 });
    await page.mouse.up(); await sleep(150);
    const a1 = await px(475, 450), a2 = await px(300, 470), a3 = await px(440, 470);
    check(a1[3] > 40 && Math.abs(a2[3] - a1[3]) <= 2 && Math.abs(a3[3] - a1[3]) <= 2, 'back and forth / crossing itself in ONE stroke: one even colour (alpha ' + a1[3] + ' / ' + a2[3] + ' / ' + a3[3] + ')');
    await page.mouse.move(bb.x + 280, bb.y + 440); await page.mouse.down(); await page.mouse.move(bb.x + 320, bb.y + 500, { steps: 6 }); await page.mouse.up(); await sleep(150);
    const a4 = await px(300, 470);
    check(a4[3] > a2[3] + 20, 'a NEW highlighter stroke on top is darker (alpha ' + a2[3] + ' → ' + a4[3] + ')');
    const live = await sumA(page);
    await page.click('#pen-bar [data-pc="blue"]'); await sleep(100);  // a full repaint
    const full = await sumA(page);
    check(live === full, 'what the frame-by-frame drawing left on screen = a full repaint (pixel sum ' + live + ')');

    console.log('[undo / redo / eraser / scroll still right]');
    const n0 = (await st(page)).strokes, s0 = await sumA(page);
    await page.click('#pen-undo'); await sleep(100); const s1 = await sumA(page);
    await page.click('#pen-redo'); await sleep(100); const s2 = await sumA(page);
    check(s1 < s0 && s2 === s0 && (await st(page)).strokes === n0, 'Undo removes the last stroke, Redo puts it back (same pixels)');
    await page.click('#pen-bar [data-pt="eraser"]'); await sleep(80);
    await page.mouse.move(bb.x + 60, bb.y + 30); await page.mouse.down(); await page.mouse.move(bb.x + 120, bb.y + 30, { steps: 6 }); await page.mouse.up(); await sleep(150);
    check((await st(page)).strokes === n0 - 1 && (await sumA(page)) < s0, 'Eraser: the stroke under it is gone');
    await page.click('#pen-bar [data-pc="blue"]'); await sleep(100);
    const sh0 = (await page.evaluate(() => window.TZ.penStats())), before = await sumA(page);
    await page.$eval('#tmain', t => { t.scrollTop = 140; }); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))));
    const moved = await sumA(page);
    await page.evaluate(() => document.querySelector('#pen-bar [data-pc="blue"]').click()); await sleep(80);   // the exact full repaint
    const exact = await sumA(page);
    check(moved === exact && moved !== before, 'scroll: the ink moved with the page by moving the base (same pixels as a full repaint: ' + moved + ')');
    await page.$eval('#tmain', t => { t.scrollTop = 0; }); await sleep(300);

    console.log('[canvas ≤ 16 M device pixels]');
    const cap = await page.evaluate(async () => {
      Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 9 }); window.dispatchEvent(new Event('resize'));
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
      const c = document.querySelector('canvas.pen-cv'), n = c.width * c.height;
      Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 2 }); window.dispatchEvent(new Event('resize'));
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
      return n;
    });
    check(cap <= 16000000 && cap > 12000000, 'a screen of DPR 9 → the canvas stays under 16 M px (' + (cap / 1e6).toFixed(1) + ' M), a little softer instead of failing');

    console.log('[the stroke lands under the pointer at every zoom]');
    const dot = async (sx, sy) => { await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.up(); await sleep(120);
      return page.$eval('canvas.pen-cv', (c, [sx, sy]) => { const b = c.getBoundingClientRect(), k = c.width / b.width, R = 14, g = c.getContext('2d');
        const x0 = Math.round((sx - b.left - R) * k), y0 = Math.round((sy - b.top - R) * k), w = Math.round(2 * R * k), d = g.getImageData(x0, y0, w, w).data; let n = 0, X = 0, Y = 0;
        for (let i = 0; i < w * w; i++) { const a = d[i * 4 + 3], r = d[i * 4]; if (a > 100 && r > 150 && d[i * 4 + 2] < 120) { n++; X += i % w; Y += Math.floor(i / w); } }
        return n ? { dx: (x0 + X / n) / k + b.left - sx, dy: (y0 + Y / n) / k + b.top - sy, n } : { dx: 99, dy: 99, n: 0 }; }, [sx, sy]); };
    const setZoom = async z => { await page.click('#gz-reset'); const n = Math.round((z - 1) * 10); for (let i = 0; i < Math.abs(n); i++) await page.click(n > 0 ? '#gz-in' : '#gz-out'); await sleep(250); };
    const offs = [];
    for (const [qid, label] of [[m1.qid, 'single page'], [rw.qid, 'split view']]) {
      await page.click('#pen-tog').catch(() => {}); await open(page, qid); await page.click('#tool-pen'); await sleep(150);
      await page.click('#pen-bar [data-pc="red"]'); await page.click('#pen-bar [data-pw="2"]');
      for (const z of [0.8, 1, 1.5, 2]) {
        await setZoom(z); await page.click('#pen-bar [data-pt="clear"]').catch(() => {}); await sleep(80);
        const pts = [];
        if (label === 'split view') {
          await page.$eval('.q.on .q-pass', p => { p.scrollTop = Math.min(300, p.scrollHeight - p.clientHeight); }); await sleep(150);
          const pr = await page.$eval('.q.on .q-pass', p => { const r = p.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
          const qr = await page.$eval('.q.on .q-side', p => { const r = p.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height / 2, 260)]; });
          pts.push(['passage (scrolled)', pr], ['question', qr]);
        } else pts.push(['page', [bb.x + 300, bb.y + 280]]);
        for (const [where, [x, y]] of pts) { const o = await dot(x, y); offs.push(Math.max(Math.abs(o.dx), Math.abs(o.dy))); if (Math.max(Math.abs(o.dx), Math.abs(o.dy)) > 1) console.log('  off', label, where, z, JSON.stringify(o)); }
      }
      check(offs.slice(-(label === 'split view' ? 8 : 4)).every(v => v <= 1), label + ': pointer → ink offset ≤ 1 px at 80 / 100 / 150 / 200 % (max ' + Math.max(...offs.slice(-(label === 'split view' ? 8 : 4))).toFixed(2) + ' px)');
    }
    // strokes keep their place after a zoom change (split pane, scrolled)
    await setZoom(1.5); await page.click('#pen-bar [data-pt="clear"]'); await sleep(80);
    const wpt = await page.$eval('#pass-end', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; }); await sleep(150);
    await page.mouse.move(wpt[0] - 10, wpt[1]); await page.mouse.down(); await page.mouse.move(wpt[0] + 40, wpt[1], { steps: 5 }); await page.mouse.up(); await sleep(120);
    await setZoom(2);
    const w2 = await page.$eval('#pass-end', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; }); await sleep(200);
    const near = await page.$eval('canvas.pen-cv', (c, [x, y]) => { const b = c.getBoundingClientRect(), k = c.width / b.width, d = c.getContext('2d').getImageData(Math.round((x - b.left - 10) * k), Math.round((y - b.top - 10) * k), Math.round(20 * k), Math.round(20 * k)).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 100) n++; return n; }, w2);
    check(near > 30, 'ink on the last line of a long passage (150 %) is still on it at 200 % after scrolling (' + near + ' ink px)');

    console.log('[frame time, 40 pen + 40 highlighter strokes, iPad, CPU 4×]');
    await page.click('#pen-tog'); await open(page, m1.qid); await page.click('#gz-reset'); await page.click('#tool-pen'); await sleep(150);
    await page.click('#pen-bar [data-pw="1"]');
    const add = async (col, n, y0) => { await page.click('#pen-bar [data-pc="' + col + '"]'); for (let k = 0; k < n; k++) await stroke(40 + (k % 4) * 260, y0 + Math.floor(k / 4) * 26, 8, 22); };
    await add('blue', 40, 30); await add('yellow', 40, 330);
    const bench = async col => {
      await page.click('#pen-bar [data-pc="' + col + '"]'); await sleep(150);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const r = await page.evaluate(async () => {
        const c = document.querySelector('canvas.pen-cv'), b = c.getBoundingClientRect(), N = 30;
        const ev = (t, x, y) => new PointerEvent(t, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: b.left + x, clientY: b.top + y, bubbles: true, cancelable: true });
        let raf = 0; const o = window.requestAnimationFrame; window.requestAnimationFrame = cb => o.call(window, t => { const s = performance.now(); try { cb(t); } finally { raf += performance.now() - s; } });
        const fr = () => new Promise(res => o.call(window, () => setTimeout(res, 0)));
        c.dispatchEvent(ev('pointerdown', 120, 380)); await fr(); const ms = [];
        for (let i = 1; i <= N; i++) { const r0 = raf, s = performance.now(); for (let k = 0; k < 4; k++) c.dispatchEvent(ev('pointermove', 120 + i * 6 + k, 380 + Math.sin(i / 3) * 30)); const d = performance.now() - s; await fr(); const f0 = performance.now(); c.getContext('2d').getImageData(0, 0, 1, 1); ms.push(d + raf - r0 + performance.now() - f0); }
        c.dispatchEvent(ev('pointerup', 300, 380)); await fr(); window.requestAnimationFrame = o; ms.sort((a, b) => a - b); return { med: ms[15], p95: ms[27] };
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await page.click('#pen-undo'); return r;
    };
    const fp = await bench('blue'), fh = await bench('yellow');
    console.log('  FRAME pen ' + fp.med.toFixed(1) + ' / p95 ' + fp.p95.toFixed(1) + ' ms · highlighter ' + fh.med.toFixed(1) + ' / p95 ' + fh.p95.toFixed(1) + ' ms (was 14.3 / 24.5 and 14.3 / 27.1 in v1.19.1)');
    check(fp.med <= 6 && fh.med <= 6, 'one frame while drawing with 40 + 40 strokes: pen ' + fp.med.toFixed(1) + ' ms, highlighter ' + fh.med.toFixed(1) + ' ms (median, ≤ 6 ms; iPad emulation, CPU 4×)');

    console.log('[Snapshot]');
    await page.click('#pen-bar [data-pt="clear"]'); await page.click('#pen-tog');
    await open(page, rw.qid); await page.click('#tool-pen'); await sleep(150); await page.click('#pen-bar [data-pc="red"]'); await page.click('#pen-bar [data-pw="2"]');
    const pe = await page.$eval('#pass-end', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; }); await sleep(150);
    await page.mouse.move(pe[0], pe[1] + 12); await page.mouse.down(); await page.mouse.move(pe[0] + 160, pe[1] + 12, { steps: 8 }); await page.mouse.up();   // underline "END OF THE PASSAGE."
    await page.click('#pen-bar [data-pc="yellow"]');
    const q2 = await page.$eval('.q.on .q-side .stem, .q.on .q-side', e => { const r = e.getBoundingClientRect(); return [r.left + 20, r.top + 20]; });
    await page.mouse.move(q2[0], q2[1]); await page.mouse.down(); await page.mouse.move(q2[0] + 200, q2[1], { steps: 8 }); await page.mouse.up(); await sleep(150);
    const endY = await page.$eval('#pass-end', e => { const p = e.closest('.q-pass'), r = e.getBoundingClientRect(), pr = p.getBoundingClientRect(); return Math.round(r.bottom - pr.top + p.scrollTop); });   // the passage's last line, at 100 %
    await page.click('#gz-in'); await sleep(200);                        // taken at 100 %, the zoom comes back
    check(await page.isVisible('#tool-snap'), 'the go-over has a Snapshot button');
    await page.click('#tool-snap');
    await page.waitForSelector('#snap.on #snap-img', { timeout: 20000 }); await sleep(400);
    const info = await page.evaluate(() => window.TZ.snapLast());
    const passC = await page.$eval('.q.on .q-pass', p => p.clientHeight);
    check(info && info.split && info.cssH >= endY && info.cssH < endY + 400 && info.cssH > passC + 300 && info.strokes === 2, 'split question: the picture is ' + (info && info.cssW) + ' × ' + (info && info.cssH) + ' px — the whole passage (its last line ends at ' + endY + ' px; the pane shows ' + passC + ' px; no blank paper), 2 strokes');
    check(/^Third_Sat_MOCK-SAT98_RW1-01\.png$|^[A-Za-z0-9_-]+_MOCK-SAT98_RW1-01\.png$/.test(info.name) && await page.$eval('#snap-dl', a => a.download) === info.name, 'file name <student>_<form>_<question>.png: ' + info.name);
    const red = await page.$eval('#snap-img', async (im, [cssW]) => { await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const k = im.naturalWidth / cssW;
      const end = g.getImageData(0, Math.round(c.height * 0.5), Math.round(c.width / 2), c.height - Math.round(c.height * 0.5)).data; let r = 0, y = 0; for (let i = 0; i < end.length; i += 4) { if (end[i] > 180 && end[i + 1] < 90 && end[i + 2] < 100) r++; if (end[i] > 200 && end[i + 1] > 170 && end[i + 2] < 140) y++; }
      const top = g.getImageData(Math.round(c.width / 2), 0, Math.round(c.width / 2), Math.round(c.height * 0.4)).data; let yl = 0; for (let i = 0; i < top.length; i += 4) if (top[i] > 220 && top[i + 1] > 180 && top[i + 2] < 160 && top[i + 2] > 40) yl++;
      return { red: r, yellow: yl, k }; }, [info.cssW]);
    check(red.red > 200, 'the red underline at the END of the passage is in the picture (lower half: ' + red.red + ' red px)');
    check(red.yellow > 200, 'the highlighter on the question side is in the picture (' + red.yellow + ' px)');
    check(await page.$eval('#snap-dl', a => a.href.startsWith('data:image/png')) && await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--z').trim()) === '1.1', 'Download link = the PNG; the zoom is back to 110 %');
    await shot(page, 'r61_snapshot_dialog_ipad');
    await page.$eval('#snap-img', im => { const a = document.createElement('a'); a.id = 'tmp-dl'; a.href = im.src; document.body.appendChild(a); });
    const png = await page.$eval('#snap-img', im => im.src);
    require('fs').writeFileSync(require('./paths').WORK + '/shots/r61_snapshot_example.png', Buffer.from(png.split(',')[1], 'base64'));
    await page.click('#snap-close');
    await ctx.close();

    console.log('[students: no Snapshot]');
    const { page: sp, ctx: c2 } = await E.newPage('ipad');
    await H.login(sp, E.url, 'T03'); await sp.waitForSelector('#home-list'); await sp.click('text=View result'); await sp.waitForSelector('#scr-result.on .rgrid');
    await sp.click(`#result-body .rgrid .rcell[data-qid="${rw.qid}"]`); await sp.waitForSelector('#scr-test.on.viewing #qwrap .q.on'); await sleep(300);
    check(!(await sp.isVisible('#tool-snap')) && !(await sp.isVisible('#tool-pen')), 'student review: no Snapshot, no pen');
    await c2.close();
    check(errs === 0, 'no page errors (' + errs + ')');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
