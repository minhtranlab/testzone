// #59 part 2 (v1.19): teacher go-over only — one screen of blank paper under each question (both panes of a split screen),
// the pen draws on it; the go-over top bar folds to one thin line (chevron), remembered in this browser. Students unchanged.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-59-PAP';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC); submitSat(G, 'T03');
  const fd = G.ctx.formData_(SAT), m1 = fd.questions.find(q => q.part === 'M1' && q.display_no === 1), rw = fd.questions.find(q => q.part === 'RW1' && q.display_no === 1);
  const open = async (page, qid) => { await page.click('#btn-view-back').catch(() => {}); await page.waitForSelector('#scr-result.on .rgrid'); await page.click(`#result-body .rgrid .rcell[data-qid="${qid}"]`); await page.waitForSelector('#scr-test.going #go-show'); await waitMath(page); await sleep(250); };
  const ink = p => p.$eval('canvas.pen-cv', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  try {
    const { page, ctx } = await E.newPage('ipad');
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card'); await page.click('.t-open'); await page.waitForSelector('#scr-result.on .rgrid');
    await open(page, m1.qid);

    console.log('[blank paper]');
    const vh = await page.evaluate(() => innerHeight);
    const one = await page.$eval('#qwrap .q.on', q => ({ after: parseFloat(getComputedStyle(q, '::after').height), split: q.classList.contains('split') }));
    const tm = await page.$eval('#tmain', t => ({ sh: t.scrollHeight, ch: t.clientHeight }));
    check(!one.split && Math.abs(one.after - vh) <= 2 && tm.sh - tm.ch > 0.6 * vh, 'Math question: one screen of white space under it (' + Math.round(one.after) + ' px; the page scrolls ' + (tm.sh - tm.ch) + ' px)');
    await page.$eval('#tmain', t => { t.scrollTop = t.scrollHeight; }); await sleep(200);
    await page.click('#tool-pen'); await sleep(150);
    await page.click('#pen-bar [data-pc="red"]');
    const cv = await (await page.$('canvas.pen-cv')).boundingBox(), k0 = await ink(page);
    await page.mouse.move(cv.x + 80, cv.y + cv.height - 120); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(cv.x + 80 + i * 30, cv.y + cv.height - 120 + (i % 2) * 8); await page.mouse.up(); await sleep(100);
    const nothing = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.tagName === 'CANVAS' || !e.closest('.ch, .stem')); }, [cv.x + 200, cv.y + cv.height - 120]);
    check(await ink(page) > k0 + 100 && nothing, 'scrolled down: the pen writes on the blank paper (the layer covers it)');
    await shot(page, 'r59_blank_paper_ipad');
    await page.click('#pen-tog');

    await open(page, rw.qid);
    const sp = await page.$eval('#qwrap .q.on', q => ({ split: q.classList.contains('split'), a: parseFloat(getComputedStyle(q.querySelector('.q-pass'), '::after').height), b: parseFloat(getComputedStyle(q.querySelector('.q-side'), '::after').height) }));
    check(sp.split && Math.abs(sp.a - vh) <= 2 && Math.abs(sp.b - vh) <= 2, 'split question: white space under the passage and under the question (' + Math.round(sp.a) + ' / ' + Math.round(sp.b) + ' px)');

    console.log('[fold the top bar]');
    const h0 = await page.$eval('#view-bar', b => b.getBoundingClientRect().height);
    check(await page.$eval('#go-fold', b => b.title === 'Fold the top bar' && b.getAttribute('aria-expanded') === 'true'), 'a small chevron at the right of the top bar ("Fold the top bar")');
    const t0 = await page.$eval('#tmain', t => t.getBoundingClientRect().top);
    await page.click('#go-fold'); await sleep(150);
    const f = await page.$eval('#view-bar', b => ({ h: b.getBoundingClientRect().height, vis: [...b.children].filter(c => c.offsetParent !== null).map(c => c.id || c.className) }));
    const t1 = await page.$eval('#tmain', t => t.getBoundingClientRect().top);
    check(f.h <= 24 && f.vis.join() === 'go-fold' && t1 < t0 - (h0 - 30), 'folded → one thin line with the chevron (' + Math.round(h0) + ' → ' + Math.round(f.h) + ' px), the question moves up ' + Math.round(t0 - t1) + ' px');
    check(await page.evaluate(() => localStorage.getItem('tz_go_fold')) === '1' && await page.$eval('#go-fold', b => b.title === 'Open the top bar'), 'remembered in this browser; "Open the top bar"');
    await page.click('#btn-next'); await sleep(250);
    check(await page.$eval('#scr-test', s => s.classList.contains('fold-top')) && (await page.$eval('#view-bar', b => b.getBoundingClientRect().height)) <= 24, 'next question: still folded');
    await shot(page, 'r59_fold_ipad');
    await page.click('#go-fold'); await sleep(150);
    check((await page.$eval('#view-bar', b => b.getBoundingClientRect().height)) > 40 && await page.isVisible('#go-det') && await page.evaluate(() => localStorage.getItem('tz_go_fold')) === '', 'chevron again → open (Details back), kept open');
    await page.click('#go-fold'); await page.click('#btn-view-back'); await page.waitForSelector('#scr-result.on .rgrid');
    await open(page, m1.qid);
    check(await page.$eval('#scr-test', s => s.classList.contains('fold-top')), 'leave + come back: still folded');
    await page.click('#go-fold');
    await ctx.close();

    console.log('[students: no paper, no fold]');
    G.sheets.Assignments.rows.push(['T10', SAT, 'M1', 'Yes', '']);
    const { page: st } = await E.newPage('ipad');
    await H.login(st, E.url, 'T10'); await st.waitForSelector('#hero-start'); await st.click('#hero-start'); await st.waitForSelector('#btn-begin'); await st.click('#btn-begin'); await st.waitForSelector('#qwrap .q.on');
    const sa = await st.$eval('#qwrap .q.on', q => getComputedStyle(q, '::after').content);
    check((sa === 'none' || sa === 'normal') && !(await st.$('#go-fold')), 'student test screen: no blank paper, no fold button');
    await st.context().close();
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
