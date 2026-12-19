// #77 v1.21: the teacher ticks each student's subjects (profile block + "Students & subjects" grid); the student sees only those tests.
// Production registry (src/Forms_Registry.gs, 7 subjects). Server checks, then the pages (iPad + phone + desktop).
const fs = require('fs'), path = require('path');
const { APP, WORK } = require('./paths');
const D = path.join(WORK, 'gas_reg77'); fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true });
fs.copyFileSync(path.join(APP, 'Forms_Registry.gs'), path.join(D, 'Forms_Registry.gs'));
process.env.DATA_DIR = D;
const H = require('./h'); const { shot } = H;
const check = (c, m, d) => H.check(c, m + (c || d === undefined ? '' : ' → ' + JSON.stringify(d)));
const TC = 'TEACH-77-UI';
const EXAMS = ['SAT', 'AP Precalculus', 'AP Calculus AB', 'AP Calculus BC', 'AP Microeconomics', 'AP Macroeconomics', 'AP English Language'];

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  const FORMS = [['SAT-2026-08', 'SAT'], ['APPC-PE1', 'AP Precalculus'], ['APCAB-2013', 'AP Calculus AB'], ['APCBC-2014', 'AP Calculus BC'],
                 ['APMIC-2012', 'AP Microeconomics'], ['APMAC-2012', 'AP Macroeconomics'], ['APLANG-2012', 'AP English Language']];
  FORMS.forEach(([f, ex]) => G.sheets.Forms.rows.push([f, ex, 'A', 'Section I', 10, 30, 'No', 'x']));
  const stu = [['ST_ALL', 'Ada All', 'ALL'], ['ST_AP', 'Bo AP', 'AP'], ['ST_SAT', 'Cy Sat', 'SAT'], ['ST_MIX', 'Di Mix', 'SAT, AP Calculus AB'], ['ST_OLD', 'Eve Old', 'AP Calc AB'],
               ['ST_NONE', 'Fay None', ''], ['ST_PIPE', 'Gil Pipe', 'sat|ap precalculus'], ['ST_FID', 'Hal FormId', 'APCAB-2012']];
  stu.forEach(([c, n, t]) => G.sheets.Students.rows.push([c, n, t, 'Yes', 'note ' + c]));
  G.sheets.Students.rows.push(['ST_LOCK', 'Ike Locked', 'SAT', 'No', '']);
  G.ctx.doGet({ parameter: { update: '1' } });
  G.sheets.Settings.rows.push(['teacher_code', TC, '']);
  G.sheets.Classes.rows.push(['2CE', 'Class 2CE', 'ST_SAT, ST_MIX, ST_NONE', 'Yes', '']);
  const track = c => G.table('Students').find(s => s.student_code === c).track;
  const MY = FORMS.map(f => f[0]); const cards = c => G.call('listForms', [c]).forms.map(f => f.form_id).filter(f => MY.includes(f));
  const throws = (fn, args) => { try { G.call(fn, args); return ''; } catch (e) { return e.message; } };

  console.log('[subjects from the registry]');
  let T = G.call('teacherSubjects', [TC]); const mine = a => a.filter(s => /^ST_/.test(s.code));
  check(JSON.stringify(T.subjects.map(s => s.exam)) === JSON.stringify(EXAMS), 'one subject per registry exam, SAT first: ' + T.subjects.map(s => s.exam + ' ' + s.n).join(' · '));
  check(T.subjects.reduce((a, s) => a + s.n, 0) === 47 && T.subjects[0].n === 5, 'test counts add up to the 47 registry forms (SAT 5)');
  const ticks = c => T.students.find(s => s.code === c).ticks.join(',');
  console.log('[reading every old track value]');
  check(ticks('ST_ALL') === EXAMS.join(','), '"ALL" → all 7 ticked');
  check(ticks('ST_AP') === EXAMS.slice(1).join(','), '"AP" → every AP subject ticked, SAT not');
  check(ticks('ST_SAT') === 'SAT' && ticks('ST_MIX') === 'SAT,AP Calculus AB', '"SAT" / "SAT, AP Calculus AB"');
  check(ticks('ST_OLD') === 'AP Calculus AB', '"AP Calc AB" (old spelling) → AP Calculus AB');
  check(ticks('ST_PIPE') === 'SAT,AP Precalculus', '"sat|ap precalculus" (| separator, any case)');
  check(ticks('ST_NONE') === '' && ticks('ST_FID') === '', 'empty → none; a form id as track ("APCAB-2012") → none (the subject ticks replace it)');
  check(T.students.findIndex(s => !s.active) > T.students.findIndex(s => s.active) && T.students.slice(T.students.findIndex(s => !s.active)).every(s => !s.active) && T.students.length === 18, 'grid data: all 18 students, active ones first, the 2 locked last', T.students.map(s => s.code + (s.active ? '' : '!')));
  check(JSON.stringify(T.classes) === '[{"id":"2CE","name":"Class 2CE"}]' && T.students.find(s => s.code === 'ST_MIX').classes[0] === '2CE', 'class list + class of each student');

  console.log('[teacher code required]');
  const before = JSON.stringify(G.table('Students'));
  check(/Teacher code not valid/.test(throws('teacherSetSubjects', ['ST_SAT', 'ST_SAT', ['SAT', 'AP Precalculus']])), 'a student code cannot save subjects');
  check(/Teacher code not valid/.test(throws('teacherSetSubjects', ['', 'ST_SAT', ['SAT']])) && /Teacher code not valid/.test(throws('teacherSetSubjectsBulk', ['nope', [{ code: 'ST_SAT', exams: [] }]])) && /Teacher code not valid/.test(throws('teacherSubjects', ['x'])), 'empty / wrong code refused (profile save, grid save, grid read)');
  check(JSON.stringify(G.table('Students')) === before && G.sheets.Track_Log.rows.length === 1, 'nothing written');

  console.log('[profile save]');
  const r1 = G.call('teacherSetSubjects', [TC, 'st_sat', ['AP Calculus AB', 'SAT', 'Nonsense']]);
  check(r1.ok && r1.student.track === 'SAT, AP Calculus AB' && track('ST_SAT') === 'SAT, AP Calculus AB', 'ticked names → Students.track in the subject-list order, unknown names ignored: "' + track('ST_SAT') + '"');
  const row = G.table('Students').find(s => s.student_code === 'ST_SAT');
  check(row.name === 'Cy Sat' && row.active === 'Yes' && row.note === 'note ST_SAT' && row.student_code === 'ST_SAT', 'name / active / note / code untouched', row);
  const lg = () => G.table('Track_Log');
  check(lg().length === 1 && lg()[0].student_code === 'ST_SAT' && lg()[0].old_track === 'SAT' && lg()[0].new_track === 'SAT, AP Calculus AB' && lg()[0].by === 'teacher' && !!lg()[0].at, 'Track_Log row: when / who / student / old → new', lg());
  check(!JSON.stringify(G.sheets.Track_Log.rows).includes(TC), 'the teacher code is not in the log');
  const r1b = G.call('teacherSetSubjects', [TC, 'ST_SAT', ['SAT', 'AP Calculus AB']]);
  check(r1b.ok && !r1b.student.changed && lg().length === 1, 'the same save sent again (resend): nothing changes, nothing logged');
  G.call('teacherSetSubjects', [TC, 'ST_ALL', EXAMS]);
  check(track('ST_ALL') === EXAMS.join(', ') && lg().length === 2, 'all ticked → the 7 names written out');
  G.call('teacherSetSubjects', [TC, 'ST_ALL', []]);
  check(track('ST_ALL') === '' && G.call('teacherSubjects', [TC]).students.find(s => s.code === 'ST_ALL').ticks.length === 0, 'nothing ticked → empty track');
  check(/Student not found/.test(throws('teacherSetSubjects', [TC, 'NOBODY', ['SAT']])), 'unknown student refused');
  const prof = G.call('teacherStudentProfile', [TC, 'ST_MIX']);
  check(prof.student.subjects.length === 7 && prof.student.ticks.join() === 'SAT,AP Calculus AB', 'the profile page data carries the subject list + the ticks');

  console.log('[grid save]');
  const bk = G.call('teacherSetSubjectsBulk', [TC, [{ code: 'ST_NONE', exams: ['AP Precalculus', 'SAT'] }, { code: 'ST_PIPE', exams: ['SAT', 'AP Precalculus'] }, { code: 'ST_OLD', exams: ['AP Calculus BC'] }]]);
  check(bk.ok && bk.n_changed === 3 && track('ST_NONE') === 'SAT, AP Precalculus' && track('ST_OLD') === 'AP Calculus BC', 'three rows saved in one call', bk);
  check(track('ST_PIPE') === 'SAT, AP Precalculus', 'an old free-text value ("sat|ap precalculus") is rewritten as the subject list when its row is saved');
  check(lg().length === 3 + 3 && lg().slice(-3).every(x => x.by === 'teacher'), 'Track_Log: one row per changed student (' + lg().length + ' rows)');
  G.call('teacherSetSubjectsBulk', [TC, [{ code: 'ST_NONE', exams: ['AP Precalculus', 'SAT'] }]]);
  check(lg().length === 6, 'a resent grid save adds no log rows');

  console.log('[the student follows the ticks at once]');
  G.call('teacherSetSubjects', [TC, 'ST_SAT', ['SAT']]);
  check(JSON.stringify(cards('ST_SAT')) === '["SAT-2026-08"]', 'SAT only → the SAT card only');
  G.call('teacherSetSubjects', [TC, 'ST_SAT', ['AP Calculus BC', 'AP English Language']]);
  check(JSON.stringify(cards('ST_SAT')) === '["APCBC-2014","APLANG-2012"]', 'changed to BC + Lang → those two cards, SAT gone (no old cache)');
  G.call('teacherSetSubjects', [TC, 'ST_SAT', EXAMS]);
  check(cards('ST_SAT').length === 7, 'all ticked → 7 cards');
  check(JSON.stringify(cards('ST_AP')) === JSON.stringify(FORMS.slice(1).map(f => f[0])), 'old "AP" student: 6 AP cards, no SAT');
  check(G.call('listForms', ['ST_NONE']).no_subjects === false && G.call('listForms', ['ST_FID']).no_subjects === true && cards('ST_FID').length === 0, 'nothing ticked → no_subjects, no cards (of these tests)', G.call('listForms', ['ST_FID']));
  G.ctx.ensureAssignments_();
  G.sheets.Assignments.rows.push(['ST_FID', 'APPC-PE1', 'A', 'Yes', 'try it', '', '']);
  const lf = G.call('listForms', ['ST_FID']);
  check(lf.no_subjects === true && lf.forms.length >= 1 && lf.forms[0].form_id === 'APPC-PE1' && lf.forms[0].assigned && !lf.forms.some(f => MY.includes(f.form_id) && !f.assigned), 'no subject ticked + an assignment → the assigned test still shows (outside the ticks)');
  const lfAll = G.call('listForms', ['ST_AP']);
  check(lfAll.no_subjects === false, 'a ticked student is not "no subjects"');
  const nLog = G.sheets.Track_Log.rows.length, upd = G.ctx.doUpdate_();
  check(upd.status === 'done' && G.sheets.Track_Log.rows.length === nLog, 'a deploy update run again keeps Track_Log as it is (created once, rows kept: ' + (nLog - 1) + ')', upd);
  const SB = G.sheets.Track_Log.rows[0].join();
  check(SB === 'at,by,student_code,old_track,new_track', 'Track_Log header');
  // reset for the pages
  [['ST_ALL', 'ALL'], ['ST_SAT', 'SAT'], ['ST_NONE', ''], ['ST_MIX', 'SAT, AP Calculus AB'], ['ST_OLD', 'AP Calc AB'], ['ST_PIPE', 'sat|ap precalculus']].forEach(([c, t]) => { G.sheets.Students.rows.find(r => r[0] === c)[2] = t; });
  G.sheets.Track_Log.rows.length = 1; G.sheets.Assignments.rows.length = 1; G.ctx.memoDrop_ && G.ctx.memoDrop_('Track_Log');

  console.log('[teacher page: Students & subjects grid]');
  const { page } = await E.newPage('ipad');
  await H.login(page, E.url, TC.toLowerCase()); await page.waitForSelector('#scr-teacher.on .t-card');
  check((await page.textContent('#t-tab-sb')) === 'Students & subjects', 'tab "Students & subjects" next to Assign');
  await page.click('#t-tab-sb'); await page.waitForSelector('#t-subjects .sb-grid');
  const g = await page.evaluate(() => ({ heads: [...document.querySelectorAll('.sb-grid th.sb-sub')].map(t => t.title), rows: document.querySelectorAll('.sb-grid tbody tr').length,
    first: [...document.querySelectorAll('.sb-grid tbody tr')].map(r => r.dataset.code), sticky: document.querySelector('.sb-grid').classList.contains('sb-sticky'), sw: document.documentElement.scrollWidth <= innerWidth,
    on: Object.fromEntries([...document.querySelectorAll('.sb-grid tbody tr')].map(r => [r.dataset.code, [...r.querySelectorAll('.sb-tick:checked')].length])) }));
  check(JSON.stringify(g.heads) === JSON.stringify(EXAMS) && g.rows === 18 && g.sticky && g.sw, '7 subject columns, 18 students, sticky name column (< 300 rows), no sideways page scroll');
  check(g.first[g.first.length - 1] === 'ST_LOCK' && g.on.ST_ALL === 7 && g.on.ST_AP === undefined || g.on.ST_AP === 6, 'active first, locked last; "ALL" shows 7 ticks, "AP" 6');
  check(await page.isDisabled('#sb-save'), 'Save is off until something changes');
  await page.check('tr[data-code="ST_NONE"] .sb-tick[data-exam="SAT"]'); await page.check('tr[data-code="ST_NONE"] .sb-tick[data-exam="AP Calculus BC"]'); await page.uncheck('tr[data-code="ST_MIX"] .sb-tick[data-exam="SAT"]');
  check(/Save changes \(2\)/.test(await page.textContent('#sb-save')), 'Save shows how many students changed (2)');
  await shot(page, 'v121_grid_ipad');
  await page.click('#sb-save'); await page.waitForFunction(() => /Saved/.test(document.querySelector('#sb-msg').textContent));
  check(track('ST_NONE') === 'SAT, AP Calculus BC' && track('ST_MIX') === 'AP Calculus AB' && G.sheets.Track_Log.rows.length === 3, 'saved to the Sheet (' + track('ST_NONE') + ' / ' + track('ST_MIX') + '), 2 log rows');
  check(await page.isDisabled('#sb-save'), 'after Saved the button is off again');
  await page.selectOption('#sb-cls', '2CE');
  check(await page.$$eval('.sb-grid tbody tr', r => r.map(x => x.dataset.code).join()) === 'ST_SAT,ST_MIX,ST_NONE', 'class filter: only the 3 members');
  await page.fill('#sb-q', 'cy'); check(await page.$$eval('.sb-grid tbody tr', r => r.length) === 1, 'name filter');
  await page.fill('#sb-q', ''); await page.selectOption('#sb-cls', '');

  console.log('[teacher page: profile block]');
  await page.click('.sb-grid tr[data-code="ST_SAT"] .stu-link'); await page.waitForSelector('#result-body .prof-page');
  await page.waitForSelector('details[data-sec="subj"][open] .pf-sub');
  check(await page.$$eval('.pf-sub', a => a.length) === 7 && await page.$$eval('.pf-sub:checked', a => a.length) === 1 && /\(5 tests\)/.test(await page.textContent('.sb-pick')) && /\(9 tests\)/.test(await page.textContent('.sb-pick')), 'profile → Subjects: 7 checkboxes with test counts, SAT ticked');
  await page.check('.pf-sub[value="AP Precalculus"]'); await page.click('#pf-sub-save'); await page.waitForFunction(() => /Saved/.test(document.querySelector('#pf-sub-msg').textContent));
  check(track('ST_SAT') === 'SAT, AP Precalculus' && /SAT, AP Precalculus/.test(await page.textContent('.prof-sub')), 'Save subjects → Students.track + the line under the name');
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('#scr-result').scrollTop = 0; }); await shot(page, 'v121_profile_subjects_ipad');
  await page.click('#res-home'); await page.waitForSelector('#scr-teacher.on'); await page.waitForSelector('#t-subjects .sb-grid tr[data-code="ST_SAT"]');
  check(await page.isVisible('#t-pane-sb') && await page.$$eval('.sb-grid tr[data-code="ST_SAT"] .sb-tick:checked', a => a.length) === 2, 'back → the grid shows the new ticks');

  console.log('[student pages]');
  const sp = (await E.newPage('phone')).page;
  await H.login(sp, E.url, 'st_fid'); await sp.waitForSelector('#home-list .empty, #home-list .hz-tiles');
  check(/No subjects yet — ask your teacher/.test(await sp.textContent('#home-list')), 'student with no subject ticked: "No subjects yet — ask your teacher."');
  await shot(sp, 'v121_student_no_subjects_phone');
  G.call('teacherSetSubjects', [TC, 'ST_FID', ['AP Calculus AB']]);
  await sp.reload(); if (await sp.isVisible('#login-code')) await H.login(sp, E.url, 'st_fid'); await sp.waitForSelector('#home-list .hz-tiles');
  check(!/No subjects yet/.test(await sp.textContent('#home-list')) && /APCAB-2013|Calculus AB/.test(await sp.textContent('#home-list')) && !/SAT/.test(await sp.textContent('#home-list')), 'after the teacher ticks AP Calculus AB: that subject only');
  const pg = (await E.newPage('phone')).page;
  await H.login(pg, E.url, TC.toLowerCase()); await pg.waitForSelector('#scr-teacher.on .t-card'); await pg.click('#t-tab-sb'); await pg.waitForSelector('.sb-grid');
  check(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'grid on a phone: the table scrolls inside its box, the page does not');
  await shot(pg, 'v121_grid_phone');

  H.englishOnly(E);
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
