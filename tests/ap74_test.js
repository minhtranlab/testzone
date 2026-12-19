// #74 v1.20.1 (made-up forms only: MOCK-APLANG14, MOCK-APCALC13, MOCK-APECON — no real exam text).
// N1 leave after every part (FRQ too): "Save and Continue Later" after each part, resume opens the next part's Directions with
//    its own full timer, sittings counted as for SAT (Sessions.n_sittings, Part_Log sitting_no).
// N2 Calc / Econ free response stays on paper: directions + question say "Write your answers on paper, then take photos and upload them",
//    no typing box.
// N3 AP Lang essays TYPED in the app: plain box (no spell check / autocorrect / autocapitalize), sources left, word count, saved on
//    the device at once and to the server (own private rows FRQ_Essays, not the state cell), reload, other device, offline → online,
//    resent / older save never overwrites, late text refused unless written in time, closed part frozen, outside paste blocked;
//    "Upload photos instead" fallback; teacher scores the typed essay beside the 3 rubric rows; result + review show the essay; release switch.
// N4 older format line on the card, the Directions and the teacher result.
// A  serif question text + "Highlights & Notes" in every AP multiple-choice part.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_ap74';
const fs = require('fs'), path = require('path');
const H = require('./h'); const { check, sleep, shot } = H;
const L = require('./ap72lib');
const LANG = 'MOCK-APLANG14', CALC = 'MOCK-APCALC13', ECON = 'MOCK-APECON', TC = 'TEACH-74', MIN = 60000;
const OUT = process.env.V1201_SHOTS || '';
const keep = async (page, name) => { await shot(page, name); if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.copyFileSync(path.join(H.SHOTS, name + '.png'), path.join(OUT, name + '.png')); } };
const LANG_NOTE = 'Older format: reading questions only (no writing/revision questions)', CALC_NOTE = 'Practice exam from 2013 (older format: 4 multiple-choice questions)';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  ['S74A', 'S74B', 'S74C', 'S74D', 'S74E', 'S74F', 'S74G'].forEach(c => G.sheets.Students.rows.push([c, 'Student ' + c, 'ALL', 'Yes', '']));
  G.sheets.Settings.rows.push(['teacher_code', TC, '']);
  G.ctx.doGet({ parameter: { update: '1' } });
  const essays = sid => G.table('FRQ_Essays').filter(r => r.session_id === sid);
  const sess = sid => G.table('Sessions').find(r => r.session_id === sid);

  console.log('[build: typed Lang essays, paper FRQ wording, older-format line]');
  const lp = G.ctx.profileFor_(LANG), cp = G.ctx.profileFor_(CALC), ep = G.ctx.profileFor_(ECON);
  const lf = lp.parts.find(p => p.kind === 'frq');
  check(lf.typed === true && /Type each essay/.test(lf.directions_html) && /no spell check/.test(lf.directions_html) && /15-minute reading period|reading period/.test(lf.directions_html) === !!lf.reading_min,
    'Lang Section II: typed in the app (part.typed), directions "Type each essay … no spell check" (+ the reading period line when the exam has one)');
  const paperParts = cp.parts.concat(ep.parts).filter(p => p.kind === 'frq');
  check(paperParts.length === 3 && paperParts.every(p => !p.typed && /Write your answers on paper, then take photos and upload them/.test(p.directions_html)),
    'Calc FA / FB + Econ F: on paper, directions "Write your answers on paper, then take photos and upload them" (N2)');
  check(lp.ap.format_note === LANG_NOTE && cp.ap.format_note === CALC_NOTE && !ep.ap.format_note,
    'older-format line: Lang 2014 "' + lp.ap.format_note + '", Calc 2013 "' + cp.ap.format_note + '", none for a form after 2018');
  const cards = G.call('listForms', ['S74A']).forms || G.call('listForms', ['S74A']);
  const card = id => (Array.isArray(cards) ? cards : []).find(f => f.form_id === id) || {};
  check(card(LANG).format_note === LANG_NOTE && card(CALC).format_note === CALC_NOTE, 'student card data carries the line (listForms)');
  check(lp.annotate_label === 'Highlights & Notes' && lp.question_font === 'serif' && cp.parts.filter(p => p.kind === 'mcq').every(p => p.annotate !== false) && lp.parts[0].annotate !== false && ep.parts[0].annotate !== false,
    'every AP MCQ part: Highlights & Notes on, serif question font (A)');

  console.log('[server: essays in their own private rows, resend-safe, resume, late / closed parts]');
  const t1 = G.call('getTest', ['S74A', LANG, { fresh: true }]), sid1 = t1.session.session_id, now = Date.now();
  const base = (txt, t, extra) => Object.assign({ seq_parts: ['A', 'F'], part_idx: 1, current_part: 'F', phase: 'test', part_starts: { A: now - 2000, F: now - 1000 }, ended: { A: 'submit' },
    parts: { A: { ans: {}, elim: {}, mark: {} }, F: { cur: 0, ans: {}, elim: {}, mark: {}, hl: {}, essay: { [LANG + '-F1']: txt }, essay_t: { [LANG + '-F1']: t } } } }, extra || {});
  let r = G.call('autosave', ['S74A', sid1, { state: base('My first essay draft.', 5000), events: [], ev_from: 0, copy: t1.copy, seq: 1 }]);
  check(r.ok && essays(sid1).length === 1 && essays(sid1)[0].text === 'My first essay draft.' && Number(essays(sid1)[0].words) === 4 && !/first essay draft/.test(sess(sid1).state_json),
    'autosave → FRQ_Essays row (text, 4 words); the essay is NOT in the Sessions state cell');
  r = G.call('autosave', ['S74A', sid1, { state: base('OLDER copy', 4000), events: [], ev_from: 0, copy: t1.copy, seq: 1 }]);
  check(r.dup && essays(sid1)[0].text === 'My first essay draft.', 'the same save resent (seq 1, other text) writes nothing — an older / resent save never overwrites');
  const long = 'Line one\r\nline\u0007 two ' + 'x'.repeat(50000);
  r = G.call('autosave', ['S74A', sid1, { state: base(long, 9000), events: [], ev_from: 0, copy: t1.copy, seq: 2 }]);
  const row = essays(sid1)[0];
  check(r.ok && !r.dup && essays(sid1).length === 1 && row.text.startsWith('Line one\nline two ') && String(row.text).length === 40000, 'newer save updates the same row; line ends \\n, control characters out, at most 40 000 characters');
  r = G.call('autosave', ['S74A', sid1, { state: base('=1+1 is not a formula, it is my essay.', 12000), events: [], ev_from: 0, copy: t1.copy, seq: 3 }]);
  check(essays(sid1)[0].text === '=1+1 is not a formula, it is my essay.', 'text starting with "=" stays text (no formula in the Sheet)');
  const t1r = G.call('getTest', ['S74A', LANG, { resume: sid1 }]);
  check(t1r.resumed && t1r.state.parts.F.essay[LANG + '-F1'] === '=1+1 is not a formula, it is my essay.', 'resume (any device): the stored essay comes back into the state');
  // late: part F started now, 20 min; the save arrives 25 min later
  const t2 = G.call('getTest', ['S74B', LANG, { fresh: true }]), sid2 = t2.session.session_id, t3 = G.call('getTest', ['S74C', LANG, { fresh: true }]), sid3 = t3.session.session_id;
  const n0 = Date.now(), st0 = txt => ({ seq_parts: ['A', 'F'], part_idx: 1, current_part: 'F', phase: 'test', part_starts: { A: n0, F: n0 }, ended: { A: 'submit' }, parts: { A: { ans: {} }, F: { ans: {}, essay: { [LANG + '-F1']: txt }, essay_t: { [LANG + '-F1']: 1000 } } } });
  G.call('autosave', ['S74B', sid2, { state: st0('start'), events: [], ev_from: 0, copy: t2.copy, seq: 1 }]);
  G.call('autosave', ['S74C', sid3, { state: st0('start'), events: [], ev_from: 0, copy: t3.copy, seq: 1 }]);
  G.shift(25 * MIN);
  const late = (code, sid, copy, txt, t, seq) => { const s = st0(txt); s.parts.F.essay_t[LANG + '-F1'] = t; return G.call('autosave', [code, sid, { state: s, events: [], ev_from: 0, copy, seq }]); };
  late('S74B', sid2, t2.copy, 'typed after the time was up', 21 * MIN, 2);
  late('S74C', sid3, t3.copy, 'typed in time while offline, sent late', 19 * MIN, 2);
  check(essays(sid2)[0].text === 'start' && essays(sid3)[0].text === 'typed in time while offline, sent late', 'late save: text typed after the time is refused; text typed in time (offline, sent late) is kept');
  late('S74C', sid3, t3.copy, 'after the part closed', 19 * MIN, 3);
  check(essays(sid3)[0].text === 'typed in time while offline, sent late' && JSON.parse(sess(sid3).state_json).ended.F, 'a part the server has closed is frozen: later saves do not change its essay');
  G.resetShift();

  console.log('[server: submit, review, teacher scoring, release]');
  const fin = base('Final essay text with five words? No, more words here.', 30000, { phase: 'submitting', ended: { A: 'submit', F: 'submit' } });
  fin.parts.F.essay[LANG + '-F2'] = 'Second essay.'; fin.parts.F.essay_t[LANG + '-F2'] = 31000;
  const sub = G.call('submit', ['S74A', sid1, { state: fin, events: [], ev_from: 0, copy: t1r.copy, seq: 9 }]);
  check(sub && essays(sid1).length === 2 && essays(sid1).find(x => x.qid === LANG + '-F2').text === 'Second essay.', 'submit stores the last text of every essay');
  const tr = G.call('teacherReview', [TC, sid1]), te = tr.questions.find(q => q.qid === LANG + '-F1');
  check(te.typed && /Final essay text/.test(te.essay) && te.words === 10 && te.frq_parts.length === 3 && te.frq_parts.every(p => p.scoring_html), 'teacher review: the typed essay + word count beside the 3 rubric rows with their text');
  const sr0 = G.call('getReview', ['S74A', sid1]).questions.find(q => q.qid === LANG + '-F1');
  check(/Final essay text/.test(sr0.essay) && !sr0.frq_parts.some(p => p.scoring_html), 'student review: own essay shown, no rubric text before the teacher releases it');
  const sc = G.call('teacherFrqScore', [TC, sid1, { qid: LANG + '-F1', by: 'T', parts: [{ part: 'A', points: 1 }, { part: 'B', points: 3 }, { part: 'C', points: 0 }] }]);
  check(sc.ok && sc.ap.frq[0].points === 4 && sc.ap.frq[0].typed && sc.ap.frq[0].words === 10, 'teacher scores the typed essay in 3 rows → 4 / 6');
  G.call('teacherFrqRelease', [TC, sid1, true]);
  const sr1 = G.call('getReview', ['S74A', sid1]).questions.find(q => q.qid === LANG + '-F1');
  check(sr1.frq_parts.every(p => p.scoring_html) && sr1.frq_parts.map(p => p.points).join() === '1,3,0', 'release switch on → the student sees the rubric text + the 3 row points');
  check(G.call('teacherResult', [TC, sid1]).ap.format_note === LANG_NOTE, 'teacher result carries the older-format line');

  console.log('[browser · iPad: Lang — card line, leave at the break, typed essays, reload, offline, other device, paste]');
  const { page, ctx } = await E.newPage('ipad');
  await H.login(page, E.url, 's74d'); await page.waitForSelector('#home-list .form-card[data-form="' + LANG + '"]');
  check((await page.textContent('#home-list .form-card[data-form="' + LANG + '"] .fc-fmt')) === LANG_NOTE, 'card: "' + LANG_NOTE + '"');
  await page.click('#home-list .form-card[data-form="' + LANG + '"] .actions .btn-blue'); await page.waitForSelector('#btn-begin');
  check((await page.textContent('#v-directions .fmt-note')) === LANG_NOTE, 'Directions: the same line');
  await page.click('#btn-begin'); await page.waitForSelector('#qwrap .q.on');
  check(/Highlights & Notes/.test(await page.textContent('#tool-annot')) && await page.isVisible('#tool-annot'), 'Lang MCQ: "Highlights & Notes" button on');
  const finishPart = async () => { await page.click('#btn-nav'); await page.click('#nav-review'); await page.waitForSelector('#v-review.on'); await page.click('#btn-next'); await page.waitForSelector('#modal-root.on'); await page.click('#modal-root .btns button:last-child'); };
  await finishPart();
  await page.waitForSelector('#v-break.on #btn-pause');
  check(/Save and Continue Later/.test(await page.textContent('#v-break.on #btn-pause')), 'after Section I: break with "Save and Continue Later" (N1)');
  await page.click('#btn-pause'); await page.waitForSelector('#scr-home.on .form-card');
  const sidD = G.table('Sessions').find(s => s.student_code === 'S74D').session_id;
  check(sess(sidD).status === 'paused', 'saved for later: Sessions.status paused');
  await page.click('#home-list .form-card[data-form="' + LANG + '"] .actions .btn-blue'); await page.waitForSelector('#btn-begin');
  const dirF = await page.evaluate(() => ({ title: document.querySelector('#tb-title').textContent, t: document.querySelector('#timer .digits').textContent, txt: document.querySelector('#v-directions').innerText }));
  check(/Section II/.test(dirF.title) && dirF.t === '20:00' && /Type your essays in the app/.test(dirF.txt), 'resume opens Section II Directions with its full timer (20:00) and the typing note');
  await page.click('#btn-begin'); await page.waitForSelector('#qwrap .q.on .essay-in');
  const ta = await page.evaluate(() => { const t = document.querySelector('#qwrap .q.on .essay-in'), b = t.closest('.q'); return { spell: t.getAttribute('spellcheck'), ac: t.getAttribute('autocorrect'), cap: t.getAttribute('autocapitalize'), split: b.classList.contains('split'), left: !!b.querySelector('.q-pass .stem'), w: t.getBoundingClientRect().width, h: t.getBoundingClientRect().height, paper: !!b.querySelector('.frq-paper:not([hidden])') }; });
  check(ta.spell === 'false' && ta.ac === 'off' && ta.cap === 'off' && ta.split && ta.left && ta.w > 400 && ta.h > 300 && !ta.paper, 'essay page: prompt / sources left, a plain typing box right (spellcheck=false autocorrect=off autocapitalize=off), no "write on paper" note');
  const E1 = 'The writer opens with a question. ';
  await page.type('#qwrap .q.on .essay-in', E1 + 'Then she answers it.', { delay: 2 });
  await sleep(500);
  check((await page.textContent('#qwrap .q.on .essay-wc')) === '10 words', 'word count under the box (10 words)');
  const lsHas = () => page.evaluate(sid => JSON.stringify(localStorage).indexOf('Then she answers it') >= 0 || null, sidD);
  check(await lsHas(), 'kept on this device at once (local copy)');
  await page.waitForFunction(() => /Saved/.test(document.querySelector('#save-dot') ? document.querySelector('#save-dot').textContent : ''), null, { timeout: 15000 }).catch(() => {});
  await sleep(4000);
  check(essays(sidD).length === 1 && /Then she answers it\.$/.test(essays(sidD)[0].text), 'autosave after a pause in typing → the server has it (FRQ_Essays)');
  await page.reload(); await H.login(page, E.url, 's74d').catch(() => {});
  await page.waitForSelector('#qwrap .q.on .essay-in, #home-list .form-card', { timeout: 30000 });
  if (!(await page.isVisible('#qwrap .q.on .essay-in'))) { await page.click('#home-list .form-card[data-form="' + LANG + '"] .actions .btn-blue'); await page.waitForSelector('#qwrap .q.on .essay-in'); }
  check((await page.inputValue('#qwrap .q.on .essay-in')) === E1 + 'Then she answers it.', 'reload → the essay is back in the box');
  await ctx.setOffline(true);
  await page.focus('#qwrap .q.on .essay-in'); await page.keyboard.press('End');
  await page.keyboard.type(' Offline words stay safe.', { delay: 2 }); await sleep(5000);
  const offSrv = essays(sidD)[0].text, offLs = await page.evaluate(() => JSON.stringify(localStorage).indexOf('Offline words stay safe') >= 0);
  await ctx.setOffline(false);
  await page.waitForFunction(() => /Saved/.test((document.querySelector('#save-dot') || {}).textContent || ''), null, { timeout: 40000 }).catch(() => {});
  await sleep(2500);
  check(!/Offline words/.test(offSrv) && offLs && /Offline words stay safe\.$/.test(essays(sidD)[0].text), 'offline: text kept on the device; back online → the retry saves it');
  // outside paste blocked, own text may be moved
  const pz = await page.evaluate(() => {
    const t = document.querySelector('#qwrap .q.on .essay-in'), dt = new DataTransfer(); dt.setData('text/plain', 'pasted from a website');
    const e1 = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); t.dispatchEvent(e1);
    t.setSelectionRange(4, 10); const cdt = new DataTransfer(); t.dispatchEvent(new ClipboardEvent('copy', { clipboardData: cdt, bubbles: true, cancelable: true }));
    const own = t.value.slice(4, 10), dt2 = new DataTransfer(); dt2.setData('text/plain', own);
    const e2 = new ClipboardEvent('paste', { clipboardData: dt2, bubbles: true, cancelable: true }); t.dispatchEvent(e2);
    return { outside: e1.defaultPrevented, own: e2.defaultPrevented };
  });
  check(pz.outside === true && pz.own === false, 'paste from outside the test is blocked (logged); text copied from the essay itself can be pasted');
  await keep(page, 'v1201_lang_typed_essay_ipad');
  await page.click('#btn-next'); await page.waitForSelector('#qwrap .q.on .essay-in');
  await page.fill('#qwrap .q.on .essay-in', 'Second essay typed here.');
  await page.click('#qwrap .q.on .essay-ph');
  check(await page.isVisible('#qwrap .q.on .essay-ph-note'), '"Upload photos instead" → the photo fallback note for this essay');
  // other device: the newest window takes over and shows the server copy
  await sleep(3500);
  const P3 = (await E.newPage('ipad')).page;
  await H.login(P3, E.url, 's74d'); await P3.waitForSelector('#home-list .form-card[data-form="' + LANG + '"]');
  await P3.click('#home-list .form-card[data-form="' + LANG + '"] .actions .btn-blue'); await P3.waitForSelector('#qwrap .q.on .essay-in');
  const other = await P3.evaluate(() => { const s = window.TZ.st.parts.F.essay || {}; return Object.keys(s).map(k => s[k]).join(' | '); });
  check(/Offline words stay safe\./.test(other) && /Second essay typed here\./.test(other), 'another device: both essays come back from the server');
  // finish on the second device: Check Your Work, Submit → upload only the photo-fallback essay
  await P3.click('#btn-nav'); await P3.click('#nav-review'); await P3.waitForSelector('#v-review.on');
  check(/Essays: 2 of 2 typed/.test(await P3.textContent('#v-review')), 'Check Your Work: "Essays: 2 of 2 typed"');
  await P3.click('#btn-next'); await P3.waitForSelector('#modal-root.on'); await P3.click('#modal-root .btns button:last-child');
  await P3.waitForSelector('#v-upload.on .up-q');
  const upl = await P3.$$eval('#v-upload .up-q h2 span:first-child', a => a.map(x => x.textContent));
  check(upl.join() === 'Question 2', 'upload screen asks only for the essay the student chose photos for (Question 2)');
  const photo = await L.photoPng(E);
  await L.uploadAndSubmit(P3, photo);
  check(['completed', 'timeout'].includes(sess(sidD).status) && Number(sess(sidD).n_sittings) === 2, 'submitted; 2 sittings (left at the break), counted as for SAT');

  console.log('[browser · teacher: typed essay beside the 3 rubric rows, older-format line]');
  const T = (await E.newPage('ipad')).page;
  await H.login(T, E.url, TC.toLowerCase()); await T.waitForSelector('#scr-teacher.on .t-card');
  await T.click('.t-open[data-sid="' + sidD + '"]'); await T.waitForSelector('#scr-result.on .ap-score');
  const tres = await T.evaluate(() => ({ note: (document.querySelector('#result-body .fmt-note') || {}).textContent, tab: document.querySelector('#result-body .frq-tab').innerText }));
  check(tres.note === LANG_NOTE && /\b1[0-9] words\b/.test(tres.tab) && /1 photo/.test(tres.tab), 'teacher result: the older-format line; FRQ table shows words for typed essays (+ the fallback photo)');
  await T.click('#result-body .frq-open[data-q="' + LANG + '-F1"]'); await T.waitForSelector('#v-question.on .q.frq-view.on');
  const tv = await T.evaluate(() => { const b = [...document.querySelectorAll('#qwrap .q.frq-view')].find(x => x.offsetParent);
    return { essay: (b.querySelector('.q-pass .frq-essay') || {}).textContent || '', rows: b.querySelectorAll('.frq-row').length, max: [...b.querySelectorAll('.frq-pts')].map(i => i.max).join(), h: (b.querySelector('.frq-essay-h') || {}).textContent, rowTop: Math.round(b.querySelector('.frq-row').getBoundingClientRect().top), vh: innerHeight }; });
  check(tv.rowTop < tv.vh - 100, 'the first rubric row is on screen without scrolling (row at ' + tv.rowTop + ' px of ' + tv.vh + ')');
  check(/Offline words stay safe\./.test(tv.essay) && tv.rows === 3 && tv.max === '1,4,1' && /words/.test(tv.h), 'scoring screen: the typed essay on the left, Row A 0–1 · B 0–4 · C 0–1 on the right');
  const ins = await T.$$('#qwrap .q.frq-view.on .frq-pts');
  await ins[0].fill('1'); await ins[1].fill('3'); await ins[2].fill('1');
  await T.click('#qwrap .q.frq-view.on .frq-save'); await T.waitForFunction(() => /Saved/.test(document.querySelector('#qwrap .q.frq-view.on .frq-st').textContent));
  check(G.table('FRQ_Scores').filter(r => r.session_id === sidD && r.qid === LANG + '-F1').map(r => r.points).join() === '1,3,1', 'scores saved per row (1, 3, 1)');
  await keep(T, 'v1201_lang_typed_essay_scoring_ipad');

  console.log('[browser · student result: essay text + rows]');
  G.call('teacherFrqRelease', [TC, sidD, true]);
  const SP = (await E.newPage('ipad')).page;
  await H.login(SP, E.url, 's74d'); await SP.waitForSelector('#home-list .form-card[data-form="' + LANG + '"]');
  await SP.click('#home-list .form-card[data-form="' + LANG + '"] .fc-view'); await SP.waitForSelector('#scr-result.on .ap-score');
  await SP.click('#result-body .frq-open[data-q="' + LANG + '-F1"]'); await SP.waitForSelector('#v-question.on .q.frq-view.on');
  const sv = await SP.evaluate(() => { const b = [...document.querySelectorAll('#qwrap .q.frq-view')].find(x => x.offsetParent); return { essay: (b.querySelector('.frq-essay') || {}).textContent || '', got: [...b.querySelectorAll('.frq-got')].map(x => x.textContent).join('|'), guide: b.querySelectorAll('.frq-guide').length }; });
  check(/Offline words stay safe\./.test(sv.essay) && /1 \/ 1/.test(sv.got) && /3 \/ 4/.test(sv.got) && sv.guide === 3, 'student review: own essay + row points (1/1, 3/4, 1/1) + rubric text after release');

  console.log('[browser · iPad: Calc — leave after EVERY part, resume = next part, paper FRQ, older-format line]');
  const C = (await E.newPage('ipad')).page;
  await H.login(C, E.url, 's74e'); await C.waitForSelector('#home-list .form-card[data-form="' + CALC + '"]');
  check((await C.textContent('#home-list .form-card[data-form="' + CALC + '"] .fc-fmt')) === CALC_NOTE, 'card: "' + CALC_NOTE + '"');
  const cardBtn = '#home-list .form-card[data-form="' + CALC + '"] .actions .btn-blue';
  await C.click(cardBtn); await C.waitForSelector('#btn-begin');
  check((await C.textContent('#v-directions .fmt-note')) === CALC_NOTE, 'Directions: the same line');
  await C.click('#btn-begin'); await C.waitForSelector('#qwrap .q.on');
  const ann = await C.evaluate(() => ({ lbl: document.querySelector('#tool-annot').textContent, vis: !!document.querySelector('#tool-annot').offsetParent && !document.querySelector('#tool-annot').classList.contains('hidden'), font: getComputedStyle(document.querySelector('#qwrap .q.on .ctext') || document.body).fontFamily }));
  check(/Highlights & Notes/.test(ann.lbl) && ann.vis && /Noto Serif/.test(ann.font), 'Calc MCQ: "Highlights & Notes" on, choices in the serif face (A)');
  const order = [], sids = {};
  for (let k = 0; k < 4; k++) {
    const p = await C.evaluate(() => window.TZ.st.current_part);
    if (p === 'FA' || p === 'FB') {
      const fq = await C.evaluate(() => { const b = document.querySelector('#qwrap .q.on'); return { paper: (b.querySelector('.frq-paper') || {}).textContent || '', box: !!b.querySelector('.essay-in, textarea') }; });
      check(/Write your answers on paper, then take photos and upload them/.test(fq.paper) && !fq.box, 'FRQ ' + p + ': "Write your answers on paper, then take photos and upload them", no typing box (N2)');
    }
    await C.click('#btn-nav'); await C.click('#nav-review'); await C.waitForSelector('#v-review.on'); await C.click('#btn-next'); await C.waitForSelector('#modal-root.on'); await C.click('#modal-root .btns button:last-child');
    if (k === 3) break;
    const PB = '#v-transition.on #btn-pause, #v-break.on #btn-pause';
    await C.waitForSelector(PB);
    const scr = await C.evaluate(() => document.querySelector('#v-break.on') ? 'break' : 'transition');
    await C.click(PB); await C.waitForSelector('#scr-home.on .form-card');   // (found by this test: the break screen's button was the old hidden one)
    await C.click(cardBtn); await C.waitForSelector('#btn-begin');
    const d = await C.evaluate(() => ({ part: window.TZ.st.current_part, t: document.querySelector('#timer .digits').textContent }));
    order.push(p + '→' + scr + '→' + d.part + '@' + d.t);
    await C.click('#btn-begin'); await C.waitForSelector('#qwrap .q.on');
  }
  check(order.join(' ') === 'A→transition→B@4:00 B→break→FA@4:00 FA→transition→FB@4:00', 'Save and Continue Later after Part A, Part B (break), FRQ Part A; each resume opens the next part with its full timer (' + order.join(' ') + ')');
  await C.waitForSelector('#v-upload.on .up-q');
  const sidE = G.table('Sessions').find(s => s.student_code === 'S74E').session_id;
  await L.uploadAndSubmit(C, photo);
  const plog = G.table('Part_Log').filter(r => r.session_id === sidE).map(r => r.part + ':' + r.sitting_no).join();
  check(Number(sess(sidE).n_sittings) === 4 && plog === 'A:1,B:2,FA:3,FB:4', '4 sittings (Sessions.n_sittings = 4; Part_Log ' + plog + ')');

  console.log('[browser · phone 390 + laptop 1440: typed essay page fits]');
  for (const [dev, code] of [['phone', 'S74F'], ['desktop', 'S74G']]) {
    const pg = (await E.newPage(dev)).page;
    const run = await L.runStudent(pg, E, G, code, LANG, {});
    const fr = run.qs.filter(m => m.type === 'frq'), bad = run.qs.filter(m => m.mjErr || m.raw || m.broken.length || m.nOver || m.docOver);
    check(fr.length === 2 && fr.every(m => m.typed && m.typed.spell === 'false' && m.typed.h >= 250) && !bad.length, dev + ': 2 typed essays, box ≥ 250 px high, no sideways overflow' + (bad.length ? ' — ' + JSON.stringify(bad[0]) : ''));
    check(run.end === 'result' && essays(run.sid).length === 2, dev + ': submitted straight after Section II (no photos needed), 2 essays stored');
  }
  H.englishOnly(E);
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
