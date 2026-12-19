// #72 LOCAL ONLY (real forms — never in CI, never committed output): every AP form through the real student screen.
//   DATA_DIR=<folder of built Data_*.gs of the real forms> FORMS=APCAB-2012,… DEVS=ipad,desktop,phone OUT=<results.json> node ap72_real.js
// ipad: the whole attempt as a student (open every question, answer with the key), upload a photo per FRQ, submit, the teacher
// scores every FRQ part full → MCQ max + AP 5 (unit test 100 %); a second attempt all wrong (server) + 0 FRQ points → 0 / AP 1.
// desktop / phone: every question opened again (render check only). Per question: number box, "Question X of N", calculator
// button, MathJax errors / raw TeX, broken images, sideways overflow outside a scroll box, choices = data, graph-choice layout + size.
// getTest time per form (server side, harness). SHOTS_DIR: screenshots for the sign-off page (iPad).
const fs = require('fs'), path = require('path');
const H = require('./h'); const { sleep } = H;
const L = require('./ap72lib');
const FORMS = (process.env.FORMS || '').split(',').filter(Boolean), DEVS = (process.env.DEVS || 'ipad').split(','), OUT = process.env.OUT || 'ap72_real.json';
const SHOTS = process.env.SHOTS_DIR || '';
const TC = 'TEACH-72R';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  G.sheets.Settings.rows.push(['teacher_code', TC, '']);
  let k = 0; const codes = {};
  FORMS.forEach(f => DEVS.concat(['wrong']).forEach(d => { const c = 'R' + (++k); codes[f + '|' + d] = c; G.sheets.Students.rows.push([c, 'Real ' + c, 'ALL', 'Yes', '']); }));
  G.ctx.doGet({ parameter: { update: '1' } });
  const res = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const photo = await L.photoPng(E);
  for (const fid of FORMS) {
    const R = res[fid] = res[fid] || {};
    const raw = G.ctx.formDataRaw_(fid);
    if (!raw) { R.error = 'form not in DATA_DIR'; continue; }
    const mcq = raw.questions.filter(q => q.type !== 'frq' && !q.retired), frq = raw.questions.filter(q => q.type === 'frq');
    // load time: getTest on the server side (JSON parse + payload), first call of this form in this process
    try { G.ctx._formCache && Object.keys(G.ctx._formCache).forEach(x => delete G.ctx._formCache[x]); } catch (e) {}
    const t0 = Date.now(); const gt = G.call('getTest', [codes[fid + '|wrong'], fid, { fresh: true }]); R.getTest_ms = Date.now() - t0;
    R.payload_kb = Math.round(JSON.stringify(gt).length / 1024);
    for (const dev of DEVS) {
      const t1 = Date.now();
      let page, ctx;
      try {
        ({ page, ctx } = await E.newPage(dev));
        const shotsHere = dev === 'ipad' && SHOTS;
        const firstShot = {};
        const run = await L.runStudent(page, E, G, codes[fid + '|' + dev], fid, { onQuestion: shotsHere ? async (pg, m, q) => {
          const kind = q.type === 'frq' ? 'frq' : m.imgCh.length ? 'graph' : (q.figures || []).length ? 'fig' : m.split ? 'split' : null;
          if (kind && !firstShot[kind]) { firstShot[kind] = 1; fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, fid + '_' + kind + '.png') }); }
        } : null });
        const qs = run.qs;
        const exp = q => q.type === 'frq' ? q.no : q.display_no;
        const byId = {}; raw.questions.forEach(q => { byId[q.qid] = q; });
        const issues = [];
        qs.forEach(m => {
          const q = byId[m.qid], why = [];
          if (m.mjErr) why.push('MathJax error ' + m.mjErr);
          if (m.raw) why.push('raw TeX');
          if (m.broken.length) why.push('broken image ' + m.broken.join('|'));
          if (m.nOver || m.docOver) why.push('overflow ' + m.over.join('|'));
          if (m.type !== 'frq' && m.choices !== m.dataChoices) why.push('choices ' + m.choices + '≠' + m.dataChoices);
          if (String(m.num) !== String(exp(q))) why.push('number box ' + m.num + '≠' + exp(q));
          const part = raw.profile.parts.find(p => p.part === q.part);
          if (m.calc !== !!part.calculator) why.push('calculator button ' + m.calc + ' in a part with calculator ' + part.calculator);
          if (m.imgCh.some(c => !c.left || !c.top)) why.push('graph choice letter not left/top');
          if (dev !== 'phone' && m.imgCh.some(c => c.w < 300)) why.push('graph choice < 300 px');
          if (part.layout === 'split' && !m.split) why.push('no split pane');
          if (m.type === 'frq' && !!part.typed !== !!m.typed) why.push(part.typed ? 'no typing box' : 'typing box in a paper part');   // #74 N2 / N3
          if (m.type === 'frq' && m.typed && !(m.typed.spell === 'false' && m.typed.ac === 'off' && m.typed.cap === 'off' && m.typed.h >= 200 && m.split)) why.push('typing box ' + JSON.stringify(m.typed));
          if (m.type === 'frq' && !part.typed && !/on paper, then take photos and upload them/.test(m.paperText)) why.push('paper note "' + m.paperText.slice(0, 60) + '"');
          if (why.length) issues.push(m.part + ':' + m.num + ' ' + m.qid + ' — ' + why.join('; '));
        });
        const fmtNote = (raw.profile.ap || {}).format_note || '';
        if (/economics/i.test((raw.profile.ap || {}).subject || '') && /older format/i.test(fmtNote)) issues.push('Micro/Macro must not carry an "older format" line (#75): "' + fmtNote + '"');
        if (run.cardFmt !== fmtNote) issues.push('card format line "' + run.cardFmt + '" ≠ "' + fmtNote + '"');                      // #74 N4
        run.dirs.forEach(d => { if (d.fmt !== fmtNote) issues.push('directions format line "' + d.fmt + '" (' + d.title + ')'); });
        const D = R[dev] = { questions: qs.length, format_note: fmtNote, typed: qs.filter(m => m.typed).length, expected: mcq.length + frq.length, issues, dirs: run.dirs.map(d => d.title), part_build_ms: run.dirs.map(d => d.ms), card: run.cardTitle,
          nav: qs.map(m => m.nav).filter((x, i, a) => a.indexOf(x) === i).length, seconds: Math.round((Date.now() - t1) / 1000) };
        if (dev === 'ipad') {
          D.image_choices = qs.filter(m => m.imgCh.length).map(m => ({ qid: m.qid, part: m.part, no: m.num, sizes: m.imgCh.map(c => c.L + ' ' + c.w + '×' + c.h) }));
          D.frq_nav = qs.filter(m => m.type === 'frq').map(m => m.part + ' ' + m.num + ' · ' + m.nav);
          D.calc_by_part = {}; qs.forEach(m => { D.calc_by_part[m.part] = m.calc; });
          D.directions_ok = run.dirs.length === raw.profile.parts.length && run.dirs.every(d => !(/English|Econom/i.test(raw.profile.exam) && /Solve each/.test(d.text)));
          if (frq.length) {
            const up = await L.uploadAndSubmit(page, photo); if (!up.sid) up.sid = run.sid;
            const typedQ = frq.filter(q => (raw.profile.parts.find(p => p.part === q.part) || {}).typed);
            D.upload_labels = up.labels;
            D.upload_ok = up.labels.join() === frq.filter(q => typedQ.indexOf(q) < 0).sort((a, b) => a.no - b.no).map(q => 'Question ' + q.no).join();
            if (typedQ.length) {                                                // #74 typed essays: stored privately, shown to the teacher
              const rows = G.table('FRQ_Essays').filter(r => r.session_id === up.sid), tr = G.call('teacherReview', [TC, up.sid]);
              D.essays = { stored: rows.length, of: typedQ.length, words: rows.map(r => Number(r.words)), teacher_sees: tr.questions.filter(q => q.typed && String(q.essay || '').length > 100).length };
              D.essays_ok = D.essays.stored === typedQ.length && D.essays.teacher_sees === typedQ.length;
              if (!D.essays_ok) issues.push('typed essays ' + JSON.stringify(D.essays));
            }
            const ap = L.scoreAll(G, TC, up.sid, fid, true).ap;
            D.right = { mcq: ap.mcq.right + '/' + ap.mcq.n, frq: ap.frq_points + '/' + ap.frq_max, score: ap.score, composite: ap.composite, composite_max: ap.composite_max, pct: ap.points ? ap.points.pct : null };
            D.right_ok = ap.mcq.right === mcq.length && ap.mcq.n === mcq.length && (ap.unit_test ? ap.points.pct === 100 : ap.score === 5 && ap.composite === ap.composite_max);
            R.sid_right = up.sid;
            if (SHOTS && typedQ.length) {                                       // #74 sign-off: teacher scoring of a typed essay
              const T = await E.newPage('ipad');
              try {
                await H.login(T.page, E.url, TC.toLowerCase()); await T.page.waitForSelector('#scr-teacher.on .t-card');
                await T.page.click('.t-open[data-sid="' + up.sid + '"]'); await T.page.waitForSelector('#scr-result.on .ap-score');
                await T.page.click('#result-body .frq-open[data-q="' + typedQ[0].qid + '"]'); await T.page.waitForSelector('#v-question.on .q.frq-view.on'); await sleep(600);
                await T.page.screenshot({ path: path.join(SHOTS, fid + '_tscore.png') });
              } catch (e) { issues.push('teacher typed-essay screen: ' + String(e.message).split('\n')[0]); }
              await T.ctx.close();
            }
          } else {
            await page.waitForSelector('#scr-result.on', { timeout: 60000 });
            const ap = G.call('teacherResult', [TC, await page.evaluate(() => window.TZ.st.session_id)]).ap;
            D.right_ok = ap.mcq.right === mcq.length;
          }
        }
      } catch (e) { R[dev] = Object.assign(R[dev] || {}, { error: String(e && e.message || e).split('\n')[0] }); }
      try { if (ctx) await ctx.close(); } catch (e) {}
      fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
    }
    // all wrong (server side) + 0 FRQ points
    try {
      const w = L.playServer(G, codes[fid + '|wrong'], fid, false);
      const ap = frq.length ? L.scoreAll(G, TC, w.sid, fid, false).ap : G.call('teacherResult', [TC, w.sid]).ap;
      R.wrong = { mcq: ap.mcq.right + '/' + ap.mcq.n, score: ap.score, composite: ap.composite, pct: ap.points ? ap.points.pct : null };
      R.wrong_ok = ap.mcq.right === 0 && (ap.unit_test ? ap.points.pct === 0 : ap.score === 1 && ap.composite === 0);
    } catch (e) { R.wrong = { error: String(e.message || e).split('\n')[0] }; R.wrong_ok = false; }
    fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
    console.log(fid, JSON.stringify({ getTest_ms: R.getTest_ms, ipad: R.ipad && (R.ipad.error || (R.ipad.issues.length + ' issues, right ' + R.ipad.right_ok)), desktop: R.desktop && (R.desktop.error || R.desktop.issues.length), phone: R.phone && (R.phone.error || R.phone.issues.length), wrong: R.wrong_ok }));
  }
  await E.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
