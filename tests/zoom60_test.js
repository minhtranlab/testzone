// #60 (v1.19.1) part 2 + 3: A− / A+ zoom on the teacher go-over (SML #126: the ink stays on what it was drawn on, remembered on
// this device) and tap-to-zoom figures (Math Gym #68: go-over + review after the test; never in a live test, not with the pen on).
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-60-ZOOM';
const FIG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="#fff" stroke="#333"/><path d="M20 180 L120 40 L220 120 L300 30" stroke="#1f5fd6" stroke-width="4" fill="none"/><text x="20" y="30" font-size="18">Figure 60</text></svg>').toString('base64');

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC);
  const fd = G.ctx.formData_(SAT), m1 = fd.questions.find(q => q.part === 'M1' && q.display_no === 1), m2q = fd.questions.find(q => q.part === 'M1' && q.display_no === 2), rw = fd.questions.find(q => q.part === 'RW1' && q.display_no === 1);
  m1.figures = (m1.figures || []).concat([{ src: FIG, alt: 'Figure 60', position: 'after_stem', width: 320 }]);   // a figure on M1 Q1 (all screens)
  submitSat(G, 'T03');
  const open = async (page, qid) => { await page.click('#btn-view-back').catch(() => {}); await page.waitForSelector('#scr-result.on .rgrid'); await page.click(`#result-body .rgrid .rcell[data-qid="${qid}"]`); await page.waitForSelector('#scr-test.going #go-show, #scr-test.going .go-key'); await waitMath(page); await sleep(300); };
  // ink pixels in a box around a screen point (the pen canvas)
  const inkAt = (page, x, y, r = 9) => page.$eval('canvas.pen-cv', (c, [x, y, r]) => { const b = c.getBoundingClientRect(), k = c.width / b.width, g = c.getContext('2d');
    const d = g.getImageData(Math.round((x - b.left - r) * k), Math.round((y - b.top - r) * k), Math.round(2 * r * k), Math.round(2 * r * k)).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; }, [x, y, r]);
  const centre = (page, sel) => page.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
  const scribble = async (page, p) => { await page.mouse.move(p.x - 6, p.y - 6); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(p.x - 6 + (i % 2) * 12, p.y - 6 + i * 1.5); await page.mouse.up(); await sleep(80); };
  const zoomVal = page => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--z').trim());
  try {
    const { page, ctx } = await E.newPage('desktop1280');
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card'); await page.click('.t-open'); await page.waitForSelector('#scr-result.on .rgrid');
    await open(page, m1.qid);

    console.log('[A− / A+ on the go-over bar]');
    check(await page.$eval('#view-bar', b => !!b.querySelector('#gz-out') && !!b.querySelector('#gz-in') && b.querySelector('#gz-reset').textContent === '100%'), 'the go-over bar has A− · 100% · A+');
    await page.click('#tool-pen'); await sleep(150); await page.click('#pen-bar [data-pc="red"]');
    const b0 = await centre(page, '.q.on .ch-row[data-l="B"] .ltr');
    await scribble(page, b0);
    check(await inkAt(page, b0.x, b0.y) > 15, 'ink on choice B\'s letter at 100 %');
    for (let i = 0; i < 4; i++) { await page.click('#gz-in'); await sleep(60); }
    await page.$eval('.q.on .ch-row[data-l="B"]', e => e.scrollIntoView({ block: 'center' })); await sleep(250);
    const b1 = await centre(page, '.q.on .ch-row[data-l="B"] .ltr');
    check(await zoomVal(page) === '1.4' && await page.textContent('#gz-reset') === '140%' && b1.w > b0.w * 1.3 && (Math.abs(b1.x - b0.x) > 20 || Math.abs(b1.y - b0.y) > 20), 'A+ ×4 → 140 %: the whole question is bigger (B ' + Math.round(b0.x) + ',' + Math.round(b0.y) + ' → ' + Math.round(b1.x) + ',' + Math.round(b1.y) + ')');
    const k1 = await inkAt(page, b1.x, b1.y, 12), kOld = await inkAt(page, b0.x, b0.y, 6);
    check(k1 > 15 && k1 > kOld, 'the ink followed: still on choice B\'s letter (' + k1 + ' ink pixels there, ' + kOld + ' at the old spot)');
    check(await page.evaluate(() => localStorage.getItem('tz_go_zoom')) === '1.4', 'remembered on this device (tz_go_zoom = 1.4)');
    const fz = await page.$eval('.q.on .q-fig img', i => i.getBoundingClientRect().width);
    check(fz > 320 * 1.3, 'figures grow too (' + Math.round(fz) + ' px wide)');
    await shot(page, 'r60_goover_zoom');
    await page.click('#pen-tog');                                         // pen off (drawing stays)
    for (let i = 0; i < 9; i++) await page.click('#gz-in').catch(() => {});
    check(await zoomVal(page) === '2' && await page.$eval('#gz-in', b => b.disabled), 'A+ stops at 200 %');
    for (let i = 0; i < 14; i++) await page.click('#gz-out').catch(() => {});
    check(await zoomVal(page) === '0.8' && await page.$eval('#gz-out', b => b.disabled), 'A− stops at 80 %');
    await page.click('#gz-reset'); await sleep(100);
    check(await zoomVal(page) === '1' && await page.evaluate(() => localStorage.getItem('tz_go_zoom')) === '1', '100% → back to 100 %');
    await page.click('#gz-in'); await page.click('#gz-in'); await sleep(100);
    await page.click('#btn-next'); await sleep(300);
    check(await zoomVal(page) === '1.2' && await page.textContent('#gz-reset') === '120%', 'next question: still 120 %');
    await open(page, rw.qid);
    check(await zoomVal(page) === '1.2', 'leave the go-over and come back: still 120 %');

    console.log('[split question: the ink stays on the passage word]');
    await page.click('#gz-reset'); await sleep(200);
    await page.click('#tool-pen'); await sleep(150);
    const pass = async () => page.$eval('.q.on .q-pass', p => { const e = p.firstElementChild, r = e.getBoundingClientRect(); return { l: r.left, t: r.top }; });
    const p0 = await pass(), w0 = { x: p0.l + 60, y: p0.t + 12 };
    await scribble(page, w0);
    check(await inkAt(page, w0.x, w0.y) > 15, 'ink on the passage at 100 %');
    await page.click('#gz-in'); await page.click('#gz-in'); await page.click('#gz-in'); await sleep(300);
    const p1 = await pass(), w1 = { x: p1.l + 60 * 1.3, y: p1.t + 12 * 1.3 };
    const kp = await inkAt(page, w1.x, w1.y, 12);
    check(kp > 15, 'zoom 130 %: the ink is still on the same spot of the passage (' + kp + ' ink pixels; ' + Math.round(w0.x) + ',' + Math.round(w0.y) + ' → ' + Math.round(w1.x) + ',' + Math.round(w1.y) + ')');
    await shot(page, 'r60_goover_zoom_split');
    await page.click('#pen-tog'); await page.click('#gz-reset');

    console.log('[tap a figure (go-over)]');
    await open(page, m1.qid); await sleep(200);
    await page.click('.q.on .q-fig img'); await sleep(200);
    check(await page.isVisible('#figz.on') && await page.$eval('#figz-img', i => i.src.startsWith('data:image/svg')), 'tap the figure → full screen');
    await shot(page, 'r60_figure_zoom');
    const im = await (await page.$('#figz-img')).boundingBox();
    await page.mouse.click(im.x + im.width / 2, im.y + im.height / 2); await page.mouse.click(im.x + im.width / 2, im.y + im.height / 2); await sleep(150);
    check(/scale\(2\.5\)/.test(await page.$eval('#figz-img', i => i.style.transform)) && await page.isVisible('#figz.on'), 'double-tap → 250 % (still open)');
    await page.mouse.move(im.x + im.width / 2, im.y + im.height / 2); await page.mouse.wheel(0, 200); await sleep(100);
    check(/scale\(2\.1/.test(await page.$eval('#figz-img', i => i.style.transform)), 'wheel / pinch → zoom changes (' + await page.$eval('#figz-img', i => i.style.transform) + ')');
    await page.keyboard.press('Escape'); await sleep(100);
    check(!(await page.isVisible('#figz.on')) && await page.isVisible('#scr-test.going'), 'Esc closes (the go-over stays)');
    await page.click('.q.on .q-fig img'); await sleep(150); await page.click('#figz-x'); await sleep(100);
    check(!(await page.isVisible('#figz.on')), '✕ closes');
    await page.click('.q.on .q-fig img'); await sleep(150); await page.mouse.click(10, 300); await sleep(100);
    check(!(await page.isVisible('#figz.on')), 'a tap outside the picture closes');
    await page.click('#tool-pen'); await sleep(150);
    const fb = await (await page.$('.q.on .q-fig img')).boundingBox();
    await page.mouse.click(fb.x + 40, fb.y + 40); await sleep(150);
    check(!(await page.isVisible('#figz.on')), 'pen on: a tap on the figure draws, no full screen');
    await page.click('#pen-tog');
    await ctx.close();

    console.log('[students: review after the test yes, live test no, no A− / A+]');
    const { page: st, ctx: sc } = await E.newPage('ipad');
    await st.addInitScript(() => { try { localStorage.setItem('tz_go_zoom', '1.6'); } catch (e) {} });
    await H.login(st, E.url, 'T03'); await st.waitForSelector('#home-list');
    await st.click('text=View result'); await st.waitForSelector('#scr-result.on .rgrid');
    await st.click(`#result-body .rgrid .rcell[data-qid="${m1.qid}"]`); await st.waitForSelector('#scr-test.on.viewing #qwrap .q.on'); await sleep(400);
    check(!(await st.$('#gz-in')) && await zoomVal(st) === '1', 'student review: no A− / A+, the teacher zoom of this device is not used (100 %)');
    await st.click('.q.on .q-fig img'); await sleep(200);
    check(await st.isVisible('#figz.on'), 'student review after the test: tap the figure → full screen');
    await shot(st, 'r60_figure_zoom_review_ipad');
    await st.click('#figz-x'); await sc.close();
    G.sheets.Assignments.rows.push(['T10', SAT, 'M1', 'Yes', '']);
    const { page: lt, ctx: lc } = await E.newPage('ipad');
    await H.login(lt, E.url, 'T10'); await lt.waitForSelector('#hero-start'); await lt.click('#hero-start'); await lt.waitForSelector('#btn-begin'); await lt.click('#btn-begin'); await lt.waitForSelector('#qwrap .q.on .q-fig img'); await sleep(300);
    await lt.click('.q.on .q-fig img'); await sleep(250);
    check(!(await lt.isVisible('#figz.on')) && !(await lt.$('#figz.on')) && !(await lt.$('#gz-in')), 'live test: a tap on the figure does nothing (Bluebook has no such zoom), no A− / A+');
    await lc.close();
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
