// #59 part 1 (v1.19): the pen bar copied from SAT Math Lib (#109 colours + #124 icons set A, the shared design for Minh's apps).
// Teacher go-over only. Icons with aria-label + title; ONE Pen button (on ⇄ off, the bar stays open while off; a colour /
// width / Eraser / Select turns it on); Redo (per question, emptied by a new action); colours at the right end: 4 pens + 3
// highlighters (see-through, wide, drawn UNDER the ink); "✋ Finger draws" OFF when nothing is saved. TZ's Select / Delete kept.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-59-PEN';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC); submitSat(G, 'T03');
  const fd = G.ctx.formData_(SAT), m1 = fd.questions.find(q => q.part === 'M1' && q.display_no === 1);
  try {
    const { page } = await E.newPage('desktop1280');
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card'); await page.click('.t-open'); await page.waitForSelector('#scr-result.on .rgrid');
    await page.click(`#result-body .rgrid .rcell[data-qid="${m1.qid}"]`); await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(200);
    await page.click('#tool-pen'); await page.waitForSelector('#pen-bar:not([hidden])');
    const px = () => page.evaluate(() => { const c = document.querySelector('canvas.pen-cv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    const cb = await (await page.$('canvas.pen-cv')).boundingBox();
    const line = async (x, y, len, vertical) => { await page.mouse.move(cb.x + x, cb.y + y); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(cb.x + x + (vertical ? 0 : i * len / 10), cb.y + y + (vertical ? i * len / 10 : 0)); await page.mouse.up(); await sleep(60); };

    console.log('[the bar]');
    const items = await page.$$eval('#pen-bar > *', a => a.map(e => e.tagName === 'I' ? '|' : e.classList.contains('pb-colors') ? 'colours' : (e.getAttribute('aria-label') || '?')));
    check(items.join(' ') === 'Pen | Eraser Select Delete Undo Redo Clear drawing | Finger draws | Thin Thick colours', 'order: ' + items.join(' '));
    const btn = await page.$$eval('#pen-bar .pb-i', a => a.map(b => ({ t: b.textContent.trim(), svg: !!b.querySelector('svg'), lab: b.getAttribute('aria-label'), tit: !!b.title, w: b.offsetWidth })));
    check(btn.every(b => !b.t && b.svg && b.lab && b.tit) && btn.filter(b => b.lab !== 'Delete').every(b => b.w === 44), 'icons only (no text), every button aria-label + title, 44 px');
    const cols = await page.$$eval('#pen-bar .pb-colors .pb-c', a => a.map(b => b.dataset.pc + (b.classList.contains('pb-hl') ? '*' : '')));
    check(cols.join() === 'black,blue,red,green,yellow*,pink*,lgreen*', 'colours: 4 pens · gap · 3 highlighters (' + cols.join(' ') + ')');
    const right = await page.evaluate(() => { const b = document.getElementById('pen-bar').getBoundingClientRect(), c = document.querySelector('#pen-bar .pb-colors').getBoundingClientRect(), f = document.querySelector('#pen-bar .pb-w[data-pw="2"]').getBoundingClientRect(); return { gap: b.right - c.right, after: c.left - f.right }; });
    check(right.gap < 40 && right.after > 60, 'colours at the right end of the bar (' + Math.round(right.gap) + ' px from the edge)');
    check(await page.$eval('#pen-bar [data-pc="blue"]', b => b.classList.contains('on')) && await page.$eval('#pen-tog', b => b.classList.contains('on') && b.getAttribute('aria-pressed') === 'true'), 'default Blue; the Pen button is on');
    check(await page.$eval('#pen-tog', b => getComputedStyle(b).backgroundColor) === 'rgb(228, 233, 251)', 'active = light blue (#e4e9fb)');
    check(await page.$eval('#pen-finger', b => b.getAttribute('aria-pressed')) === 'false' && await page.$eval('#scr-test', e => e.classList.contains('finger-scrolls')), '"✋ Finger draws" off when nothing is saved');
    check(await page.$eval('#pen-undo', b => b.getAttribute('aria-disabled')) === 'true' && await page.$eval('#pen-redo', b => b.getAttribute('aria-disabled')) === 'true', 'Undo / Redo look off with nothing to do');

    console.log('[colours, widths, highlighter under the ink]');
    await page.click('#pen-bar [data-pc="black"]'); await line(60, 160, 260, false);
    await page.click('#pen-bar [data-pc="yellow"]'); await page.click('#pen-bar [data-pw="2"]'); await line(190, 100, 120, true);
    const mid = await page.evaluate(([x, y]) => { const c = document.querySelector('canvas.pen-cv'), r = window.devicePixelRatio || 1, d = c.getContext('2d').getImageData(Math.round(x * r), Math.round(y * r), 1, 1).data; return [...d]; }, [190, 160]);
    check(mid[0] < 60 && mid[1] < 60 && mid[3] > 200, 'where yellow crosses black, the pixel stays black: the highlighter is under the ink (' + mid.join(',') + ')');
    const thick = await page.evaluate(([x, y]) => { const c = document.querySelector('canvas.pen-cv'), r = window.devicePixelRatio || 1, g = c.getContext('2d'); let n = 0; for (let dx = -30; dx <= 30; dx++) if (g.getImageData(Math.round((x + dx) * r), Math.round(y * r), 1, 1).data[3]) n++; return n; }, [190, 130]);
    check(thick >= 26 && thick <= 32, 'thick highlighter ≈ 28 px wide (' + thick + ' px)');
    const hl = await page.evaluate(([x, y]) => { const c = document.querySelector('canvas.pen-cv'), r = window.devicePixelRatio || 1; return c.getContext('2d').getImageData(Math.round(x * r), Math.round(y * r), 1, 1).data[3]; }, [190, 120]);
    check(hl > 60 && hl < 130, 'highlighter see-through (alpha ' + hl + ' of 255)');
    await page.click('#pen-bar [data-pc="pink"]'); await page.click('#pen-bar [data-pw="1"]'); await line(320, 100, 100, true);
    await page.click('#pen-bar [data-pc="lgreen"]'); await line(360, 100, 100, true);
    await page.click('#pen-bar [data-pc="red"]'); await line(60, 230, 200, false);
    await page.click('#pen-bar [data-pc="green"]'); await line(60, 260, 200, false);
    await page.click('#pen-bar [data-pc="blue"]'); await line(60, 290, 200, false);
    await shot(page, 'r59_pen_bar');

    console.log('[one Pen button]');
    await page.click('#pen-tog');
    check(!(await page.$eval('#pen-bar', b => b.hidden)) && await page.$eval('#pen-tog', b => !b.classList.contains('on') && b.getAttribute('aria-pressed') === 'false' && /Pen off/.test(b.title)) && !(await page.$eval('#scr-test', e => e.classList.contains('pen-on'))),
      'Pen button → off: the bar stays open, slash icon, "Pen off · tap to turn it on"');
    check(await page.$eval('#pen-tog .i-off', e => getComputedStyle(e).display) !== 'none' && await page.$eval('#pen-tog .i-on', e => getComputedStyle(e).display) === 'none', 'the pen-with-a-slash icon shows');
    check(await px() > 1000, 'the drawing stays on screen');
    await page.click('#pen-bar [data-pc="red"]');
    check(await page.$eval('#scr-test', e => e.classList.contains('pen-on')), 'a colour turns the pen on');
    await page.click('#pen-tog'); await page.click('#pen-bar [data-pw="2"]');
    check(await page.$eval('#scr-test', e => e.classList.contains('pen-on')), 'Thick turns it on');
    await page.click('#pen-tog'); await page.click('#pen-bar [data-pt="eraser"]');
    check(await page.$eval('#scr-test', e => e.classList.contains('pen-on')) && await page.$eval('#pen-bar [data-pt="eraser"]', b => b.classList.contains('on')), 'Eraser turns it on (lit)');
    await page.click('#pen-tog');
    check(!(await page.$eval('#pen-bar [data-pt="eraser"]', b => b.classList.contains('on'))), 'pen off → the tool is not lit');
    await page.click('#pen-bar [data-pc="blue"]'); await page.click('#pen-bar [data-pw="1"]');

    console.log('[Undo / Redo]');
    const n0 = await px();
    await line(60, 330, 200, false); const n1 = await px();
    await line(60, 360, 200, false); const n2 = await px();
    await page.click('#pen-undo'); const u1 = await px();
    check(Math.abs(u1 - n1) < 30 && await page.$eval('#pen-redo', b => b.getAttribute('aria-disabled')) === 'false', 'Undo → the last stroke goes; Redo ready');
    await page.click('#pen-redo');
    check(Math.abs((await px()) - n2) < 30, 'Redo → it comes back');
    await page.click('#pen-undo'); await line(60, 400, 120, false);
    check(await page.$eval('#pen-redo', b => b.getAttribute('aria-disabled')) === 'true', 'a new stroke empties Redo');
    await page.click('#pen-bar [data-pt="clear"]'); check((await px()) === 0, 'Clear drawing → empty');
    await page.click('#pen-undo'); const cu = await px(); check(cu > n0, 'Undo brings the drawing back');
    await page.click('#pen-redo'); check((await px()) === 0, 'Redo clears it again');
    await page.click('#pen-undo');
    let hist = 0; for (let i = 0; i < 65; i++) { await page.mouse.move(cb.x + 500, cb.y + 100 + i * 2); await page.mouse.down(); await page.mouse.move(cb.x + 520, cb.y + 100 + i * 2); await page.mouse.up(); }
    for (let i = 0; i < 70; i++) { if (await page.$eval('#pen-undo', b => b.getAttribute('aria-disabled')) === 'true') break; await page.click('#pen-undo'); hist++; }
    check(hist === 60, 'Undo history capped at 60 (' + hist + ')');

    console.log('[Select + Delete]');
    await page.click('#pen-bar [data-pt="select"]');
    check(await page.$eval('#pen-del', b => b.hidden), 'Delete hidden until something is selected');
    await page.mouse.move(cb.x + 40, cb.y + 140); await page.mouse.down();
    for (const [x, y] of [[340, 140], [340, 185], [40, 185], [40, 140]]) await page.mouse.move(cb.x + x, cb.y + y, { steps: 4 });
    await page.mouse.up(); await sleep(80);
    const delPos = await page.$$eval('#pen-bar > *', a => a.map(e => e.getAttribute('aria-label')).filter(Boolean));
    check(!(await page.$eval('#pen-del', b => b.hidden)) && delPos.indexOf('Delete') === delPos.indexOf('Select') + 1 && delPos.indexOf('Undo') === delPos.indexOf('Delete') + 1, 'a loop around a stroke → Delete shows between Select and Undo');
    const d0 = await px(); await page.click('#pen-del'); check((await px()) < d0, 'Delete removes the selected stroke');

    console.log('[per question]');
    await page.click('#btn-next'); await sleep(300);
    check(await page.$eval('#pen-undo', b => b.getAttribute('aria-disabled')) === 'true' && await page.$eval('#pen-redo', b => b.getAttribute('aria-disabled')) === 'true', 'next question → Undo / Redo empty');
    await page.click('#tool-pen');
    check(await page.$eval('#pen-bar', b => b.hidden) && !(await page.$eval('#scr-test', e => e.classList.contains('pen-on'))), 'the top Pen tool closes the bar (pen off)');
    await page.context().close();

    console.log('[students have no pen]');
    G.sheets.Assignments.rows.push(['T10', SAT, 'M1', 'Yes', '']);
    const { page: sp } = await E.newPage('desktop1280');
    await H.login(sp, E.url, 'T10'); await sp.waitForSelector('#hero-start'); await sp.click('#hero-start'); await sp.waitForSelector('#btn-begin'); await sp.click('#btn-begin'); await sp.waitForSelector('#qwrap .q.on');
    check(!(await sp.isVisible('#tool-pen')) && !(await sp.isVisible('#pen-bar')), 'student test screen: no Pen tool, no bar');
    await sp.context().close();
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
