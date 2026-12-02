// #53 part 2 (v1.18, port of SAT Math Lib tests/ipad107_test.js): on the teacher go-over with the pen on, the Apple Pencil
// draws at once (no text selection, no highlight toolbar), a finger scrolls the pane under it (GoodNotes style); a finger
// draws only with the "✋ Finger draws" switch on (#59: OFF when nothing is saved, kept on this device); TZ's own
// pen (both panes, Select / move, colours) unchanged. The split divider (teacher go-over + student test): a 32 px target,
// 48 px grip, drag by offset, 25–75 %. Pencil = synthetic PointerEvents (pointerType 'pen'); finger = real CDP touches.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-53-PAD';

const ink = p => p.$eval('canvas.pen-cv', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; }).catch(() => -1);
const pencil = (p, x, y, steps = 10) => p.evaluate(([x, y, steps]) => {
  const c = document.querySelector('canvas.pen-cv'), o = (cx, cy) => ({ pointerType: 'pen', pointerId: 7, isPrimary: true, bubbles: true, cancelable: true, clientX: cx, clientY: cy, button: 0, buttons: 1, pressure: 0.5 });
  const down = new PointerEvent('pointerdown', o(x, y)); c.dispatchEvent(down);
  for (let i = 1; i <= steps; i++) c.dispatchEvent(new PointerEvent('pointermove', o(x + i * 22, y + (i % 2) * 5)));
  c.dispatchEvent(new PointerEvent('pointerup', Object.assign(o(x + steps * 22, y), { buttons: 0 })));
  return down.defaultPrevented;
}, [x, y, steps]);
async function finger(cdp, x0, y0, x1, y1, steps = 12) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps }] }); await sleep(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(250);
}
const noSel = p => p.evaluate(() => { const s = getSelection(); return (!s || s.isCollapsed) && !document.querySelector('#hl-toolbar.on'); });
const side = p => p.$eval('#qwrap .q.on .q-side', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, st: e.scrollTop }; });

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC); submitSat(G, 'T03');
  G.sheets.Assignments.rows.push(['T11', SAT, 'RW1', 'Yes', '']);
  const fd = G.ctx.formData_(SAT), rw = fd.questions.find(q => q.part === 'RW1' && q.display_no === 1);
  async function goOver(dev) {
    const { page, ctx } = await E.newPage(dev);
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card'); await page.click('.t-open'); await page.waitForSelector('#scr-result.on .rgrid');
    await page.click(`#result-body .rgrid .rcell[data-qid="${rw.qid}"]`); await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(300);
    await page.evaluate(() => { const s = document.querySelector('#qwrap .q.on .q-side'); const d = document.createElement('div'); d.className = 'pad53'; d.style.height = '1600px'; s.appendChild(d); }); // a long question (room to scroll)
    return { page, ctx, cdp: await ctx.newCDPSession(page) };
  }
  try {
    console.log('[iPad, a Pencil in use: the Pencil draws at once, a finger scrolls]');
    {
      const { page, ctx, cdp } = await goOver('ipad');
      await page.tap('#tool-pen'); await sleep(150);
      check(!!(await page.$('canvas.pen-cv')) && await page.$eval('#pen-finger', e => e.offsetParent !== null), 'Pen on → the layer + a "✋ Finger draws" switch in the pen bar');
      check(await page.$eval('#scr-test', e => e.classList.contains('finger-scrolls')) && await page.$eval('#pen-finger', e => e.getAttribute('aria-pressed')) === 'false', 'nothing saved → "Finger draws" off: a finger scrolls (#59)');
      const us = await page.$eval('#qwrap .q.on .q-side .stem, #qwrap .q.on .q-side', e => { const s = getComputedStyle(e); return (s.webkitUserSelect || s.userSelect); });
      check(/^none/.test(us), 'pen on → the question text cannot be selected (user-select: ' + us + ')');
      const stylusBlocked = await page.evaluate(() => { const c = document.querySelector('canvas.pen-cv'), e = new Event('touchstart', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'touches', { value: [{ touchType: 'stylus', clientX: 10, clientY: 10 }] }); c.dispatchEvent(e); return e.defaultPrevented; });
      check(stylusBlocked, 'a stylus touchstart on the layer is cancelled (iPadOS would start a selection with it)');
      const s0 = await side(page), i0 = await ink(page);
      const prevented = await pencil(page, s0.x + 40, s0.y + 90);
      const i1 = await ink(page);
      check(prevented && i1 > i0 + 100, 'Pencil (pointerType pen) → a stroke at once (ink ' + i0 + ' → ' + i1 + ')');
      await page.evaluate(() => { const t = document.querySelector('#qwrap .q.on .q-side .stem') || document.querySelector('#qwrap .q.on .q-side'); const r = document.createRange(); r.selectNodeContents(t); const s = getSelection(); s.removeAllRanges(); s.addRange(r); t.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); });
      await sleep(600);
      check(!(await page.$('#hl-toolbar.on')), 'no highlight toolbar while the pen is on');
      await pencil(page, s0.x + 40, s0.y + 140);
      check(await noSel(page), 'a Pencil stroke clears any selection; no toolbar');
      check(await page.$eval('#scr-test', e => e.classList.contains('finger-scrolls')) && await page.$eval('#pen-finger', e => e.getAttribute('aria-pressed')) === 'false', 'after the first Pencil stroke → a finger scrolls (switch shows off)');
      const k0 = await ink(page), sc0 = (await side(page)).st;
      await finger(cdp, s0.x + 200, s0.y + 450, s0.x + 200, s0.y + 100);
      const sc1 = (await side(page)).st, k1 = await ink(page);
      check(sc1 > sc0 + 100, 'finger drag up on the question → the question pane scrolls (' + sc0 + ' → ' + sc1 + ' px)');
      check(await page.$eval('#qwrap .q.on .q-pass', e => e.scrollTop) === 0, 'the passage pane did not move');
      await page.$eval('#qwrap .q.on .q-side', (e, y) => { e.scrollTop = y; }, sc0); await sleep(150);
      const k2b = await ink(page);
      check(k2b === k0 && k1 < k0, 'the finger drew nothing (the strokes scrolled with the pane: ink ' + k0 + ' → ' + k1 + ', scrolled back ' + k2b + ')');
      check(await noSel(page), 'no selection / toolbar after the finger');
      await shot(page, 'r53_ipad_pencil');

      console.log('["✋ Finger draws" switch]');
      await page.tap('#pen-finger'); await sleep(100);
      check(await page.$eval('#pen-finger', e => e.classList.contains('on') && e.getAttribute('aria-pressed') === 'true') && !(await page.$eval('#scr-test', e => e.classList.contains('finger-scrolls'))), 'tap → on (finger draws)');
      check(await page.evaluate(() => localStorage.getItem('tz_finger_draws')) === 'on', 'kept on this device (localStorage tz_finger_draws = on)');
      const b2 = await side(page), k2 = await ink(page);
      await finger(cdp, b2.x + 30, b2.y + 300, b2.x + 330, b2.y + 330);
      const b3 = await side(page), k3 = await ink(page);
      check(k3 > k2 + 100 && Math.abs(b3.st - b2.st) < 5, 'switch on → a finger draws, no scroll (ink ' + k2 + ' → ' + k3 + ')');
      await sleep(400); await page.tap('#pen-finger'); await sleep(100);
      check(await page.evaluate(() => localStorage.getItem('tz_finger_draws')) === 'off' && await page.$eval('#scr-test', e => e.classList.contains('finger-scrolls')), 'tap again → off (a finger scrolls), kept = off');
      console.log('[TZ pen tools still there]');
      await page.tap('#pen-bar [data-pt="select"]');
      check(await page.$$eval('#pen-bar [data-pc]', a => a.length) === 7 && await page.$eval('#pen-bar [data-pt="select"]', b => b.classList.contains('on')), 'colours + Select stay in the pen bar');
      await page.tap('#pen-bar [data-pt="select"]');
      await page.tap('#pen-finger');                                          // leave it on (same device)
      await page.tap('#pen-tog'); await sleep(100);
      const us2 = await page.$eval('#qwrap .q.on .q-side .stem, #qwrap .q.on .q-side', e => { const s = getComputedStyle(e); return s.webkitUserSelect || s.userSelect; });
      check(!/none/.test(us2), 'Pen off → text can be selected again (' + us2 + ')');
      await page.tap('#btn-next').catch(() => page.click('#go-next')); await sleep(300);
      await page.tap('#pen-tog'); await sleep(100);
      check(await page.$eval('#pen-finger', e => e.getAttribute('aria-pressed')) === 'true', 'next question: the switch is remembered on this device (on)');
      await page.evaluate(() => { try { localStorage.removeItem('tz_finger_draws'); } catch (e) {} });
      await ctx.close();
    }

    console.log('[iPad with no Pencil: a finger scrolls until "Finger draws" is on (#59)]');
    {
      const { page, ctx, cdp } = await goOver('ipad-portrait');
      await page.tap('#tool-pen'); await sleep(150);
      const b = await (await page.$('canvas.pen-cv')).boundingBox(), k0 = await ink(page);
      await finger(cdp, b.x + 60, b.y + 120, b.x + 360, b.y + 140);
      check(await ink(page) === k0, 'nothing saved: a finger drag draws nothing');
      await sleep(400); await page.tap('#pen-finger'); await sleep(150);
      check(await page.evaluate(() => localStorage.getItem('tz_finger_draws')) === 'on', 'switch on → kept (on)');
      await finger(cdp, b.x + 60, b.y + 120, b.x + 360, b.y + 140);
      check(await ink(page) > k0 + 100, '"Finger draws" on → a finger drag draws');
      check(await noSel(page), 'no selection / toolbar');
      await ctx.close();
    }

    console.log('[laptop: the mouse draws as before]');
    {
      const { page, ctx } = await goOver('desktop1280');
      await page.click('#tool-pen');
      const b = await side(page), k0 = await ink(page);
      await page.mouse.move(b.x + 60, b.y + 100); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(b.x + 60 + i * 25, b.y + 100 + (i % 2) * 5); await page.mouse.up();
      check(await ink(page) > k0 + 100, 'mouse drag → a stroke');
      await ctx.close();
    }

    console.log('[divider: a finger drags it]');
    for (const where of ['teacher go-over', 'student test']) {
      let page, ctx;
      if (where === 'teacher go-over') ({ page, ctx } = await goOver('ipad'));
      else {
        ({ page, ctx } = await E.newPage('ipad'));
        await H.login(page, E.url, 'T11'); await page.waitForSelector('#hero-start'); await page.tap('#hero-start'); await page.waitForSelector('#btn-begin'); await page.tap('#btn-begin'); await page.waitForSelector('#qwrap .q.on');
        await waitMath(page); await sleep(300);
      }
      const cdp = await ctx.newCDPSession(page);
      const ok = !!(await page.$('#qwrap .q.on.split .q-divider'));
      check(ok, where + ': a split question with the divider');
      if (!ok) { await ctx.close(); continue; }
      const g = () => page.$eval('#qwrap .q.on.split', q => { const d = q.querySelector('.q-divider').getBoundingClientRect(), r = q.getBoundingClientRect(), f = q.firstElementChild.getBoundingClientRect(); return { cx: d.left + d.width / 2, cy: d.top + d.height / 2, w: d.width, pct: Math.round(100 * f.width / r.width), qw: r.width }; });
      const g0 = await g();
      const target = await page.evaluate(([x, y]) => [-16, -12, 0, 12, 15].map(dx => { const e = document.elementFromPoint(x + dx, y); return !!(e && e.closest('.q-divider')); }), [g0.cx, g0.cy]);
      check(target.every(Boolean), where + ': the divider catches a finger from −16 to +15 px around its line (' + target.join(',') + ', line ' + Math.round(g0.w) + ' px)');
      const grip = await page.$eval('#qwrap .q.on.split .q-divider', d => parseFloat(getComputedStyle(d, '::after').height));
      check(grip >= 40, where + ': a visible grip (' + grip + ' px tall)');
      await finger(cdp, g0.cx + 12, g0.cy, g0.cx + 12 + 0.15 * g0.qw, g0.cy);   // grab 12 px right of the line: no jump
      const g1 = await g();
      check(g1.pct >= g0.pct + 10 && g1.pct <= g0.pct + 18, where + ': finger drag right → the left side grows by the drag (' + g0.pct + ' % → ' + g1.pct + ' %)');
      await finger(cdp, g1.cx - 10, g1.cy, g1.cx + 0.6 * g0.qw, g1.cy);
      const g2 = await g();
      check(g2.pct <= 76 && g2.pct >= 70, where + ': stops at 75 % (' + g2.pct + ' %)');
      await finger(cdp, g2.cx, g2.cy, g2.cx - 0.9 * g0.qw, g2.cy);
      const g3 = await g();
      check(g3.pct >= 24 && g3.pct <= 30, where + ': stops at 25 % (' + g3.pct + ' %)');
      check(await noSel(page), where + ': dragging the divider selects no text');
      await shot(page, 'r53_ipad_divider_' + (where === 'student test' ? 'student' : 'teacher'));
      await ctx.close();
    }

    console.log('[laptop: the divider still drags with the mouse]');
    {
      const { page, ctx } = await goOver('desktop1280');
      const d = await (await page.$('#qwrap .q.on.split .q-divider')).boundingBox();
      const pct = () => page.$eval('#qwrap .q.on.split', q => Math.round(100 * q.firstElementChild.getBoundingClientRect().width / q.getBoundingClientRect().width));
      const p0 = await pct();
      await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2); await page.mouse.down(); await page.mouse.move(d.x - 150, d.y + d.height / 2, { steps: 8 }); await page.mouse.up();
      const p1 = await pct();
      check(p1 <= p0 - 8, 'mouse drag left → the left side shrinks (' + p0 + ' % → ' + p1 + ' %)');
      const d2 = await (await page.$('#qwrap .q.on.split .q-divider')).boundingBox();
      const sb = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x - 8, y); return !!(e && e.closest('.q-pass')); }, [d2.x, d2.y + d2.height / 2]);
      check(sb, 'mouse: 8 px left of the line is still the passage (its scrollbar stays usable)');
      await ctx.close();
    }
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
