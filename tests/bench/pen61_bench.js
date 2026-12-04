// #61 bench (not in CI; SML #132 method): iPad emulation (1180×820, DPR 2) + CPU throttled 4×, the teacher go-over with
// 0 / 10 / 40 highlighter strokes + 40 pen strokes; the cost of ONE frame while drawing (pointer move handler + the repaint of
// that frame + the canvas raster it causes, forced by a 1-px read), median / p95 over MOVES moves (default 40).
//   node tests/bench/pen61_bench.js [label]
process.env.DATA_DIR = process.env.DATA_DIR || require('../paths').WORK + '/gas_sat98';
const H = require('../h'); const { sleep, waitMath } = H;
const { SAT, satSetup, submitSat } = require('../sat53');
const TC = 'TEACH-61-BENCH', MOVES = +(process.env.MOVES || 40), PER = +(process.env.PER || 4);   // PER pointer moves per frame (an Apple Pencil sends ~240 / s = 4 per 60 Hz frame)
(async () => {
  const E = await H.setup(); const G = E.st.gas; const out = [];
  try {
    satSetup(G, TC); submitSat(G, 'T03');
    const fd = G.ctx.formData_(SAT), q1 = fd.questions.find(q => q.part === (process.env.PART || 'M1') && q.display_no === 1);
    const { page } = await E.newPage('ipad');
    await page.addInitScript(() => {
      const o = window.requestAnimationFrame.bind(window); window.__raf = 0;
      window.requestAnimationFrame = cb => o(t => { const s = performance.now(); try { cb(t); } finally { window.__raf += performance.now() - s; } });
    });
    const cdp = await page.context().newCDPSession(page);
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card'); await page.click('.t-open'); await page.waitForSelector('#scr-result.on .rgrid');
    await page.click(`#result-body .rgrid .rcell[data-qid="${q1.qid}"]`); await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(300);
    await page.click('#tool-pen'); await sleep(300);
    const bb = await (await page.$('canvas.pen-cv')).boundingBox();
    const stroke = async (x, y, n) => { await page.mouse.move(bb.x + x, bb.y + y); await page.mouse.down(); for (let i = 1; i <= n; i++) await page.mouse.move(bb.x + x + i * 22, bb.y + y + Math.sin(i / 2) * 12); await page.mouse.up(); };
    let nHL = 0;
    const addStrokes = async (color, n, y0) => { await page.click('#pen-bar [data-pc="' + color + '"]'); for (let k = 0; k < n; k++) await stroke(40 + (k % 4) * 260, y0 + Math.floor(k / 4) * 26, 8); };
    const measure = async (color) => {
      await page.click('#pen-bar [data-pc="' + color + '"]'); await sleep(200);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const r = await page.evaluate(async ([N, PER]) => {
        const c = document.querySelector('canvas.pen-cv'), b = c.getBoundingClientRect();
        const ev = (type, x, y) => new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, clientX: b.left + x, clientY: b.top + y, bubbles: true, cancelable: true });
        const fr = () => new Promise(res => requestAnimationFrame(() => setTimeout(res, 0)));
        c.dispatchEvent(ev('pointerdown', 120, 380)); await fr();
        const ms = [];
        for (let i = 1; i <= N; i++) {
          const r0 = window.__raf, s = performance.now();
          for (let k = 0; k < PER; k++) c.dispatchEvent(ev('pointermove', 120 + i * 6 + k * 1.5, 380 + Math.sin((i + k / PER) / 3) * 30));
          const d = performance.now() - s; await fr();
          const f0 = performance.now(); c.getContext('2d').getImageData(0, 0, 1, 1); const fl = performance.now() - f0;
          ms.push(d + (window.__raf - r0) + fl);
        }
        c.dispatchEvent(ev('pointerup', 120 + N * 6, 380)); await fr();
        ms.sort((a, b) => a - b);
        const ink = c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => i % 4 === 3 && v ? a + 1 : a, 0);
        return { med: ms[Math.floor(N / 2)], p95: ms[Math.floor(N * 0.95) - 1], max: ms[N - 1], px: [c.width, c.height], ink };
      }, [MOVES, PER]);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await page.click('#pen-bar [data-pt="undo"]'); await sleep(200);
      return r;
    };
    await addStrokes('blue', 40, 30);
    for (const want of [0, 10, 40]) {
      if (want > nHL) { await addStrokes('yellow', want - nHL, 330 + nHL / 4 * 26); nHL = want; }
      for (const tool of ['blue', 'yellow']) {
        const r = await measure(tool);
        const row = { hl: nHL, pen: 40, drawing: tool === 'blue' ? 'pen' : 'highlighter', med: +r.med.toFixed(1), p95: +r.p95.toFixed(1), max: +r.max.toFixed(1), canvas: r.px.join('×'), per_frame: PER, ink_px: r.ink };
        out.push(row); console.log('ROW ' + (process.argv[2] || '') + ' ' + JSON.stringify(row));
      }
    }
    // scrolling the page with 40 + 40 strokes (each scroll = one repaint)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const sc = await page.evaluate(async () => {
      const t = document.getElementById('tmain'), fr = () => new Promise(res => requestAnimationFrame(() => setTimeout(res, 0))), ms = [];
      for (let i = 0; i < 20; i++) { const r0 = window.__raf; t.scrollTop += (i % 2 ? -40 : 40); await fr(); const c = document.querySelector('canvas.pen-cv'); const f0 = performance.now(); c.getContext('2d').getImageData(0, 0, 1, 1); ms.push(window.__raf - r0 + performance.now() - f0); }
      ms.sort((a, b) => a - b); return { med: ms[10], p95: ms[18] };
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    out.push({ scroll: true, med: +sc.med.toFixed(1), p95: +sc.p95.toFixed(1) }); console.log('ROW ' + (process.argv[2] || '') + ' ' + JSON.stringify(out[out.length - 1]));
  } catch (e) { console.error(e); }
  console.log(JSON.stringify({ label: process.argv[2] || '', rows: out }));
  await E.close(); process.exit(0);
})();
