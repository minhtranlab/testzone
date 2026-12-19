// #64 v1.20 AP free response in the browser (made-up form MOCK-APPC + unit test MOCK-APPCU, no real exam text):
// home grouped by subject + "Unofficial answer key"; FRQ booklet (prompt + "write on paper", no answer box); after the last
// part "Upload your answers" at iPad size: photos per question (files / camera input), thumbnails, reorder, a failed upload
// waits on the device (IndexedDB) and goes on after a reload, Submit; teacher: photos beside the scoring guideline, point
// boxes + notes, Save, pen + A−/A+, result with composite + AP 1–5, release switch → the student sees the guideline only then;
// Assign tab grouped by subject with Section II; unit test on a phone: no 1–5, % + points.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_ap';
const fs = require('fs'), path = require('path');
const H = require('./h'); const { check, sleep, shot } = H;
const FULL = 'MOCK-APPC', UNIT = 'MOCK-APPCU', TC = 'TEACH-64-UI';
const OUT = process.env.V120_SHOTS || '';                               // the three screenshots for the report (optional)
const keep = async (page, name) => { await shot(page, name); if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.copyFileSync(path.join(H.SHOTS, name + '.png'), path.join(OUT, name + '.png')); } };

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  G.sheets.Students.rows.push(['P64', 'Pre Calc', 'ALL', 'Yes', ''], ['P65', 'Unit Kid', 'AP Precalc', 'Yes', '']);
  G.sheets.Settings.rows.push(['teacher_code', TC, '']);
  G.ctx.doGet({ parameter: { update: '1' } });
  const fd = G.ctx.formDataRaw_(FULL), key = qid => fd.questions.find(q => q.qid === qid).key;
  // an attempt already through Section I (A 3/3, B 1/2) and the break → Section II, Part A directions
  const x = G.call('getTest', ['P64', FULL, { fresh: true }]), sid = x.session.session_id, now = Date.now();
  const qa = x.questions.filter(q => q.part === 'A'), qb = x.questions.filter(q => q.part === 'B');
  const ans = {}; qa.forEach(q => { ans[q.qid] = key(q.qid); }); ans[qb[0].qid] = key(qb[0].qid); ans[qb[1].qid] = ['A', 'B', 'C', 'D'].find(l => l !== key(qb[1].qid));
  const st = { seq: 50, session_id: sid, form_id: FULL, seq_parts: ['A', 'B', 'FA', 'FB'], part_idx: 2, current_part: 'FA', phase: 'directions',
    part_starts: { A: now - 30 * 60000, B: now - 22 * 60000 }, ended: { A: 'submit', B: 'submit' }, route: {}, warned: {},
    parts: { A: { cur: 0, ans: {}, elim: {}, mark: {}, hl: {} }, B: { cur: 0, ans: {}, elim: {}, mark: {}, hl: {} }, FA: { cur: 0, ans: {}, elim: {}, mark: {}, hl: {} }, FB: { cur: 0, ans: {}, elim: {}, mark: {}, hl: {} } } };
  qa.forEach(q => { st.parts.A.ans[q.qid] = ans[q.qid]; }); qb.forEach(q => { st.parts.B.ans[q.qid] = ans[q.qid]; });
  const evs = []; ['A', 'B'].forEach(p => { let t = 1000; x.questions.filter(q => q.part === p).forEach(q => {
    evs.push({ part: p, t_ms: t, qid: q.qid, type: 'q_enter', value: 1 }, { part: p, t_ms: t + 50000, qid: q.qid, type: 'select', value: ans[q.qid] }, { part: p, t_ms: t + 60000, qid: q.qid, type: 'q_leave', value: null }); t += 60000; });
    evs.push({ part: p, t_ms: t, qid: '', type: 'part_end', value: 'submit' }); });
  G.call('autosave', ['P64', sid, { state: st, events: evs, ev_from: 0, copy: x.copy }]);

  // a picture of "handwritten" work, made in a blank page (no real exam text)
  const { page: pg0, ctx: c0 } = await E.newPage();
  const photo = async (label, color) => Buffer.from((await pg0.evaluate(([l, c]) => {
    const cv = document.createElement('canvas'); cv.width = 900; cv.height = 1200; const g = cv.getContext('2d');
    g.fillStyle = '#fdfcf7'; g.fillRect(0, 0, 900, 1200); g.strokeStyle = '#c9d8ea'; for (let y = 80; y < 1200; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(900, y); g.stroke(); }
    g.fillStyle = c; g.font = 'italic 38px Georgia'; g.fillText(l, 60, 70); g.font = 'italic 30px Georgia';
    ['(a)  made-up working, line 1', '      = 2 · 3 + 1', '      = 7', '(b)  made-up working, line 2', '      x = 4', '(c)  answer: 12 units'].forEach((t, i) => g.fillText(t, 60, 175 + i * 96));
    return cv.toDataURL('image/png').split(',')[1];
  }, [label, color])), 'base64');
  const P1 = await photo('Question 1 — page 1', '#1b2a6b'), P2 = await photo('Question 1 — page 2', '#1b2a6b'), P3 = await photo('Question 3 — page 1', '#5a1b1b');
  await c0.close();

  console.log('[student · iPad: home grouped by subject, unofficial label]');
  const { page, ctx } = await E.newPage('ipad');
  await H.login(page, E.url, 'P64'); await page.waitForSelector('#scr-home.on .form-card');
  const groups = await page.$$eval('#home-list .hz-h2', a => a.map(x => x.textContent));
  check(groups.join() === 'AP Calculus AB,AP Precalculus', 'home: tiles grouped by subject, one heading each (' + groups.join(' · ') + '; SAT would come first)');
  const unoff = await page.$$eval('#home-list .form-card', cs => cs.filter(c => c.querySelector('.fc-unoff')).map(c => c.querySelector('h2').textContent));
  check(unoff.length === 1 && /Unit 1/.test(unoff[0]), 'the unit test (key_status unofficial) has the "Unofficial answer key" label, the official form not');

  console.log('[FRQ booklet: prompt + write on paper, no answer box]');
  const card = await page.evaluateHandle(() => [...document.querySelectorAll('#home-list .form-card')].find(c => /Mock Practice Exam/.test(c.textContent) && /Continue/.test(c.textContent)));
  await (await card.$('.actions .btn-blue')).click();
  await page.waitForSelector('#v-directions.on #btn-begin');
  check(/Free response on paper/.test(await page.textContent('#v-directions')) && /Section II, Part A/.test(await page.textContent('#tb-title')), 'Section II, Part A directions: "Free response on paper"');
  await page.click('#btn-begin'); await page.waitForSelector('#v-question.on .q.frq'); await H.waitMath(page);
  const qinfo = await page.evaluate(() => { const b = [...document.querySelectorAll('#qwrap .q.frq')].find(x => x.offsetParent); return { parts: b.querySelectorAll('.frq-p').length, paper: !!b.querySelector('.frq-paper'), choices: b.querySelectorAll('.ch, input, textarea').length, guide: b.querySelectorAll('.frq-guide, .frq-sc').length, timer: document.querySelector('#timer .digits').textContent }; });
  check(qinfo.parts === 3 && qinfo.paper && qinfo.choices === 0 && qinfo.guide === 0, 'FRQ 1: parts (a)(b)(c) + "Write your answer on paper", no choices / typing box, no scoring text');
  check(/^[45]:\d\d$/.test(qinfo.timer), 'the part has its own timer (' + qinfo.timer + ' of 5:00)');
  await shot(page, 'v120_frq_booklet_ipad');
  await page.click('#btn-next'); await page.waitForSelector('#v-review.on');
  check(/write on paper and upload photos/.test(await page.textContent('#v-review')), 'Check Your Work on a free-response part: no "unanswered" count');
  await page.click('#btn-next'); await page.waitForSelector('#modal-root.on'); await page.click('#modal-root .btns button:last-child');
  await page.waitForSelector('#btn-cont'); await page.click('#btn-cont'); await page.waitForSelector('#btn-begin'); await page.click('#btn-begin');
  await page.waitForSelector('#v-question.on .q.frq'); await page.click('#btn-next'); await page.waitForSelector('#v-review.on'); await page.click('#btn-next');
  await page.waitForSelector('#modal-root.on');
  const mtxt = await page.textContent('#modal-root');
  check(/upload photos of your written answers/.test(mtxt) && /Upload answers/.test(mtxt), 'last part → "Next you upload photos of your written answers" · button "Upload answers"');
  await page.click('#modal-root .btns button:last-child');

  console.log('[Upload your answers · iPad]');
  await page.waitForSelector('#v-upload.on .up-q');
  const up = await page.evaluate(() => ({ qs: [...document.querySelectorAll('#v-upload .up-q h2 span:first-child')].map(x => x.textContent), cam: document.querySelector('#v-upload .up-cam input').getAttribute('capture'),
    multi: document.querySelector('#v-upload .up-files input').multiple, timer: getComputedStyle(document.querySelector('#timer')).visibility, sub: document.querySelector('#up-submit').disabled }));
  check(up.qs.join() === 'Question 1,Question 2' && up.cam === 'environment' && up.multi && up.timer === 'hidden' && !up.sub, 'one box per FRQ (Question 1, Question 2 — #72 numbered 1..N): "Take photo" (camera) + "Choose photos" (several), no clock');
  const inp = n => page.$$('#v-upload .up-files input').then(a => a[n]);
  await (await inp(0)).setInputFiles([{ name: 'p1.png', mimeType: 'image/png', buffer: P1 }, { name: 'p2.png', mimeType: 'image/png', buffer: P2 }]);
  await (await inp(1)).setInputFiles([{ name: 'p3.png', mimeType: 'image/png', buffer: P3 }]);
  await page.waitForFunction(() => /All photos are uploaded/.test(document.querySelector('#up-status').textContent) && document.querySelectorAll('#v-upload .up-ok').length === 3, null, { timeout: 20000 });
  const rows = () => G.ctx.readTable_('FRQ_Photos').rows.filter(r => r.session_id === sid && r.status !== 'removed');
  const folder = G.mdrive.folders.find(f => f.name === sid);
  check(rows().length === 3 && folder && G.mdrive.files.filter(f => f.parent === folder.id).length === 3 && G.mdrive.files.every(f => /^image\/jpeg$/.test(f.mime || 'image/jpeg')),
    '3 photos in Drive › Test Zone - FRQ Photos › <attempt> (shrunk to JPEG on the device), listed in FRQ_Photos');
  const big = G.mdrive.files.reduce((a, f) => Math.max(a, f.bytes.length), 0);
  check(big > 1000 && big < 1500000, 'a photo arrives as a reasonable JPEG (' + Math.round(big / 1024) + ' KB)');
  await keep(page, 'v120_upload_ipad');
  // reorder: page 2 first
  await page.click('#v-upload .up-q[data-qid="MOCK-APPC-FA1"] .up-ph:nth-child(2) .up-l');
  await sleep(1000);
  const ord = rows().filter(r => r.qid === 'MOCK-APPC-FA1').sort((a, b) => a.ord - b.ord).map(r => r.photo_id);
  const shown = await page.$$eval('#v-upload .up-q[data-qid="MOCK-APPC-FA1"] .up-ph', a => a.map(x => x.getAttribute('data-id')));
  check(ord.join() === shown.join(), 'reorder (◀): the new page order is saved on the server');
  // a failed upload waits on the device and goes on after a reload
  G.mdrive.failCreate = 1000;
  await (await inp(1)).setInputFiles([{ name: 'p4.png', mimeType: 'image/png', buffer: P2 }]);
  await page.waitForFunction(() => /Waiting to upload/.test(document.querySelector('#v-upload').textContent), null, { timeout: 15000 });
  check(await page.$eval('#up-submit', b => b.disabled), 'connection trouble: "Waiting to upload", Submit waits');
  await page.reload(); await page.waitForSelector('#scr-home.on, #scr-login.on, #v-upload.on', { timeout: 15000 });
  if (await page.$('#scr-login.on')) { await page.fill('#login-code', 'P64'); await page.click('#login-btn'); }
  if (!(await page.$('#v-upload.on'))) {
    await page.waitForSelector('#scr-home.on .form-card');
    const c2 = await page.evaluateHandle(() => [...document.querySelectorAll('#home-list .form-card')].find(c => /Mock Practice Exam/.test(c.textContent) && /Continue/.test(c.textContent)));
    await (await c2.$('.actions .btn-blue')).click();
  }
  await page.waitForSelector('#v-upload.on .up-ph');
  const waiting = await page.$$eval('#v-upload .up-q .up-ph', a => a.length);
  G.mdrive.failCreate = 0;
  await page.waitForFunction(() => /All photos are uploaded/.test(document.querySelector('#up-status').textContent), null, { timeout: 40000 });
  check(waiting === 4 && rows().length === 4, 'after the reload the waiting photo is still on the device (IndexedDB) and uploads by itself: 4 photos');
  // retake = remove + new photo at the same place
  await page.click('#v-upload .up-q[data-qid="MOCK-APPC-FB1"] .up-ph:nth-child(2) .up-rm');
  await sleep(800);
  check(rows().length === 3 && G.mdrive.files.length === 4, 'Remove: the photo leaves the list (marked removed on the server, the file is kept)');
  await page.click('#up-submit');
  await page.waitForSelector('#scr-result.on .ap-score');
  const sres = await page.textContent('#result-body .ap-score');
  check(/Your teacher is scoring the free response/.test(sres) && /4\/5/.test(sres) && /0\/12/.test(sres) && !/Conversion/.test(sres), 'student result: MCQ 4/5, FRQ 0/12, "Your teacher is scoring the free response", no conversion table');
  check(!!(await page.$('#frq-photos')), '"Add or change photos" until the teacher scores');

  console.log('[teacher: scoring screen]');
  const T = await E.newPage();
  await H.login(T.page, E.url, TC.toLowerCase()); await T.page.waitForSelector('#scr-teacher.on .t-card');
  check(/FRQ to score/.test(await T.page.textContent('#t-list')), 'teacher list: "FRQ to score"');
  await T.page.click('.t-open[data-sid="' + sid + '"]'); await T.page.waitForSelector('#scr-result.on .ap-score');
  check(/Score the free response to get the AP score/.test(await T.page.textContent('#result-body .ap-score')) && /Conversion: estimate/.test(await T.page.textContent('#result-body')), 'teacher result: "Score the free response …" + the conversion (estimate) line');
  await T.page.click('#result-body .frq-open[data-q="MOCK-APPC-FA1"]');
  await T.page.waitForSelector('#v-question.on .q.frq-view');
  await T.page.waitForFunction(() => { const b = [...document.querySelectorAll('#qwrap .q.frq-view')].find(x => x.offsetParent); return b && [...b.querySelectorAll('.frq-ph img')].every(i => /^data:image/.test(i.src) && i.naturalWidth > 0); }, null, { timeout: 15000 });
  const tv = await T.page.evaluate(() => { const b = [...document.querySelectorAll('#qwrap .q.frq-view')].find(x => x.offsetParent);
    return { photos: b.querySelectorAll('.frq-ph').length, guide: b.querySelectorAll('.frq-guide').length, pts: [...b.querySelectorAll('.frq-pts')].map(i => i.max), notes: b.querySelectorAll('.frq-note').length,
             left: b.querySelector('.q-pass').getBoundingClientRect().left < b.querySelector('.q-side').getBoundingClientRect().left, pen: !!document.querySelector('#tool-pen'), zoom: !!document.querySelector('#gz-in') }; });
  check(tv.photos === 2 && tv.guide === 3 && tv.pts.join() === '2,2,2' && tv.notes === 3 && tv.left, 'FRQ 1: the 2 photos on the left, beside each part\'s scoring guideline, a point box (max 2) and a note');
  check(tv.pen && tv.zoom, 'pen + A− / A+ of the go-over on the scoring screen');
  await T.page.click('#gz-in'); check(await T.page.textContent('#gz-reset') === '110%', 'A+ → 110 %');
  await T.page.click('#gz-reset');
  const fill = async (vals, note) => { const b = await T.page.evaluateHandle(() => [...document.querySelectorAll('#qwrap .q.frq-view')].find(x => x.offsetParent));
    const ins = await b.$$('.frq-pts'); for (let i = 0; i < vals.length; i++) await ins[i].fill(String(vals[i]));
    if (note) await (await b.$$('.frq-note'))[1].fill(note);
    await (await b.$('.frq-by')).fill('Minh'); await (await b.$('.frq-save')).click(); return b; };
  let bx = await fill([3, 1, 2]);
  await T.page.waitForFunction(() => /takes 0–2/.test(document.querySelector('#toast') ? document.querySelector('#toast').textContent : document.body.textContent), null, { timeout: 5000 }).catch(() => {});
  check(G.ctx.readTable_('FRQ_Scores').rows.filter(r => r.session_id === sid).length === 0, '3 points in a 2-point box → refused on the page, nothing saved');
  bx = await fill([2, 1, 2], 'Show the units.');
  await T.page.waitForFunction(b => /Saved ✓/.test(b.querySelector('.frq-st').textContent), bx, { timeout: 8000 });
  check(/5 \/ 6/.test(await T.page.textContent('#fb-go')), 'Save → "Saved ✓", the bar shows FRQ 1: 5 / 6 points');
  await keep(T.page, 'v120_teacher_scoring');
  await T.page.click('#btn-next'); await T.page.waitForFunction(() => /FRQ 2/.test(document.querySelector('#fb-go').textContent));
  bx = await fill([3, 1]);
  await T.page.waitForFunction(b => /Saved ✓/.test(b.querySelector('.frq-st').textContent), bx, { timeout: 8000 });
  check(/AP score 4/.test(await T.page.evaluate(b => b.querySelector('.frq-st').textContent, bx)), 'last FRQ saved → "AP score 4"');
  await T.page.click('#btn-view-back'); await T.page.waitForFunction(() => document.querySelector('#result-body .ap-5') && document.querySelector('#result-body .ap-5').textContent === '4', null, { timeout: 8000 });
  const tr = await T.page.textContent('#result-body .ap-score');
  // MCQ 4 × 1.5625 = 6.25 ; FRQ 9 × 1.5625 = 14.06 → 20 → cuts 22/17/12/8 → 4
  check(/Composite 20 of 27/.test(tr) && /9\/12/.test(tr) && /weighted 6\.25/.test(tr) && /Scored by Minh/.test(tr), 'result: MCQ 4/5 (weighted 6.25) · FRQ 9/12 · composite 20 of 27 · AP score 4 · scored by Minh');
  check(G.ctx.readTable_('Sessions').rows.find(r => r.session_id === sid).ap_score == 4, 'Sessions.ap_score = 4');

  console.log('[release switch]');
  await page.reload(); await page.waitForSelector('#scr-home.on, #scr-login.on');
  if (await page.$('#scr-login.on')) { await page.fill('#login-code', 'P64'); await page.click('#login-btn'); }
  const viewRes = async () => { await page.waitForSelector('#scr-home.on .form-card');
    const c3 = await page.evaluateHandle(() => [...document.querySelectorAll('#home-list .form-card')].find(c => /Mock Practice Exam/.test(c.textContent) && c.querySelector('.fc-view')));
    await (await c3.$('.fc-view')).click(); await page.waitForSelector('#scr-result.on .ap-score'); };
  await viewRes();
  const sr2 = await page.textContent('#result-body');
  check(/^4$/.test(await page.textContent('#result-body .ap-5')) && /Show the units\./.test(sr2) && !(await page.$('#frq-photos')), 'student: AP score 4, points per question and the teacher\'s note; photos locked');
  await page.click('#result-body .frq-open[data-q="MOCK-APPC-FA1"]'); await page.waitForSelector('#v-question.on .q.frq-view');
  check(!(await page.$('#qwrap .frq-guide')) && !/Made-up scoring guideline/.test(await page.textContent('#qwrap')) && /Points: 1 \/ 2/.test(await page.textContent('#qwrap')), 'before release: the student\'s review has points + notes, no scoring guideline');
  await T.page.click('#frq-rel'); await sleep(600);
  check(G.ctx.readTable_('Sessions').rows.find(r => r.session_id === sid).frq_release === 'Yes', 'teacher ticks "Show the scoring guidelines to the student" → frq_release Yes');
  await keep(T.page, 'v120_ap_result_teacher');
  await page.reload(); await page.waitForSelector('#scr-home.on, #scr-login.on');
  if (await page.$('#scr-login.on')) { await page.fill('#login-code', 'P64'); await page.click('#login-btn'); }
  await viewRes(); await keep(page, 'v120_ap_result_ipad');
  await page.click('#result-body .frq-open[data-q="MOCK-APPC-FA1"]'); await page.waitForSelector('#v-question.on .q.frq-view');
  check(/Made-up scoring guideline/.test(await page.textContent('#qwrap')), 'after release: the scoring guideline is on the student\'s review');

  console.log('[Assign tab: grouped by subject, one section / part]');
  await T.page.click('#res-home'); await T.page.waitForSelector('#scr-teacher.on'); await T.page.click('#t-tab-as'); await T.page.waitForSelector('#as-form');
  const og = await T.page.$$eval('#as-form optgroup', a => a.map(x => x.label));
  check(og.join() === 'AP Calculus AB,AP Precalculus', 'Test list grouped by subject (' + og.join(' · ') + ')');
  await T.page.selectOption('#as-form', FULL); await T.page.waitForSelector('#t-assign input[name="as-part"]');
  const chips = await T.page.$$eval('#t-assign .as-chip', a => a.map(x => x.textContent.trim()));
  check(chips.includes('Section II: Free Response') && chips.includes('Section I, Part B') && chips.includes('Whole test'), 'parts: Whole test · Section I · Section II · each part');
  await T.page.selectOption('#as-form', UNIT); await T.page.waitForSelector('#t-assign .fc-unoff');
  check(/unofficial key/.test(await T.page.$eval('#as-form', s => s.options[s.selectedIndex].textContent)), 'the unit test: "(unit test) — unofficial key" + the label');

  console.log('[unit test on a phone: no photos → confirm; % + points, no 1–5]');
  const u = G.call('getTest', ['P65', UNIT, { fresh: true }]), usid = u.session.session_id;
  const ust = { seq: 9, session_id: usid, form_id: UNIT, seq_parts: ['A', 'FA'], part_idx: 1, current_part: 'FA', phase: 'upload', part_starts: { A: now - 20 * 60000, FA: now - 10 * 60000 },
    ended: { A: 'submit', FA: 'timeout' }, route: {}, warned: {}, parts: { A: { cur: 0, ans: {}, elim: {}, mark: {} }, FA: { cur: 0, ans: {}, elim: {}, mark: {} } } };
  const ua = u.questions.filter(q => q.part === 'A'); ust.parts.A.ans[ua[0].qid] = G.ctx.formDataRaw_(UNIT).questions.find(q => q.qid === ua[0].qid).key;
  G.call('autosave', ['P65', usid, { state: ust, events: [], ev_from: 0, copy: u.copy }]);
  const Ph = await E.newPage('phone');
  await H.login(Ph.page, E.url, 'P65'); await Ph.page.waitForSelector('#scr-home.on .form-card');
  const uc = await Ph.page.evaluateHandle(() => [...document.querySelectorAll('#home-list .form-card, #pickup .hz-resume')].find(c => /Unit 1/.test(c.textContent) && /Continue/.test(c.textContent)));
  await (await uc.$('button')).click();
  await Ph.page.waitForSelector('#v-upload.on .up-q');
  const fit = await Ph.page.evaluate(() => ({ w: document.documentElement.scrollWidth, v: innerWidth, btn: document.querySelector('.up-cam').getBoundingClientRect().height }));
  check(fit.w <= fit.v + 1 && fit.btn >= 44, 'phone: the upload screen fits (no sideways scroll), buttons ≥ 44 px');
  await shot(Ph.page, 'v120_upload_phone');
  await Ph.page.click('#up-submit'); await Ph.page.waitForSelector('#modal-root.on');
  check(/Submit without photos\?/.test(await Ph.page.textContent('#modal-root')), 'no photo for a question → "Submit without photos?"');
  await Ph.page.click('#modal-root .btns button:last-child'); await Ph.page.waitForSelector('#scr-result.on .ap-score');
  const ur = await Ph.page.textContent('#result-body .ap-score');
  check(/Unit test/.test(ur) && /50%/.test(ur) && /1 \/ 2/.test(ur) && /not scored yet/.test(ur) && /Unofficial answer key/.test(ur) && !(await Ph.page.$('#result-body .ap-5:not(.pct)')), 'unit test result: 50 % · 1 / 2 points · FRQ not scored yet · "Unofficial answer key" · no AP score');

  H.englishOnly(E);
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
