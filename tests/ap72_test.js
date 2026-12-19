// #72 v1.20.1 AP presentation parity + fixes (made-up forms only: MOCK-APLANG, MOCK-APCALC, MOCK-APECON — no real exam text).
// Server: Lang passage once per set (build), subject MCQ directions (Lang / Econ, no "Solve each…"), Section II numbered 1..N in
// test order ("Question 3 of 3"), scoring text without the data's own heading / total line, Lang essay in 3 rubric rows
// (A 0–1 · B 0–4 · C 0–1) + the year's notes for the teacher only, fewer MCQ than the profile (x/4, own multiplier), skill
// names once ("Diction", not "Diction Diction"). Browser (iPad 1180×820, phone 390×844, laptop 1440×900): Lang split pane with
// line numbers + shared passage highlights; Calc: Part numbers restart at 1, "Question X of N", calculator button only in
// calculator parts, graph choices (letter left of its graph, top-aligned, ≥ 300 px), no sideways overflow, 0 MathJax errors,
// 0 broken images, choices = data; upload in order; teacher: one scoring heading, Lang 3 point boxes; all right → max, all wrong → 0.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_ap72';
const fs = require('fs'), path = require('path');
const H = require('./h'); const { check, sleep, shot } = H;
const L = require('./ap72lib');
const LANG = 'MOCK-APLANG', CALC = 'MOCK-APCALC', ECON = 'MOCK-APECON', TC = 'TEACH-72';
const OUT = process.env.V1201_SHOTS || '';
const keep = async (page, name) => { await shot(page, name); if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.copyFileSync(path.join(H.SHOTS, name + '.png'), path.join(OUT, name + '.png')); } };

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  ['S72A', 'S72B', 'S72C', 'S72D', 'S72E', 'S72F', 'S72G', 'S72H', 'S72I'].forEach(c => G.sheets.Students.rows.push([c, 'Student ' + c, 'ALL', 'Yes', '']));
  G.sheets.Settings.rows.push(['teacher_code', TC, '']);
  G.ctx.doGet({ parameter: { update: '1' } });
  const raw = id => G.ctx.formDataRaw_(id);

  console.log('[build: Lang passage once per set, subject directions, Section II numbers, scoring text]');
  const lr = raw(LANG), cr = raw(CALC), er = raw(ECON);
  const lq = lr.questions.filter(q => q.type !== 'frq');
  check(lr.passages && Object.keys(lr.passages).length === 2 && lq.map(q => q.passage_id).join() === 'P1,P1,P2,P2' && lq.every(q => !/<div|<b>\d+\.<\/b>/.test(q.stem_html)),
    'Lang: 2 passages stored once each (P1, P2), questions point to them, the stem keeps only the question (no passage, no printed "1.")');
  check(!/<b>Notes<\/b>/.test(JSON.stringify(lr.passages)) && /pass-set/.test(lr.passages.P1) && /position:absolute/.test(lr.passages.P1), 'passage: line numbers kept, footnotes kept, no "Notes" heading (not in the booklet), no boxed set frame');
  const lp = G.ctx.profileFor_(LANG), ep = G.ctx.profileFor_(ECON), cp = G.ctx.profileFor_(CALC);
  check(lp.parts[0].layout === 'split' && !/Solve each/.test(lp.parts[0].directions_html) && /passages from prose works/.test(lp.parts[0].directions_html) && /Type each essay/.test(lp.parts[1].directions_html) && lp.parts[1].typed === true,
    'Lang Part A: split layout, its own directions (no "Solve each of the following problems"); essays typed in the app (#74): "Type each essay"');
  check(!/Solve each/.test(ep.parts[0].directions_html) && /five answer choices/.test(ep.parts[0].directions_html) && /four-function calculator/.test(ep.parts[0].directions_html) && !/MAY NOT BE USED/.test(ep.parts[0].directions_html) && !ep.parts[0].calculator,
    'Econ: own directions + the four-function calculator note, no Desmos');
  check(cp.parts.map(p => p.part + ':' + (p.calculator ? 'calc' : 'no')).join() === 'A:no,B:calc,FA:calc,FB:no' && /In this exam/.test(cp.parts[0].directions_html) && /MAY NOT BE USED/.test(cp.parts[0].directions_html) && /GRAPHING CALCULATOR IS REQUIRED/.test(cp.parts[1].directions_html),
    'Calc: calculator in Part B + FRQ Part A only; each part\'s directions say so');
  const cf = cr.questions.filter(q => q.type === 'frq');
  check(cf.map(q => q.part + q.display_no + '→' + q.no + '/' + q.no_of).join() === 'FA1→1/3,FB1→2/3,FB2→3/3', 'Section II numbered 1..N across its parts in test order (FA 1 · FB 2, 3), "of 3"');
  check(cf.every(q => q.frq_parts.every(p => !/Scoring \(as printed\)|Total for this part/.test(p.scoring_html) && /made-up setup/.test(p.scoring_html))), 'scoring text: the data\'s own "Scoring (as printed):" + "Total for this part" lines removed (the app prints one heading)');

  console.log('[fewer MCQ than the profile: x/4 and the form\'s own multiplier]');
  const reg = G.ctx.profileFor_(ECON).parts[0];
  const eRight = L.playServer(G, 'S72A', ECON, true), eWrong = L.playServer(G, 'S72B', ECON, false);
  const er1 = G.call('teacherResult', [TC, eRight.sid]).ap, er0 = G.call('teacherResult', [TC, eWrong.sid]).ap;
  check(reg.n === 4 && er1.mcq.n === 4 && er1.mcq.right === 4 && er1.mcq.weighted === 60 && er0.mcq.right === 0 && er0.mcq.weighted === 0, 'Econ form with 4 of 60 MCQ: 4/4 right → weighted 60 (× 15, its own multiplier), all wrong → 0/4');
  const s1 = L.scoreAll(G, TC, eRight.sid, ECON, true).ap;
  check(s1.composite === 90 && s1.composite_max === 90 && s1.score === 5, 'all right + full FRQ points → composite 90 of 90 (60 + 20 × 1.5) → AP 5');
  const s0 = L.scoreAll(G, TC, eWrong.sid, ECON, false).ap;
  check(s0.composite === 0 && s0.score === 1, 'all wrong + 0 FRQ points → composite 0 → AP 1');

  console.log('[Lang essay: 3 rubric rows, the year\'s notes for the teacher only]');
  const la = L.playServer(G, 'S72C', LANG, true);
  const stuRev = G.call('getReview', ['S72C', la.sid]), essay = stuRev.questions.find(q => q.type === 'frq');
  check(essay.rubric_rows === true && essay.frq_parts.map(p => p.label + ':' + p.row_title + ':' + p.max_points).join() === 'A:Thesis:1,B:Evidence and Commentary:4,C:Sophistication:1' && !essay.scoring_ref_html && !essay.frq_parts.some(p => p.scoring_html),
    'essay = Row A Thesis 0–1 · Row B Evidence and Commentary 0–4 · Row C Sophistication 0–1; the student sees no rubric text / notes before release');
  const bad = G.call('teacherFrqScore', [TC, la.sid, { qid: LANG + '-F1', by: 'T', parts: [{ part: 'B', points: 5 }] }]);
  check(bad.ok === false && /0–4/.test(bad.msg), 'Row B takes 0–4 (5 refused)');
  const ok3 = G.call('teacherFrqScore', [TC, la.sid, { qid: LANG + '-F1', by: 'T', parts: [{ part: 'A', points: 1 }, { part: 'B', points: 3 }, { part: 'C', points: 0 }] }]);
  check(ok3.ok && ok3.ap.frq[0].points === 4 && ok3.ap.frq[0].max === 6 && ok3.ap.frq[0].scored, 'the teacher enters 3 numbers (1 + 3 + 0) → essay 4 / 6');
  const tRev = G.call('teacherReview', [TC, la.sid]), tEssay = tRev.questions.find(q => q.type === 'frq');
  check(/made-up 0–9/i.test(tEssay.scoring_ref_html || '') && tEssay.frq_parts.every(p => /rub-pt/.test(p.scoring_html)), 'teacher: each row\'s rubric text + the year\'s own notes (teacher reference)');
  check(tRev.questions.filter(q => q.part === 'A').every(q => !/Diction \(Diction\)/.test(q.skill || '')) && tRev.questions.find(q => q.part === 'A').skill === 'Diction', 'skill on the teacher bar: "Diction", not "Diction (Diction)"');
  const tRes = JSON.stringify(G.call('teacherResult', [TC, la.sid]));
  check(!/Diction Diction|Purpose Purpose/.test(tRes), 'teacher result / report: no doubled tag names');

  console.log('[browser · iPad: Calc — numbers per part, calculator per part, graph choices, FRQ numbering, upload order]');
  const photo = await L.photoPng(E);
  const { page } = await E.newPage('ipad');
  const run = await L.runStudent(page, E, G, 'S72D', CALC, {});
  const q = run.qs, bad1 = q.filter(m => m.mjErr || m.raw || m.broken.length || m.nOver || m.docOver || (m.type !== 'frq' && m.choices !== m.dataChoices));
  check(run.cardTitle === 'AP Calculus AB · Practice Exam 2098', 'card title "AP Calculus AB · Practice Exam 2098"');
  check(q.map(m => m.part + ':' + m.num + ':' + m.nav.replace('Question ', '')).join(' ') === 'A:1:1 of 2 A:2:2 of 2 B:1:1 of 2 B:2:2 of 2 FA:1:1 of 3 FB:2:2 of 3 FB:3:3 of 3',
    'number box + "Question X of N": Part A 1–2, Part B 1–2 (printed 76–77), Section II 1 · 2 · 3 of 3 (' + q.map(m => m.part + m.num).join(' ') + ')');
  check(q.map(m => m.part + ':' + (m.calc ? 'calc' : 'no')).join() === 'A:no,A:no,B:calc,B:calc,FA:calc,FB:no,FB:no', 'Desmos button exactly in the calculator parts (Part B, FRQ Part A), never in Part A / FRQ Part B');
  check(q.every(m => /Noto Serif/.test(m.serif)), 'question text in the serif face of the SAT screens (' + q[0].serif.split(',')[0] + ')');
  const gq = q.find(m => m.imgCh.length);
  check(gq && gq.imgCh.length === 4 && gq.imgCh.every(c => c.left && c.top && c.w >= 300), 'graph choices: letter circle left of its graph, top-aligned, graph ≥ 300 px wide (' + (gq ? gq.imgCh.map(c => c.L + ' ' + c.w + '×' + c.h).join(', ') : '-') + ')');
  check(!bad1.length && q.length === 7, 'render check, 7 questions: 0 MathJax errors / raw TeX, 0 broken images, no sideways overflow, choices = data' + (bad1.length ? ' — ' + JSON.stringify(bad1[0]) : ''));
  check(run.dirs.length === 4 && /In this exam/.test(run.dirs[0].text) && /No\s+calculator/.test(run.dirs[0].text) && /MAY NOT BE USED/.test(run.dirs[0].text) && /Yes\s+calculator/.test(run.dirs[1].text) && /GRAPHING CALCULATOR IS REQUIRED/.test(run.dirs[1].text), 'a Directions screen per part with its time, calculator rule and notes');
  const upl = await L.uploadAndSubmit(page, photo);
  check(upl.labels.join() === 'Question 1,Question 2,Question 3', 'upload screen lists the free response in order (Question 1, 2, 3)');
  const cres = L.scoreAll(G, TC, upl.sid, CALC, true).ap;
  check(cres.mcq.right === 4 && cres.mcq.n === 4 && cres.score === 5 && cres.composite === cres.composite_max, 'key answers through the real screen → 4/4, full FRQ points → composite = max, AP 5');

  console.log('[browser · teacher: one scoring heading per part, FRQ numbers]');
  const T = await E.newPage('ipad');
  await H.login(T.page, E.url, TC.toLowerCase()); await T.page.waitForSelector('#scr-teacher.on .t-card');
  await T.page.click('.t-open[data-sid="' + upl.sid + '"]'); await T.page.waitForSelector('#scr-result.on .ap-score');
  check(/FRQ 1[\s\S]*FRQ 2[\s\S]*FRQ 3/.test(await T.page.textContent('#result-body .frq-tab')), 'teacher result: FRQ 1, FRQ 2, FRQ 3');
  await T.page.click('#result-body .frq-open[data-q="' + CALC + '-FB2"]'); await T.page.waitForSelector('#v-question.on .q.frq-view.on');
  const tv = await T.page.evaluate(() => { const b = [...document.querySelectorAll('#qwrap .q.frq-view')].find(x => x.offsetParent); return { h: b.querySelectorAll('.frq-guide-h').length, parts: b.querySelectorAll('.frq-p').length, txt: b.textContent, num: b.querySelector('.q-num').textContent }; });
  check(tv.h === 2 && tv.parts === 2 && !/Scoring \(as printed\)|Total for this part/.test(tv.txt) && tv.num === '3', 'scoring screen: one "Scoring guideline · 3 points" heading per part, no doubled heading, number box 3');

  console.log('[browser · iPad: Lang split pane, passage once per set, shared highlights, essay booklet]');
  const P2 = (await E.newPage('ipad')).page;
  let hlDone = false;
  const lrun = await L.runStudent(P2, E, G, 'S72E', LANG, { onQuestion: async (pg, m) => {
    if (m.qid === LANG + '-A01' && !hlDone) {     // highlight a passage word on Q1 (offsets in the passage pane)
      await pg.evaluate(() => { const p = document.querySelector('#qwrap .q.on .q-text-pass'); const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (/lamplighter/.test(n.data)) break;
        const i = n.data.indexOf('lamplighter'), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 11); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
      await pg.click('#tool-annot'); await sleep(300); hlDone = true;
    }
  } });
  const lm = lrun.qs.filter(m => m.type !== 'frq');
  check(lrun.cardTitle === 'AP English Language · Practice Exam 2099' && lm.every(m => m.split && m.passage > 200 && m.passLines >= 1), 'Lang MCQ: split pane like SAT Reading and Writing (passage left with line numbers, question right)');
  check(lm.every(m => /Serif|Georgia/i.test(m.serif)) && lm.every(m => !m.calc) && lm.map(m => m.num).join() === '1,2,3,4', 'serif text, no calculator button, numbers 1–4');
  const shared = await P2.evaluate(() => window.TZ.st.parts.A.hl);
  const ids = k => (shared[k] || []).filter(h => h.r === 'p').map(h => h.id).join();
  check(ids('MOCK-APLANG-A01') && ids('MOCK-APLANG-A01') === ids('MOCK-APLANG-A02') && !ids('MOCK-APLANG-A03'), 'a passage highlight made on question 1 is on question 2 too (same passage), not on the next set');
  const em = lrun.qs.find(m => m.type === 'frq');
  check(em && em.frqParts === 0 && em.nav === 'Question 1 of 1' && lrun.dirs.length === 2 && /Type your essays in the app/.test(lrun.dirs[1].text) && em.typed, 'essay page: the prompt, no rubric rows for the student, "Question 1 of 1", a typing box (#74)');
  const bad2 = lrun.qs.filter(m => m.mjErr || m.raw || m.broken.length || m.nOver || m.docOver);
  check(!bad2.length, 'Lang render check: no errors / overflow' + (bad2.length ? ' — ' + JSON.stringify(bad2[0]) : ''));
  const lup = await L.uploadAndSubmit(P2, photo); if (!lup.sid) lup.sid = lrun.sid;

  console.log('[browser · teacher: Lang essay scored in 3 rows]');
  await T.page.goto(E.url); await H.login(T.page, E.url, TC.toLowerCase()); await T.page.waitForSelector('#scr-teacher.on .t-card');
  await T.page.click('.t-open[data-sid="' + lup.sid + '"]'); await T.page.waitForSelector('#scr-result.on .ap-score');
  await T.page.click('#result-body .frq-open[data-q="' + LANG + '-F1"]'); await T.page.waitForSelector('#v-question.on .q.frq-view.on');
  const le = await T.page.evaluate(() => { const b = [...document.querySelectorAll('#qwrap .q.frq-view')].find(x => x.offsetParent);
    return { rows: [...b.querySelectorAll('.frq-row .frq-pr')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), max: [...b.querySelectorAll('.frq-pts')].map(i => i.max), ref: !!b.querySelector('details.frq-ref') }; });
  check(le.rows.length === 3 && /Row A Thesis/.test(le.rows[0]) && /Row B Evidence and Commentary/.test(le.rows[1]) && /Row C Sophistication/.test(le.rows[2]) && le.max.join() === '1,4,1' && le.ref,
    'teacher scoring screen: Row A Thesis (0–1) · Row B Evidence and Commentary (0–4) · Row C Sophistication (0–1), 3 point boxes, the year\'s notes folded');
  await keep(T.page, 'v1201_mock_lang_rows');

  console.log('[browser · phone 390 + laptop 1440: render check]');
  for (const dev of ['phone', 'desktop']) {
    const pg = (await E.newPage(dev)).page;
    const r = await L.runStudent(pg, E, G, dev === 'phone' ? 'S72F' : 'S72G', CALC, {});
    const bb = r.qs.filter(m => m.mjErr || m.raw || m.broken.length || m.nOver || m.docOver);
    check(r.qs.length === 7 && !bb.length, dev + ': 7 questions, no sideways overflow outside a scroll box, 0 MathJax errors, 0 broken images' + (bb.length ? ' — ' + JSON.stringify(bb[0]) : ''));
    if (dev === 'phone') { const g = r.qs.find(m => m.imgCh.length); check(g && g.imgCh.every(c => c.left && c.top && c.w >= 250), 'phone: graph choices letter left, top-aligned, graph fills the width (' + (g ? g.imgCh.map(c => c.w).join(',') : '') + ')'); }
    const pg2 = (await E.newPage(dev)).page;
    const r2 = await L.runStudent(pg2, E, G, dev === 'phone' ? 'S72H' : 'S72I', LANG, {});
    const b2 = r2.qs.filter(m => m.mjErr || m.raw || m.broken.length || m.nOver || m.docOver);
    check(!b2.length, dev + ': Lang passage + essay without sideways overflow (long lines scroll inside the passage box)' + (b2.length ? ' — ' + JSON.stringify(b2[0]) : ''));
  }
  H.englishOnly(E);
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
