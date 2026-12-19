// #59 part 4 (v1.19, adapted from Math Gym tests/t45_profile_test.js): the student profile. Every student name on the
// teacher pages (Students list, class screen, Assign tab, result page header) opens one page (‹ Back = where it came from):
// header, score history (= Sessions, hidden excluded, "not estimated" = a gap), skills across all tests (= Responses),
// mistake types (automatic + the teacher's tags), attempts; Edit name / classes; change the code (every row of every tab).
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep, shot } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-59-PRF';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC);
  const a1 = submitSat(G, 'T03');                                                     // full, half right
  const a2 = submitSat(G, 'T03', null, (q, i, key, wrong) => (i % 3 ? key : wrong));  // full, 2/3 right
  G.sheets.Assignments.rows.push(['T03', SAT, 'M1', 'Yes', '']);
  const a3 = submitSat(G, 'T03', 'M1');                                               // Math Module 1 only → not estimated
  const a4 = submitSat(G, 'T03');                                                     // hidden below
  const sh = G.sheets.Sessions.rows[0];
  G.sheets.Sessions.rows.find(r => r[0] === a4.sid)[sh.indexOf('hidden')] = 'Yes';
  submitSat(G, 'T10');
  G.call('teacherCreateClass', [TC.toLowerCase(), { name: 'PF59', codes: ['T03', 'T10'] }]);
  G.call('teacherCreateClass', [TC.toLowerCase(), { name: 'Other59', codes: ['T10'] }]);
  const wrongQ = G.table('Responses').find(r => r.session_id === a2.sid && String(r.correct) !== '1');
  G.call('teacherTagMistake', [TC.toLowerCase(), a2.sid, wrongQ.qid, 'Careless Calculation', 'sign slip']);
  const tc = TC.toLowerCase();
  try {
    console.log('[server: one call]');
    const p = G.call('teacherStudentProfile', [tc, 'T03']);
    const visible = G.table('Sessions').filter(s => s.student_code === 'T03' && s.hidden !== 'Yes');
    check(p.history.length === 3 && visible.length === 3 && p.history.map(x => x.session_id).join() === [a1.sid, a2.sid, a3.sid].join(), 'score history = the 3 finished attempts in Sessions, oldest first; the hidden one left out');
    check(p.history.every(x => { const s = visible.find(v => v.session_id === x.session_id); return String(s.total_correct) === String(x.right); }), 'right per attempt = Sessions.total_correct');
    check(p.history[0].total > 0 && p.history[1].total > p.history[0].total && p.history[2].total === null && p.history[2].est_math === null, 'estimated total per full test (' + p.history[0].total + ' → ' + p.history[1].total + '); Math Module 1 only → not estimated (a gap)');
    const R = G.table('Responses').filter(r => [a1.sid, a2.sid, a3.sid].includes(r.session_id));
    const sk = p.skills.reduce((x, k) => ({ k: x.k + k.k, t: x.t + k.t }), { k: 0, t: 0 });
    check(sk.t === R.length && sk.k === R.filter(r => String(r.correct) === '1').length, 'skills = Responses of those attempts (' + sk.k + '/' + sk.t + ')');
    check(p.skills.every((k, i) => !i || p.skills[i - 1].pct <= k.pct) && p.skills.some(k => k.trend === 'up' || k.trend === 'down' || k.trend === 'same'), 'weakest first, with a trend');
    const auto = p.auto.reduce((x, t) => x + (t.key === 'LUCKY' ? 0 : t.n), 0), wr = R.filter(r => String(r.correct) !== '1').length + R.filter(r => r.profile === 'SLOW_RIGHT').length;
    check(auto === wr, 'automatic mistake types counted over the 3 tests (' + p.auto.map(t => t.label.split(' ')[0] + ' ' + t.n).join(', ') + ')');
    check(p.tags.length === 1 && p.tags[0].type === 'Careless Calculation' && p.tags[0].n === 1 && p.tags[0].notes[0] === 'sign slip' && p.tags[0].per[1] === 1, 'teacher tags: Careless Calculation ×1 (2nd test), with the note');
    check(p.student.classes.map(c => c.name).join() === 'PF59' && p.last.session_id === a3.sid && p.attempts[0].session_id === a3.sid, 'header: classes PF59, last test = the newest; attempts newest first');
    let err = ''; try { G.call('teacherStudentProfile', ['T03', 'T03']); } catch (e) { err = e.message; }
    check(/Teacher code/.test(err), 'a student code cannot open a profile');

    console.log('[edit: name + classes]');
    const e1 = G.call('teacherStudentEdit', [tc, 'T03', { name: 'Sat Only Renamed', classes: ['PF59', 'OTHER59'] }]);
    const st = () => G.table('Students').find(s => s.student_code === 'T03' || s.student_code === 'T03-NEW');
    check(e1.student.name === 'Sat Only Renamed' && st().name === 'Sat Only Renamed', 'name saved in Students');
    check(/T03/.test(G.table('Classes').find(c => c.name === 'Other59').student_codes) && st().classes === 'PF59, OTHER59', 'added to Other59: the Classes list + the Students.classes mirror');
    G.call('teacherStudentEdit', [tc, 'T03', { classes: ['PF59'] }]);
    check(!/T03/.test(G.table('Classes').find(c => c.name === 'Other59').student_codes) && st().classes === 'PF59', 'removed again');

    console.log('[change the code]');
    const counts = () => Object.fromEntries(Object.keys(G.sheets).map(n => [n, G.sheets[n].rows.length]));
    const before = counts();
    const old = (n) => { const t = G.sheets[n], i = t.rows[0] ? t.rows[0].indexOf('student_code') : -1; return i < 0 ? 0 : t.rows.slice(1).filter(r => String(r[i]).toUpperCase() === 'T03').length; };
    const tabsWith = Object.keys(G.sheets).filter(n => G.sheets[n].rows[0] && G.sheets[n].rows[0].indexOf('student_code') >= 0 && old(n) > 0);
    for (const [bad, why] of [['a b', /3–24 letters/], ['T10', /already used/], [TC, /teacher code/], ['T03', /same code/]]) {
      err = ''; try { G.call('teacherStudentRename', [tc, 'T03', bad]); } catch (e) { err = e.message; } check(why.test(err), 'refused: "' + bad + '" (' + err.replace(/^FORM: /, '') + ')');
    }
    const rn = G.call('teacherStudentRename', [tc, 'T03', 't03-new']);
    const after = counts();
    check(JSON.stringify(before) === JSON.stringify(after), 'row counts of every tab unchanged');
    check(Object.keys(G.sheets).every(n => old(n) === 0) && tabsWith.length >= 4, '0 rows left with the old code (' + tabsWith.join(', ') + ' had some)');
    check(rn.student.code === 'T03-NEW' && rn.history.length === 3 && rn.tags.length === 1 && rn.old_code === 'T03', 'the profile under the new code: same 3 tests, same tag');
    check(G.table('Classes').find(c => c.name === 'PF59').student_codes.split(', ').includes('T03-NEW'), 'Classes list rewritten');
    err = ''; try { G.call('login', ['T03']); } catch (e) { err = e.message; }
    check(G.call('login', ['T03']).ok === false && G.call('login', ['t03-new']).student.code === 'T03-NEW', 'the old code no longer signs in; the new one does');
    check(G.call('getResult', ['T03-NEW', a2.sid]).session_id === a2.sid, 'the student still opens the old results with the new code');
    G.call('teacherStudentRename', [tc, 'T03-NEW', 'T03']);

    console.log('[browser]');
    const { page } = await E.newPage('desktop1280');
    await H.login(page, E.url, tc); await page.waitForSelector('#scr-teacher.on .t-card');
    await page.fill('#t-filter', 'sat only');
    await page.click('#t-list .stu-link[data-stu="T03"]'); await page.waitForSelector('#result-body .prof-page');
    const secs = await page.$$eval('#result-body .prof-sec', a => a.map(x => x.querySelector('h2').textContent + (x.open ? '' : '(folded)')));
    check(secs.join(' | ') === 'Subjects | Score history | Skills across all tests | Mistake types | Attempts | Edit(folded)', 'Students list name → profile: ' + secs.join(' · '));
    check(/T03/.test(await page.textContent('.prof-sub')) && /PF59/.test(await page.textContent('.prof-sub')) && /Last test/.test(await page.textContent('.prof-sub')), 'header: code · classes · last test');
    const ch = await page.$$eval('.sc-chart path', a => a.map(x => x.getAttribute('class')));
    check(ch.includes('sc-t') && ch.includes('sc-rw') && ch.includes('sc-m') && /not estimated/.test(await page.textContent('.sc-chart')), 'line chart: total, RW, Math; the M1-only test shows as "not estimated"');
    check((await page.$$eval('.prof-hist tr', a => a.length)) === 4 && (await page.$$eval('.prof-att .pf-go', a => a.length)) === 3, 'history table 3 rows; attempts with Result + Go over');
    await page.$eval('.prof-sec[data-sec="skills"] summary', s => s.click()); await sleep(80);
    check(!(await page.$eval('.prof-sec[data-sec="skills"]', d => d.open)), 'a section folds');
    await page.$eval('.prof-sec[data-sec="skills"] summary', s => s.click());
    await shot(page, 'r59_profile');
    await page.click('#res-home'); await page.waitForSelector('#scr-teacher.on .t-card');
    check(await page.inputValue('#t-filter') === 'sat only', '‹ Back → the Students list (filter kept)');

    await page.click('#t-list .stu-link[data-stu="T03"]'); await page.waitForSelector('#result-body .prof-page');
    await page.click('#pf-latest'); await page.waitForSelector('#result-body .res-page .rgrid');
    check(/Back to Sat Only/.test(await page.textContent('#res-home')), 'Open latest result → the result ("‹ Back to Sat Only Renamed")');
    await page.click('#result-body h1 .stu-link'); await page.waitForSelector('#result-body .prof-page');
    check(true, 'result page header name → profile');
    await page.click('#res-home'); await page.waitForSelector('#result-body .res-page .rgrid');
    check(true, '‹ Back → the result page');
    await page.click('#res-home'); await page.waitForSelector('#result-body .prof-page');
    await page.click('.prof-att .pf-go'); await page.waitForSelector('#scr-test.going #go-show');
    check(true, 'Go over from the attempts list → the go-over screen');
    await page.click('#btn-view-back'); await page.waitForSelector('#result-body .prof-page');
    check(true, 'leaving the go-over → back on the profile');
    await page.click('#pf-assign'); await page.waitForSelector('#t-assign .as-st');
    check(await page.$eval('#t-assign .as-st[value="T03"]', x => x.checked) && await page.$eval('#t-tab-as', b => b.classList.contains('on')), 'New assignment → the Assign tab with this student ticked');
    await page.$eval('#t-assign .as-st[value="T10"]', x => { x.checked = false; });
    await page.click('#t-assign .stu-link[data-stu="T10"]'); await page.waitForSelector('#result-body .prof-page');
    check(/Tenth Sat/.test(await page.textContent('#result-body h1')), 'Assign tab name → profile');
    await page.click('#res-home'); await page.waitForSelector('#t-assign .as-st');
    check(await page.$eval('#t-tab-as', b => b.classList.contains('on')) && !(await page.$eval('#t-assign .as-st[value="T10"]', x => x.checked)), '‹ Back → the Assign tab; the click did not tick the box');

    await page.click('#t-tab-cl'); await page.waitForSelector('#t-classes .cl-open'); await page.click('#t-classes .card:has-text("PF59") .cl-open'); await page.waitForSelector('#result-body .cls-page');
    await page.click('.cls-tabs [data-tab="grid"]'); await sleep(150);
    await page.click('.cls-grid th .stu-link[data-stu="T10"]'); await page.waitForSelector('#result-body .prof-page');
    check(true, 'class grid name → profile');
    await page.click('#res-home'); await page.waitForSelector('#result-body .cls-page');
    check(await page.$eval('.cls-tabs [data-tab="grid"]', b => b.classList.contains('on')), '‹ Back → the class screen, Grid tab kept');

    console.log('[edit in the browser]');
    await page.click('.cls-mem .stu-link[data-stu="T03"]'); await page.waitForSelector('#result-body .prof-page');
    await page.click('#pf-edit'); await page.fill('#pf-name', 'Sat Only'); await page.click('#pf-save'); await page.waitForFunction(() => /^Sat Only$/.test(document.querySelector('#result-body h1').textContent));
    check(G.table('Students').find(s => s.student_code === 'T03').name === 'Sat Only', 'Edit → Save: the name in Students');
    await page.fill('#pf-code', 't03b'); await page.click('#pf-rename');
    check(/Change T03 → T03B\?/.test(await page.textContent('#pf-confirm')), 'Change code asks first ("Change T03 → T03B?")');
    await page.click('#pf-yes'); await page.waitForFunction(() => /T03B/.test(document.querySelector('.prof-sub').textContent));
    check(G.table('Sessions').filter(s => s.student_code === 'T03B').length === 4, 'after Yes: the profile shows T03B; Sessions rows moved (4 incl. the hidden one)');
    await page.context().close();
    const { page: ip } = await E.newPage('ipad-portrait');
    await H.login(ip, E.url, tc); await ip.waitForSelector('#scr-teacher.on .t-card');
    await ip.click('#t-list .stu-link[data-stu="T03B"]'); await ip.waitForSelector('#result-body .prof-page');
    const ov = await ip.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(ov <= 1, 'iPad portrait: no sideways scroll (' + ov + ')');
    await shot(ip, 'r59_profile_ipad');
    await ip.context().close();
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
