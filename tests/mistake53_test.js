// #53 part 3 (v1.18, copied from SAT Math Lib #68): on the teacher go-over screen a "Mistake" select next to Details (one
// student) or a popover for a class (each member + "Set all"); saved at once + Undo; keys 1–7; an optional short note; only
// on wrong or blank answers. List = Settings mistake_types. Students see the tags on their result page (a label on the
// question + "Teacher's notes" under Types of mistakes); the teacher result page and the Sheet's Report tab show them too.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot, waitMath } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-53-MK';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC);
  const A1 = submitSat(G, 'T03'), A2 = submitSat(G, 'T10');
  G.call('teacherCreateClass', [TC.toLowerCase(), { name: 'MK53', codes: ['T03', 'T10'] }]);
  const fd = A1.fd, Q = (p, n) => fd.questions.find(q => q.part === p && q.display_no === n);
  const resp = (sid, qid) => G.table('Responses').find(r => r.session_id === sid && r.qid === qid);
  const types = String(G.table('Settings').find(r => r.key === 'mistake_types').value).split(/\s*;\s*/);
  try {
    console.log('[data]');
    const hd = G.sheets.Responses.rows[0];
    check(['mistake_type', 'mistake_note', 'tagged_by', 'tagged_at'].every(h => hd.indexOf(h) >= 0) && hd.indexOf('mistake_type') > hd.indexOf('left_sec'), 'Responses: mistake_type, mistake_note, tagged_by, tagged_at at the end');
    check(types.length === 7 && types[0] === 'Concept Gap' && types[3] === 'Careless Calculation' && types[6] === 'Not A Mistake', 'Settings mistake_types = SAT Math Lib\'s 7 (' + types.join('; ') + ')');
    let err = ''; try { G.call('teacherTagMistake', [TC.toLowerCase(), A1.sid, Q('RW1', 2).qid, 'Careless Calculation']); } catch (e) { err = e.message; }
    check(/wrong or blank/.test(err), 'a right answer cannot be tagged ("' + err + '")');
    err = ''; try { G.call('teacherTagMistake', [TC.toLowerCase(), A1.sid, Q('RW1', 1).qid, 'Lazy']); } catch (e) { err = e.message; }
    check(/Unknown mistake type/.test(err), 'a type not in the list is refused');
    err = ''; try { G.call('teacherTagMistake', ['T03', A1.sid, Q('RW1', 1).qid, 'Careless Calculation']); } catch (e) { err = e.message; }
    check(!!err, 'a student code cannot tag');

    console.log('[one student: the select next to Details]');
    const { page } = await E.newPage('desktop1280');
    await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card');
    await page.click(`#t-list .t-open[data-sid="${A1.sid}"]`); await page.waitForSelector('#scr-result.on .rgrid');
    await page.click(`#result-body .rgrid .rcell[data-qid="${Q('M1', 1).qid}"]`); await page.waitForSelector('#scr-test.going #go-show'); await sleep(200);
    check(await page.$eval('#view-bar .go-end', e => !!e.querySelector('.go-mk #go-mt') && e.lastElementChild.id === 'go-det'), 'wrong answer: "Mistake [select]" right before Details');
    const opts = await page.$$eval('#go-mt option', a => a.map(o => o.textContent));
    check(opts[0] === '— choose a mistake type —' && opts[4] === '4 · Careless Calculation' && opts.length === 8, 'the 7 types with their keys 1–7 (' + opts.slice(1).join(' | ') + ')');
    await page.selectOption('#go-mt', 'Careless Calculation'); await sleep(250);
    let r = resp(A1.sid, Q('M1', 1).qid);
    check(r.mistake_type === 'Careless Calculation' && r.tagged_by === 'teacher' && !!r.tagged_at, 'picked → saved at once (Responses: Careless Calculation · teacher · ' + String(r.tagged_at).slice(0, 16) + ')');
    check(!!(await page.$('#view-bar .go-mk-ok')) && !!(await page.$('#go-mt-undo')), '"Saved ✓ · Undo"');
    await shot(page, 'r53_mistake_select');
    await page.click('#go-mt-undo'); await sleep(250);
    check(resp(A1.sid, Q('M1', 1).qid).mistake_type === '' && await page.$eval('#go-mt', s => s.value) === '', 'Undo → back to no type (Sheet + screen)');
    await page.click('#qwrap'); await page.keyboard.press('3'); await sleep(250);
    check(resp(A1.sid, Q('M1', 1).qid).mistake_type === 'Misread A Detail' && await page.$eval('#go-mt', s => s.value) === 'Misread A Detail', 'key 3 → Misread A Detail');
    await page.fill('#go-mt-note', 'read 4 as 9'); await page.keyboard.press('Enter'); await sleep(300);
    check(resp(A1.sid, Q('M1', 1).qid).mistake_note === 'read 4 as 9' && resp(A1.sid, Q('M1', 1).qid).mistake_type === 'Misread A Detail', 'a short note is saved with it ("read 4 as 9"); typing in it does not change the type');
    await page.click('#go-next, #btn-next').catch(() => {}); await sleep(250);         // next wrong question (Wrong only)
    await page.keyboard.press('4'); await sleep(250);
    const q2 = await page.evaluate(() => document.querySelector('#view-bar .go-id b').textContent);
    check(q2 !== 'M1-01' && G.table('Responses').filter(x => x.session_id === A1.sid && x.mistake_type === 'Careless Calculation').length === 1, 'next question (' + q2 + '): key 4 → Careless Calculation');
    await page.uncheck('#go-wrong'); await sleep(300);
    // a right question: no select
    const right = Q('M1', 2);
    for (let i = 0; i < 6 && (await page.evaluate(() => document.querySelector('#view-bar .go-id b').textContent)) !== 'M1-02'; i++) { await page.click('#btn-back'); await sleep(150); }
    check((await page.evaluate(() => document.querySelector('#view-bar .go-id b').textContent)) === 'M1-02' && !(await page.$('#go-mt')), 'a right answer (M1-02): no Mistake select');
    await page.keyboard.press('1'); await sleep(200);
    check(!resp(A1.sid, right.qid).mistake_type, 'key 1 on a right answer does nothing');
    void A2;

    console.log('[teacher result page after Back]');
    await page.click('#btn-view-back'); await page.waitForSelector('#scr-result.on .rgrid'); await sleep(600);
    check(await page.$$eval('#result-body .rgrid .rcell.has-mt', a => a.length) === 2 && /Your notes/.test(await page.$eval('#result-body .res-tt', e => e.textContent)), 'the result page behind refreshes: 2 tagged cells + "Your notes (mistake types)"');
    await page.context().close();

    console.log('[class: popover + Set all]');
    const { page: cp } = await E.newPage('desktop1280');
    await H.login(cp, E.url, TC.toLowerCase()); await cp.waitForSelector('#scr-teacher.on .t-card');
    await cp.click('#t-tab-cl'); await cp.waitForSelector('#t-classes .cl-open'); await cp.click('#t-classes .cl-open'); await cp.waitForSelector('#scr-result.on .cls-page');
    const cq = Q('M1', 5);
    await cp.click(`.cls-go .qchip[data-qid="${cq.qid}"]`); await cp.waitForSelector('#scr-test.going #go-show'); await sleep(200);
    check(/2 students · 0 tagged/.test(await cp.$eval('#go-mk-b', b => b.textContent)), 'class, both wrong: "Mistakes · 2 students · 0 tagged ▾"');
    await cp.click('#go-mk-b'); await cp.waitForSelector('#go-mkpop:not([hidden]) .go-mkr');
    const rowsTxt = await cp.$$eval('#go-mkpop .go-mkr b', a => a.map(b => b.textContent));
    check(rowsTxt.join() === 'SAT Only,Tenth Sat,Set all to', 'popover: each member + their answer + a select, and "Set all to" (' + rowsTxt.join(' · ') + ')');
    await cp.selectOption('#go-mkall', 'Wrong Input/Format'); await sleep(400);
    check(resp(A1.sid, cq.qid).mistake_type === 'Wrong Input/Format' && resp(A2.sid, cq.qid).mistake_type === 'Wrong Input/Format' && /2 tagged/.test(await cp.$eval('#go-mk-b', b => b.textContent)), 'Set all → both rows in one call; "2 tagged"');
    await shot(cp, 'r53_mistake_class');
    await cp.selectOption('#go-mkpop select[data-mi="1"]', 'Others'); await sleep(300);
    check(resp(A2.sid, cq.qid).mistake_type === 'Others' && resp(A1.sid, cq.qid).mistake_type === 'Wrong Input/Format', 'one member changed alone (Tenth Sat → Others)');
    await cp.click('#qwrap'); await sleep(100);
    check(await cp.$eval('#go-mkpop', p => p.hidden), 'a click outside closes the popover');
    await cp.keyboard.press('2'); await sleep(200);
    check(resp(A1.sid, cq.qid).mistake_type === 'Wrong Input/Format', 'keys 1–7 do nothing on a class (the popover is the way)');
    await cp.click('#btn-view-back'); await cp.waitForSelector('#scr-result.on .cls-page'); await sleep(600);
    await cp.click('.cls-tabs [data-tab="grid"]'); await sleep(200);
    check((await cp.$$eval('.cls-grid .cg-mt', a => a.map(x => x.textContent))).filter(t => t === 'Input/format' || t === 'Other').length >= 2, 'class grid: the tags next to the answers');
    await cp.context().close();

    console.log('[the student sees the tags]');
    const { page: sp } = await E.newPage('desktop1280');
    await H.login(sp, E.url, 'T03'); await sp.waitForSelector('#scr-home.on .hz-tiles');
    await sp.click('#home-list button:has-text("View result")'); await sp.waitForSelector('#scr-result.on .rgrid');
    const tt = await sp.$eval('#result-body .res-tt', e => e.innerText.replace(/\s+/g, ' '));
    check(/^Teacher's notes/.test(tt) && /Misread ×1 M1-01 M1-01: read 4 as 9/.test(tt) && /Careless ×1 M1-03 /.test(tt) && /Input\/format ×1/.test(tt) && /M1-01: read 4 as 9/.test(tt), 'Types of mistakes → "' + tt + '"');
    const chipTags = await sp.$$eval('#result-body .skill .qchip .qc-mt', a => a.map(x => x.textContent));
    check(chipTags.indexOf('Misread') >= 0 && chipTags.indexOf('Careless') >= 0, 'question list (skills): a label on the tagged questions (' + chipTags.join(', ') + ')');
    check(await sp.$$eval('#result-body .rgrid .rcell.has-mt', a => a.length) === 3, 'the review grid marks the 3 tagged questions');
    const tO = await sp.$$eval('#result-body .res-types tr', a => a.length);
    check(tO >= 5, 'the automatic types stay (' + tO + ' rows)');
    await sp.$eval('#result-body .res-tt', e => e.scrollIntoView({ block: 'center' })); await sleep(150);
    await shot(sp, 'r53_student_tags');
    const stuR = G.call('getResult', ['T10', A2.sid]);
    check(stuR.teacher_tags.length === 1 && stuR.teacher_tags[0].short === 'Other' && !JSON.stringify(stuR).includes('tagged_by'), 'Tenth Sat: only her own tag (Other ×1)');
    // a re-grade that makes a tagged answer right hides the tag
    await sp.context().close();

    console.log('[Report tab in the Sheet]');
    G.ctx.refreshReportList_();
    G.ctx.renderReport_(G.sheets.Report._proxy, A1.sid);
    const rr = G.sheets.Report.rows.map(r => (r || []).map(v => String(v === undefined ? '' : v)));
    const hi = rr.findIndex(r => r[5] === 'Mistake (teacher)');
    const m1 = rr.find(r => r[1] === 'M1 1');
    check(hi > 0 && m1 && m1[5] === 'Misread A Detail — read 4 as 9', 'Report tab: "Mistake (teacher)" column in Wrong and blank answers (M1 1 → "' + (m1 ? m1[5] : '') + '")');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
