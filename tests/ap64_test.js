// #64 v1.20 AP exams engine — server side, made-up forms only (MOCK-APPC full exam shape, MOCK-APPCU unit test).
// Profile-driven parts (+ every profile in tools/ap_profiles.json built from a tiny fake bank: parts, minutes, calculator,
// choices, break), FRQ prompts without scoring text / keys, MCQ-only grading, photo upload (private Drive, resent = once,
// order / remove, locked after scoring), teacher scoring (whole numbers 0..max, editable, scored by / at), composite +
// AP 1–5 + Sessions columns, release switch, unofficial label, unit test (% + points, no 1–5), APCAB-2012 shape unchanged.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { createGas } = require('./gas');
const { initialTabs } = require('./server');
const { WORK, APP } = require('./paths');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };

console.log('[every AP profile from tools/ap_profiles.json → parts, minutes, calculator, choices, break]');
const APJ = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'ap_profiles.json'), 'utf8')).profiles;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tz64-'));
let allOk = true, bad = [];
Object.keys(APJ).forEach(id => {
  const P0 = APJ[id], dir = path.join(tmp, id), qs = [];
  P0.sections.forEach(s => s.parts.forEach(p => {
    if (s.kind === 'mcq') qs.push({ qid: id + '-' + p.part + '1', part: p.part, display_no: 1, stem_html: 'x', figures: [],
      choices: 'ABCDE'.slice(0, P0.choices).split('').map(L => ({ label: L, html: L })), key: 'A', tags: { unit: 1, topic: '1.1' } });
    else qs.push({ qid: id + '-' + p.part + '1', part: p.part, display_no: 1, orig_no: 1, type: 'frq', stem_html: 'x', figures: [],
      frq_parts: [{ label: 'a', prompt_html: 'x', max_points: 2, scoring_html: 'x' }], tags: { unit: 1, topic: '1.1' } });
  }));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'questions.json'), JSON.stringify({ form_id: 'T-' + id, questions: qs }));
  fs.writeFileSync(path.join(dir, 'profile.json'), JSON.stringify({ form_id: 'T-' + id, title: 'T', ap_profile: id }));
  execFileSync('python3', [path.join(__dirname, '..', 'tools', 'build_data.py'), dir, '--out', path.join(dir, 'out')], { stdio: 'pipe' });
  const pr = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'T-' + id + '.json'), 'utf8')).profile;
  const want = [].concat(...P0.sections.map(s => s.parts.map(p => [p.part, s.kind, p.minutes * 60, !!p.calculator])));
  const got = pr.parts.map(p => [p.part, p.kind, p.time_limit_sec, p.calculator]);
  const ok = JSON.stringify(want) === JSON.stringify(got) && pr.parts.filter(p => p.kind === 'mcq').every(p => p.choices === P0.choices) &&
    pr.parts.find(p => p.part === P0.sections[0].parts.slice(-1)[0].part).break_after_sec === P0.break_min * 60 &&
    pr.ap.subject === P0.subject && pr.exam === P0.subject && pr.ap.whole_exam === true && !pr.sections &&
    Object.keys(pr.ap.scoring.cuts).join() === '2,3,4,5' && pr.ap.scoring.frq_multipliers.length === P0.sections[1].parts.reduce((a, p) => a + p.n, 0);
  if (!ok) { allOk = false; bad.push(id + ' ' + JSON.stringify(got)); }
});
check(allOk, Object.keys(APJ).length + ' profiles build (' + Object.keys(APJ).join(', ') + '): parts in order with kind, minutes, calculator, A–D / A–E, 10-min break after Section I, no SAT sections, cuts 2–5 + one multiplier per FRQ' + (bad.length ? ' — ' + bad.join(' | ') : ''));
const pc = APJ['precalc-2024'].sections;
check(JSON.stringify(pc.map(s => s.parts.map(p => [p.part, p.n, p.minutes, p.calculator]))) === JSON.stringify([[['A', 28, 80, false], ['B', 12, 40, true]], [['FA', 2, 30, true], ['FB', 2, 30, false]]]) && APJ['precalc-2024'].choices === 4,
  'Precalculus (ticket): Part A 28 MCQ 80 min no calculator · Part B 12 MCQ 40 min graphing · FRQ A 2 × 30 min calculator · FRQ B 2 × 30 min no calculator · A–D');
check(APJ['calc-ab-2012'].scoring.status === 'official' && APJ['calc-ab-2012'].scoring.cuts['5'] === 67 && APJ['precalc-2024'].scoring.status === 'estimate',
  'conversion: official worksheet numbers where one exists (Calc AB 2012: MCQ × 1.2, 67+ = 5), else marked estimate (Precalculus)');
// a bad profile id / a FRQ without parts / an MCQ in an FRQ part are refused by the build
const badDir = path.join(tmp, 'bad'); fs.mkdirSync(badDir);
fs.writeFileSync(path.join(badDir, 'questions.json'), JSON.stringify({ form_id: 'T-BAD', questions: [{ qid: 'T-BAD-FA1', part: 'FA', display_no: 1, type: 'frq', stem_html: 'x', figures: [], frq_parts: [], tags: {} },
  { qid: 'T-BAD-A1', part: 'A', display_no: 1, stem_html: 'x', figures: [], choices: [{ label: 'A', html: 'a' }, { label: 'B', html: 'b' }, { label: 'C', html: 'c' }, { label: 'D', html: 'd' }], key: 'A', tags: {} },
  { qid: 'T-BAD-FB1', part: 'FB', display_no: 1, stem_html: 'x', figures: [], choices: [], key: 'A', tags: {} }] }));
fs.writeFileSync(path.join(badDir, 'profile.json'), JSON.stringify({ form_id: 'T-BAD', title: 'T', ap_profile: 'precalc-2024' }));
let msg = ''; try { execFileSync('python3', [path.join(__dirname, '..', 'tools', 'build_data.py'), badDir, '--out', path.join(badDir, 'out')], { stdio: 'pipe' }); } catch (e) { msg = String(e.stdout) + String(e.stderr); }
check(/frq without frq_parts/.test(msg) && /mcq question in a free-response part/.test(msg) && !fs.existsSync(path.join(badDir, 'out')), 'the build refuses an FRQ without parts and an MCQ in a free-response part (nothing written)');
fs.rmSync(tmp, { recursive: true, force: true });

/* ---------------- the app ---------------- */
const tabs = initialTabs();
tabs.Students.push(['P01', 'Pre Calc', 'AP Precalc', 'Yes', ''], ['P02', 'Second Pre', 'AP Precalculus', 'Yes', '']);
tabs.Settings.push(['teacher_code', 'TEACH9', '']);
const G = createGas(APP, path.join(WORK, 'gas_ap'), tabs);
G.ctx.console = { log() {}, warn() {}, error() {}, info() {} };
G.ctx.doGet({ parameter: { update: '1' } });
const C = G.ctx, FULL = 'MOCK-APPC', UNIT = 'MOCK-APPCU', T = 'TEACH9';

console.log('[profile-driven parts in the app]');
const pf = C.profileFor_(FULL), pu = C.profileFor_(UNIT);
check(pf.parts.map(p => p.part + ':' + p.kind + ':' + p.time_limit_sec + ':' + (p.calculator ? 'calc' : 'no')).join(' ') === 'A:mcq:360:no B:mcq:240:calc FA:frq:300:calc FB:frq:300:no',
  'MOCK-APPC: A (MCQ, no calculator) → B (MCQ, graphing) → FRQ A (calculator) → FRQ B (no calculator), times from the form\'s overrides');
check(pf.parts[1].break_after_sec === 600 && pf.parts[1].pause_after === true && pf.parts[0].break_after_sec === 0 && pf.ap.whole_exam === true, '10-min break (with Save and Continue Later) between Section I and Section II only');
check(pu.parts.map(p => p.part).join() === 'A,FA' && pu.parts.every(p => !p.break_after_sec) && pu.ap.unit_test === true && pu.ap.key_status === 'unofficial' && pu.ap.whole_exam === false,
  'MOCK-APPCU unit test: Part A MCQ + one FRQ part, no break, unit_test, key_status unofficial');
const fr = G.table('Forms').filter(r => r.form_id === FULL);
check(fr.map(r => r.part + ':' + r.n_questions + ':' + r.calculator).join() === 'A:3:No,B:2:Yes,FA:1:Yes,FB:1:No', 'Sheet update: Forms rows A, B, FA, FB with counts + calculator');
check(G.sheets.FRQ_Photos && G.sheets.FRQ_Scores && G.table('Settings').some(r => r.key === 'frq_photos_folder_id') && ['frq_points', 'ap_composite', 'ap_score', 'frq_release'].every(h => G.sheets.Sessions.rows[0].includes(h)),
  'Sheet update: tabs FRQ_Photos + FRQ_Scores, Settings frq_photos_folder_id, Sessions columns frq_points / ap_composite / ap_score / frq_release …');

console.log('[My Tests: subject, unofficial label, unit test]');
const lf = G.call('listForms', ['P01']);
const cf = lf.forms.find(f => f.form_id === FULL), cu = lf.forms.find(f => f.form_id === UNIT);
check(cf && cu && cf.key_status === 'official' && cu.key_status === 'unofficial' && cu.unit_test === true && cf.subject === 'AP Precalculus' && cf.exam === 'AP Precalculus',
  'cards carry subject (AP Precalculus), key_status official / unofficial, unit_test');
check(cf.break_min === 10 && !lf.forms.some(f => /APCAB|AP45/.test(f.form_id)), 'break line on the full exam; the AP Precalc track sees no Calculus forms');

console.log('[test payload: FRQ prompts only — no scoring text, no key]');
const t = G.call('getTest', ['P01', FULL, { fresh: true }]);
const txt = JSON.stringify(t), fq = t.questions.filter(q => q.type === 'frq');
check(fq.length === 2 && fq[0].frq_parts.length === 3 && fq[0].frq_parts[0].max_points === 2 && /Made-up part \(a\)/.test(fq[0].frq_parts[0].prompt_html), 'FRQ questions come with their parts (a)(b)(c), prompts and max points');
check(!/scoring guideline/i.test(txt) && !/scoring_html/.test(txt) && !/"key"/.test(txt), 'no scoring_html and no key anywhere in what the student\'s browser gets');

// play the whole attempt: MCQ A 2/3 right, B 1/2 right, FRQ parts timed out (normal for paper)
function play(code, form, plan) {
  const tt = G.call('getTest', [code, form, { fresh: true }]);
  const sid = tt.session.session_id, seq = tt.profile.parts.map(p => p.part), now = Date.now();
  const st = { seq_parts: seq, current_part: seq[seq.length - 1], phase: 'submitting', part_starts: {}, ended: {}, parts: {} }, events = [];
  seq.forEach((p, i) => {
    st.part_starts[p] = now - (seq.length - i) * 6 * 60000; st.ended[p] = tt.profile.parts[i].kind === 'frq' ? 'timeout' : 'submit'; st.parts[p] = { ans: {}, elim: {}, mark: {} };
    let tm = 1000;
    tt.questions.filter(q => q.part === p).forEach((q, k) => {
      events.push({ part: p, t_ms: tm, qid: q.qid, type: 'q_enter', value: null });
      if (q.type !== 'frq') {
        const key = C.formDataRaw_(form).questions.find(x => x.qid === q.qid).key, v = k < (plan[p] || 0) ? key : ['A', 'B', 'C', 'D'].find(l => l !== key);
        events.push({ part: p, t_ms: tm + 29000, qid: q.qid, type: 'select', value: v }); st.parts[p].ans[q.qid] = v;
      }
      events.push({ part: p, t_ms: tm + 30000, qid: q.qid, type: 'q_leave', value: null }); tm += 30000;
    });
    events.push({ part: p, t_ms: tm, qid: '', type: 'part_end', value: st.ended[p] });
  });
  return { tt, sid, st, events, submit: () => G.call('submit', [code, sid, { state: st, events, ev_from: 0, copy: tt.copy }]),
           row: () => G.table('Sessions').find(r => r.session_id === sid) };
}
const A1 = play('P01', FULL, { A: 2, B: 1 });

// R / S time badges on AP MCQ (pace rule, as SAT): answers after 2 s → R
const Rx = G.call('getTest', ['P02', UNIT, { fresh: true }]), Rst = { seq_parts: ['A', 'FA'], current_part: 'FA', phase: 'submitting', part_starts: { A: Date.now() - 600000, FA: Date.now() - 300000 }, ended: { A: 'submit', FA: 'timeout' }, parts: { A: { ans: {} }, FA: { ans: {} } } }, Rev = [];
Rx.questions.filter(q => q.part === 'A').forEach((q, i) => { Rst.parts.A.ans[q.qid] = 'A'; Rev.push({ part: 'A', t_ms: i * 3000, qid: q.qid, type: 'q_enter', value: 1 }, { part: 'A', t_ms: i * 3000 + 2000, qid: q.qid, type: 'select', value: 'A' }, { part: 'A', t_ms: i * 3000 + 2500, qid: q.qid, type: 'q_leave', value: null }); });
G.call('submit', ['P02', Rx.session.session_id, { state: Rst, events: Rev, ev_from: 0, copy: Rx.copy }]);
const Rq = G.call('teacherReview', [T, Rx.session.session_id]).questions.filter(q => q.part === 'A');
check(Rq.length === 2 && Rq.find(q => q.status === 'wrong').badge === 'R' && !Rq.find(q => q.status === 'right').badge, 'R / S time badges on AP MCQ, same rule as SAT: a 2-second wrong answer → R');
console.log('[photo upload: private Drive folder per attempt, resent = once, order / remove]');
const img = n => Buffer.from('fake-jpeg-bytes-' + n).toString('base64');
const fa1 = A1.tt.questions.find(q => q.part === 'FA').qid, fb1 = A1.tt.questions.find(q => q.part === 'FB').qid;
const up = (sid, qid, id, n, code) => G.call('frqUploadPhoto', [code || 'P01', sid, { qid, photo_id: id, data: 'data:image/jpeg;base64,' + img(n), mime: 'image/jpeg' }]);
const u1 = up(A1.sid, fa1, 'ph_aaa111', 1), u1b = up(A1.sid, fa1, 'ph_aaa111', 1), u2 = up(A1.sid, fa1, 'ph_bbb222', 2), u3 = up(A1.sid, fb1, 'ph_ccc333', 3);
const rows = () => G.table('FRQ_Photos').filter(r => r.session_id === A1.sid);
check(u1.ok && u1b.ok && u1b.dup && u2.photo.ord === 2 && u3.photo.ord === 1 && rows().length === 3, 'upload while the attempt is open: 3 photos, the resent one stored once (dup), pages numbered per question');
const md = G.mdrive, root = md.folders.find(f => f.name === 'Test Zone - FRQ Photos'), sub = md.folders.find(f => f.name === A1.sid);
check(root && sub && sub.parent === root.id && md.files.filter(f => f.parent === sub.id).length === 3 && G.table('Settings').find(r => r.key === 'frq_photos_folder_id').value === root.id,
  'files in Drive › "Test Zone - FRQ Photos" › <session id> (private: nothing shared), folder id saved in Settings');
check(Buffer.from(md.files[0].bytes.map(x => x & 255)).toString() === 'fake-jpeg-bytes-1', 'the picture bytes arrive unchanged');
md.failCreate = 1; let threw = ''; try { up(A1.sid, fa1, 'ph_ddd444', 4); } catch (e) { threw = e.message; }
const u4 = up(A1.sid, fa1, 'ph_ddd444', 4);
check(u4.ok && !u4.dup && rows().filter(r => r.photo_id === 'ph_ddd444').length === 1, 'a Drive hiccup is retried (withRetry_), the photo stored once' + (threw ? ' (first try: ' + threw + ')' : ''));
md.denyWrite = true; md.folders = md.folders.filter(f => f.name !== 'zzz'); const rootKeep = md.folders.slice(); md.folders.length = 0;
G.sheets.Settings.rows.forEach(r => { if (r[0] === 'frq_photos_folder_id') r[1] = ''; }); G.ctx.memoDrop_ && G.ctx.memoDrop_('Settings');
const nd = up(A1.sid, fa1, 'ph_nodrive1', 9);
check(nd.ok === false && nd.nodrive === true && /not switched on yet/.test(nd.msg) && !rows().some(r => r.photo_id === 'ph_nodrive1'), 'no Drive write permission yet (new scope not granted): a clear "not switched on yet" answer, nothing stored, no crash');
md.denyWrite = false; rootKeep.forEach(f => md.folders.push(f)); G.sheets.Settings.rows.forEach(r => { if (r[0] === 'frq_photos_folder_id') r[1] = root.id; }); G.ctx.memoDrop_ && G.ctx.memoDrop_('Settings');
let e1 = ''; try { up(A1.sid, fa1, 'bad id!', 5); } catch (e) { e1 = e.message; }
let e2 = ''; try { up(A1.sid, A1.tt.questions[0].qid, 'ph_eee555', 5); } catch (e) { e2 = e.message; }
let e3 = ''; try { up(A1.sid, fa1, 'ph_fff666', 6, 'P02'); } catch (e) { e3 = e.message; }
check(/could not be read/.test(e1) && /does not take photos/.test(e2) && /SESSION/.test(e3), 'refused: a bad photo id, an MCQ question, another student\'s attempt');
const ed = G.call('frqPhotoEdit', ['P01', A1.sid, { qid: fa1, order: ['ph_ddd444', 'ph_aaa111', 'ph_bbb222'], remove: ['ph_bbb222'] }]);
check(ed.ok && ed.photos.map(p => p.photo_id + ':' + p.ord).join() === 'ph_ddd444:1,ph_aaa111:2' && rows().find(r => r.photo_id === 'ph_bbb222').status === 'removed' && md.files.length === 4,
  'reorder + remove: new page order, the removed photo is marked removed (its file is kept)');
const lp = G.call('frqPhotos', ['P01', A1.sid]), one = G.call('frqPhoto', ['P01', A1.sid, 'ph_aaa111']);
check(lp.can_edit && lp.photos.length === 3 && lp.questions.map(q => q.code).join() === 'FRQ 1,FRQ 2' && /^data:image\/jpeg;base64,/.test(one.data), 'the list (FRQ 1, FRQ 2 — #72 Section II numbered 1..N; printed FRQ 3) and one picture come back for the device that resumes');

console.log('[submit: MCQ graded, FRQ waits for the teacher]');
const sr = A1.submit(), row = A1.row();
const resp = G.table('Responses').filter(r => r.session_id === A1.sid);
check(resp.length === 5 && resp.every(r => /^[AB]$/.test(r.part)) && row.total_correct == 3 && row.total_questions == 5 && row.status === 'completed', 'Responses only for the 5 MCQ (3 right); status completed (FRQ time-up is normal)');
check(sr.ap && sr.ap.mcq.right === 3 && sr.ap.mcq.weighted === 4.69 && sr.ap.score === null && sr.ap.frq.map(x => x.code + ':' + x.points + '/' + x.max + ':' + x.photos).join() === 'FRQ 1:null/6:2,FRQ 2:null/6:1',
  'result: MCQ 3 (weighted 4.69 = 3 × 1.5625), FRQ 1 /6 (2 photos), FRQ 2 /6 (1 photo), no AP score yet');
check(sr.groups && sr.groups[0].rows.map(r => r.name).join('|') === 'Unit 1 · Polynomial and Rational Functions|Unit 2 · Exponential and Logarithmic Functions|Unit 3 · Trigonometric and Polar Functions' && sr.groups[0].rows.reduce((a, r) => a + r.n, 0) === 5,
  'results by CED unit, names from the profile (tags from the data), MCQ only');
check(sr.ap.can_edit_photos === true && !('scoring_status' in sr.ap) && !('cuts' in sr.ap), 'student result: may still add photos; no conversion table / method for students');
const u5 = up(A1.sid, fb1, 'ph_ggg777', 7);
check(u5.ok && u5.photo.ord === 2, 'after submitting, photos can still be added (until the teacher scores)');

console.log('[teacher scoring: per part, whole numbers 0..max, editable, scored by / date]');
const rv = G.call('teacherReview', [T, A1.sid]), rf = rv.questions.filter(q => q.type === 'frq');
check(rf.length === 2 && rf[0].frq_parts[0].scoring_html && /Made-up scoring guideline/.test(rf[0].frq_parts[0].scoring_html) && rf[0].photos.join() === 'ph_ddd444,ph_aaa111' && rv.parts.some(p => p.part === 'FA' && p.kind === 'frq'),
  'teacher go-over data: FRQ parts with the scoring guideline text, the photos in page order, FRQ parts listed');
const tp = G.call('teacherFrqPhoto', [T, A1.sid, 'ph_ddd444']);
check(/^data:image\/jpeg;base64,/.test(tp.data), 'teacher gets the picture (teacher code checked)');
let e4 = ''; try { G.call('teacherFrqPhoto', ['P01', A1.sid, 'ph_ddd444']); } catch (e) { e4 = e.message; }
check(/Teacher code/.test(e4), 'a student code cannot call the teacher photo / scoring functions');
const badS = G.call('teacherFrqScore', [T, A1.sid, { qid: fa1, by: 'Minh', parts: [{ part: 'a', points: 3 }] }]);
const badS2 = G.call('teacherFrqScore', [T, A1.sid, { qid: fa1, by: 'Minh', parts: [{ part: 'a', points: 1.5 }] }]);
check(!badS.ok && /0–2/.test(badS.msg) && !badS2.ok && G.table('FRQ_Scores').length === 0, 'refused: more than the part\'s maximum, half points (nothing saved)');
const s1 = G.call('teacherFrqScore', [T, A1.sid, { qid: fa1, by: 'Minh', parts: [{ part: 'a', points: 2, note: 'good' }, { part: 'b', points: 1, note: 'units missing' }, { part: 'c', points: '' }] }]);
check(s1.ok && s1.ap.frq[0].points === 3 && s1.ap.frq[0].scored === false && s1.ap.score === null && G.table('FRQ_Scores').length === 3, 'FRQ 1 partly scored (c blank): 3 points so far, no AP score yet');
check(G.call('frqPhotos', ['P01', A1.sid]).can_edit === false && up(A1.sid, fb1, 'ph_hhh888', 8).locked === true, 'once the teacher scores, the student can no longer change photos');
const s2 = G.call('teacherFrqScore', [T, A1.sid, { qid: fa1, by: 'Minh', parts: [{ part: 'c', points: 2 }] }]);
const s3 = G.call('teacherFrqScore', [T, A1.sid, { qid: fb1, by: 'Lan', parts: [{ part: 'a', points: 3, note: 'ok' }, { part: 'b', points: 2 }] }]);
const ap = s3.ap; // MCQ 3 × 1.5625 = 4.6875 ; FRQ (5 + 5) × 1.5625 = 15.625 → 20.3 → 20 ; cuts 70/55/40/28 → 1
check(ap.all_scored && ap.frq_points === 10 && ap.composite === 20 && ap.composite_max === 27 && ap.score === 4 && ap.scoring_status === 'estimate' && /tiny mock/.test(ap.scoring_source),
  'all scored: FRQ 10/12, composite round(4.6875 + 15.625) = 20 of 27 → AP score 4 (the form\'s own cuts 22/17/12/8; estimate, marked for the teacher)');
const row2 = A1.row();
check(row2.frq_points == 10 && row2.ap_composite == 20 && row2.ap_score == 4 && row2.frq_scored_by === 'Lan' && row2.frq_scored_at, 'Sessions: frq_points 10 · ap_composite 20 · ap_score 4 · scored by Lan + date');
const s4 = G.call('teacherFrqScore', [T, A1.sid, { qid: fb1, by: 'Lan', parts: [{ part: 'a', points: 1, note: 'changed' }] }]);
check(s4.ok && s4.ap.frq_points === 8 && G.table('FRQ_Scores').filter(r => r.session_id === A1.sid).length === 5, 'edit a saved score: 8 points, still one row per part');

console.log('[composite → AP 1–5 conversion]');
check(C.cutScore_({ 5: 70, 4: 55, 3: 40, 2: 28 }, 70) === 5 && C.cutScore_({ 5: 70, 4: 55, 3: 40, 2: 28 }, 69) === 4 && C.cutScore_({ 5: 70, 4: 55, 3: 40, 2: 28 }, 40) === 3 &&
  C.cutScore_({ 5: 70, 4: 55, 3: 40, 2: 28 }, 28) === 2 && C.cutScore_({ 5: 70, 4: 55, 3: 40, 2: 28 }, 27) === 1, 'cuts: 70 → 5, 69 → 4, 40 → 3, 28 → 2, 27 → 1');
// a top attempt with a form scoring override (its own worksheet)
const A2 = play('P02', FULL, { A: 3, B: 2 }); A2.submit();
const q2 = A2.tt.questions.filter(q => q.type === 'frq').map(q => q.qid);
G.call('teacherFrqScore', [T, A2.sid, { qid: q2[0], by: 'Minh', parts: [{ part: 'a', points: 2 }, { part: 'b', points: 2 }, { part: 'c', points: 2 }] }]);
const top = G.call('teacherFrqScore', [T, A2.sid, { qid: q2[1], by: 'Minh', parts: [{ part: 'a', points: 3 }, { part: 'b', points: 3 }] }]).ap;
check(top.composite === 27 && top.composite_max === 27 && top.score === 5, 'everything right: 27 / 27 → 5');
const pcs = C.profileFor_(FULL).ap.scoring;
check(pcs.cuts['5'] === 22 && pcs.mcq_multiplier === 1.5625 && pcs.frq_multipliers.length === 4, 'a form\'s own scoring (its worksheet) overrides the profile\'s cuts, keeps the rest');

console.log('[release switch: scoring text for the student only after release]');
const sv0 = G.call('getReview', ['P01', A1.sid]), sf0 = sv0.questions.filter(q => q.type === 'frq');
check(sf0.length === 2 && sf0[0].frq_parts.every(p => !('scoring_html' in p)) && sf0[0].frq_parts[1].points === 1 && sf0[0].frq_parts[1].note === 'units missing' && !/Made-up scoring guideline/.test(JSON.stringify(sv0)),
  'student review before release: points + teacher notes per part, no scoring guideline text');
G.call('teacherFrqRelease', [T, A1.sid, true]);
const sv1 = G.call('getReview', ['P01', A1.sid]);
check(/Made-up scoring guideline/.test(JSON.stringify(sv1)) && A1.row().frq_release === 'Yes', 'after "Release": the scoring guideline text is on the student\'s review; Sessions.frq_release = Yes');
G.call('teacherFrqRelease', [T, A1.sid, false]);
check(!/Made-up scoring guideline/.test(JSON.stringify(G.call('getReview', ['P01', A1.sid]))), 'switch off again → hidden again');
const res1 = G.call('getResult', ['P01', A1.sid]);
check(res1.ap.score === 4 && res1.ap.frq[0].parts[1].note === 'units missing' && res1.ap.scored_by && !('scoring_status' in res1.ap), 'student result: AP score + points per question + teacher notes; scored by');

console.log('[unofficial key label · unit test without 1–5]');
const U1 = play('P01', UNIT, { A: 1 }); const ur = U1.submit();
check(ur.ap.unit_test && ur.ap.key_status === 'unofficial' && ur.ap.score === undefined && ur.ap.points.got === 1 && ur.ap.points.of === 2 && ur.ap.points.frq_waiting === true,
  'unit test: no AP score; MCQ 1/2 now, "FRQ waiting"; key_status unofficial on the result');
const uq = U1.tt.questions.find(q => q.type === 'frq').qid;
const us = G.call('teacherFrqScore', [T, U1.sid, { qid: uq, by: 'Minh', parts: [{ part: 'a', points: 2 }, { part: 'b', points: 1 }] }]).ap;
check(us.points.got === 4 && us.points.of === 6 && us.points.pct === 67 && us.score === undefined && us.composite === undefined && U1.row().ap_score === '', 'scored: 4 / 6 points = 67 %, still no 1–5 (Sessions.ap_score blank)');
const ov = G.call('teacherOverview', [T]).students.find(s => s.code === 'P01');
check(ov.attempts.find(a => a.session_id === A1.sid).frq === 'done' && ov.attempts.find(a => a.session_id === A1.sid).ap_score === 4, 'teacher list: the attempt shows FRQ scored + AP score');
const A3 = play('P01', FULL, { A: 1 }); A3.submit();
check(G.call('teacherOverview', [T]).students.find(s => s.code === 'P01').attempts.find(a => a.session_id === A3.sid).frq === 'todo', 'teacher list: a new attempt shows "FRQ to score"');

console.log('[Assign: one section / part / unit test]');
const ad = G.call('teacherAssignData', [T]), af = ad.forms.find(f => f.form_id === FULL);
check(af && af.exam === 'AP Precalculus' && af.key_status === 'official' && af.choices.map(c => c.v + '=' + c.t).join(' | ') ===
  'A, B, FA, FB=Whole test | A, B=Section I: Multiple Choice | FA, FB=Section II: Free Response | A=Section I, Part A | B=Section I, Part B | FA=Section II, Part A | FB=Section II, Part B',
  'Assign choices: whole test · Section I (MCQ) · Section II (FRQ) · each part');
const au = ad.forms.find(f => f.form_id === UNIT);
check(au && au.key_status === 'unofficial' && au.unit_test === true && au.choices[0].t === 'Whole test', 'unit test listed (unofficial key) with "Whole test"');
G.call('teacherAssign', [T, { form_id: FULL, parts: 'FA, FB', codes: ['P02'] }]);
const lf2 = G.call('listForms', ['P02']), card = lf2.forms.find(f => f.assigned && f.form_id === FULL);
check(card && card.scope === 'FA,FB' && /Section II/.test(card.label || card.title) && card.n === 2, 'assigned Section II only → a card with FRQ A + FRQ B (2 questions)');
const A4 = (() => { const tt = G.call('getTest', ['P02', FULL, { scope: 'FA,FB' }]); return tt; })();
check(A4.profile.parts.map(p => p.part).join() === 'FA,FB' && A4.questions.every(q => q.type === 'frq'), 'the Section II assignment opens FRQ A → FRQ B only');

console.log('[teacher class screen: AP MCQ]');
G.sheets.Classes.rows.push(['APC', 'APC', 'P01, P02', 'Yes', '']);
const cv = G.call('teacherClassView', [T, 'APC', { form_id: FULL, part: '', picks: {} }]);
check(cv.parts.map(p => p.part).join() === 'A,B' && cv.questions.length === 5 && cv.members.filter(m => m.taken).length === 2 && cv.questions.every(q => !/FRQ/.test(q.code)),
  'class screen on an AP form: Part A + Part B MCQ for both students (5 questions), FRQ parts not on it');
const cr = G.call('teacherClassReview', [T, 'APC', { form_id: FULL, part: '', picks: {} }]);
check(cr.ok && cr.questions.length === 5 && cr.questions[0].members.length === 2, 'class go-over of the AP MCQ opens (each member\'s answer)');
check(G.call('allowPhotoUpload', []) === 'Photo upload is on.' && G.mdrive.folders.filter(f => f.name === 'Test Zone - FRQ Photos').length === 1, 'allowPhotoUpload (run once in the editor for the new permission): finds the same folder, no second one');
console.log('[APCAB-2012 shape unchanged]');
const pa = C.profileFor_('MOCK-AP45');
check(!pa.ap && pa.parts.map(p => p.part + ':' + (p.kind || '-')).join() === 'A:-,B:-', 'an AP form without "ap_profile" (APCAB-2012 / MOCK-AP45) has no AP block and no part kinds');
const old = (() => { const tt = G.call('getTest', ['T01', 'MOCK-APCAB', { fresh: true }]); return tt; })();
check(old.questions.every(q => !q.frq_parts) && old.profile.parts.length === 2, 'MOCK-APCAB opens as before (2 parts, MCQ only)');

console.log('\n' + P + ' passed, ' + F + ' failed');
process.exit(F ? 1 : 0);
