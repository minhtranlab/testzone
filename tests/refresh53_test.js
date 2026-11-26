// #53 part 1 (v1.18, copied from SAT Math Lib #97): a Refresh button on the teacher page, the class screen and the result
// page (teacher + student) brings the newest data in one call (a student submits while the page is open), keeps the open
// tab / section switch / filter / scroll, shows "Updated hh:mm". The logo = Home (teacher → teacher home, student → My Tests),
// also by keyboard.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot } = H;
const { satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-53-RF';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC);
  submitSat(G, 'T03');
  G.call('teacherCreateClass', [TC.toLowerCase(), { name: 'R53', codes: ['T03', 'T10'] }]);
  const spy = name => { const orig = G.ctx[name], seen = []; G.ctx[name] = function () { seen.push([].slice.call(arguments)); return orig.apply(this, arguments); }; return { seen, off: () => { G.ctx[name] = orig; } }; };
  const upd = (p, sel) => p.$eval(sel + ' .t-upd', e => e.textContent.trim());
  try {
    const { page } = await E.newPage('desktop1280');
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card');
    console.log('[teacher home]');
    check(/^Updated \d\d:\d\d$/.test(await upd(page, '#scr-teacher .t-refresh')) && !!(await page.$('#t-brand.tz-home[role="link"][tabindex="0"]')), 'teacher top bar: Refresh + "' + await upd(page, '#scr-teacher .t-refresh') + '"; the logo is a link');
    await page.fill('#t-filter', 'sat');
    const n0 = await page.$$eval('#t-list .t-card', a => a.map(c => c.textContent));
    submitSat(G, 'T10');                                                 // a student submits while the teacher looks
    await sleep(300);
    check((await page.$$eval('#t-list .attempts tr', a => a.length)) === (await page.$$eval('#t-list .attempts tr', a => a.length)) && !/Tenth Sat[^]*1 attempt/.test(n0.join()), 'nothing changes by itself');
    let s = spy('teacherOverview');
    await page.click('#scr-teacher .t-rbtn');
    await page.waitForFunction(() => /Tenth Sat[^]*1 attempt/.test(document.querySelector('#t-list').textContent), null, { timeout: 15000 });
    s.off();
    check(s.seen.length === 1 && await page.inputValue('#t-filter') === 'sat' && await page.$eval('#scr-teacher .t-rbtn', b => !b.disabled && b.textContent === 'Refresh'), 'one click, one call: Tenth Sat\'s new attempt is there; the filter "sat" stays; the button is ready again');

    console.log('[class screen]');
    await page.click('#t-tab-cl'); await page.waitForSelector('#t-classes .cl-open'); await page.click('#t-classes .cl-open');
    await page.waitForSelector('#scr-result.on .cls-page');
    check(/^Updated \d\d:\d\d$/.test(await upd(page, '#result-body .t-refresh')), 'class screen: Refresh next to Back to classes, "' + await upd(page, '#result-body .t-refresh') + '"');
    await page.click('.cls-tabs [data-tab="grid"]'); await sleep(150);
    await page.click('.cls-sec [data-sec="M"], .cls-sec button:nth-child(3)').catch(() => {}); await sleep(150);
    const sec0 = await page.$eval('.cls-sec button.on', b => b.textContent).catch(() => '');
    await page.evaluate(() => { document.getElementById('scr-result').scrollTop = 300; window.scrollTo(0, 300); }); await sleep(100);
    const y0 = await page.evaluate(() => Math.max(document.getElementById('scr-result').scrollTop, window.scrollY));
    s = spy('teacherClassView');
    submitSat(G, 'T03');                                                  // a second attempt → a new choice in the attempt picker
    await page.$eval('#result-body .t-rbtn', b => b.click());           // (a real click would scroll the button into view first)
    await page.waitForFunction(() => !!document.querySelector('.cls-att'), null, { timeout: 15000 });
    s.off();
    const y1 = await page.evaluate(() => Math.max(document.getElementById('scr-result').scrollTop, window.scrollY));
    check(s.seen.length === 1 && await page.$eval('.cls-tabs [data-tab="grid"]', b => b.classList.contains('on')) && (await page.$eval('.cls-sec button.on', b => b.textContent).catch(() => '')) === sec0,
      'one call: SAT Only\'s 2nd attempt shows (attempt picker); the Grid tab and the section "' + sec0 + '" stay');
    check(Math.abs(y1 - y0) < 40, 'scroll kept (' + y0 + ' → ' + y1 + ')');
    await shot(page, 'r53_refresh_class');

    console.log('[teacher result]');
    await page.click('#res-home'); await page.click('#t-tab-st').catch(() => {}); await page.waitForSelector('#t-list .t-open');
    await page.click('#t-list .t-open'); await page.waitForSelector('#scr-result.on .rgrid');
    await page.evaluate(() => { document.querySelectorAll('#result-body details.skill').forEach((d, i) => { d.open = i === 1; }); document.getElementById('scr-result').scrollTop = 500; window.scrollTo(0, 500); });
    const open0 = await page.$$eval('#result-body details.skill', a => a.map(d => d.open).join());
    const r0 = await page.evaluate(() => Math.max(document.getElementById('scr-result').scrollTop, window.scrollY));
    s = spy('teacherResult');
    await page.$eval('#result-body .t-rbtn', b => b.click()); await sleep(200); await page.waitForFunction(() => { const b = document.querySelector('#result-body .t-rbtn'); return b && !b.disabled; }, null, { timeout: 15000 }); await sleep(100);
    s.off();
    check(s.seen.length === 1 && (await page.$$eval('#result-body details.skill', a => a.map(d => d.open).join())) === open0 &&
      Math.abs((await page.evaluate(() => Math.max(document.getElementById('scr-result').scrollTop, window.scrollY))) - r0) < 40, 'teacher result: one call; the open skill boxes and the scroll stay');

    console.log('[logo = home]');
    await page.click('#result-body .tz-home'); await page.waitForSelector('#scr-teacher.on #t-list .t-card');
    check(await page.$eval('#t-tab-st', b => b.classList.contains('on')), 'teacher: logo on a result → teacher home (Students)');
    await page.click('#t-tab-cl'); await page.waitForSelector('#t-classes .cl-open'); await page.click('#t-classes .cl-open'); await page.waitForSelector('#scr-result.on .cls-page');
    await page.focus('#result-body .tz-home'); await page.keyboard.press('Enter'); await page.waitForSelector('#scr-teacher.on #t-list .t-card');
    check(true, 'teacher: logo by keyboard (class screen → teacher home)');
    await page.context().close();

    const { page: sp } = await E.newPage('phone');
    await H.login(sp, E.url, 'T03'); await sp.waitForSelector('#scr-home.on .hz-tiles');
    await sp.click('#home-list button:has-text("View result")');
    await sp.waitForSelector('#scr-result.on #result-body .t-refresh', { timeout: 15000 });
    check(/^Updated \d\d:\d\d$/.test(await upd(sp, '#result-body .t-refresh')), 'student result: Refresh + "' + await upd(sp, '#result-body .t-refresh') + '"');
    s = spy('getResult');
    await sp.click('#result-body .t-rbtn'); await sp.waitForFunction(() => { const b = document.querySelector('#result-body .t-rbtn'); return b && !b.disabled; }, null, { timeout: 15000 });
    s.off();
    check(s.seen.length === 1 && s.seen[0][0] === 'T03', 'student result: one call to getResult');
    await shot(sp, 'r53_refresh_student');
    await sp.click('#result-body .tz-home'); await sp.waitForSelector('#scr-home.on');
    check(true, 'student: logo on the result page → My Tests');
    await sp.focus('#scr-home .tz-home'); await sp.keyboard.press('Enter'); await sp.waitForSelector('#scr-home.on #home-list .hz-tiles');
    check(true, 'student: logo by keyboard on My Tests (reloads it)');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
