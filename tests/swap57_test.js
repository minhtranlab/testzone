// #57 (v1.18.1) a data round swapped items: the old item stays in the form file (retired, replaced_by) for past attempts,
// the new one has a NEW qid at the same position. Old attempts keep their questions, keys and results; a new attempt gets
// the new items (never a retired one); a resumed old attempt keeps the old ones; the Questions tab gets the new rows (keys)
// and marks the old ones retired; a skill re-label moves the skill on every attempt (re-grade: relabel only, 0 results
// changed). The form file is swapped in the middle of the run, as when Minh replaces it on Drive.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep } = H;
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-57-SW', WORK = require('./paths').WORK;
const Q = id => 'MOCK-SAT98-' + id;

(async () => {
  const E = await H.setup(); const G = E.st.gas, C = G.ctx;
  satSetup(G, TC);
  try {
    console.log('[before the swap]');
    const old1 = submitSat(G, 'T03');                                       // a finished attempt on the old items
    const x10 = G.call('getTest', ['T10', SAT, { fresh: true }]);          // an attempt left in progress before the swap
    check(x10.questions.some(q => q.qid === Q('RW1-03')) && !x10.questions.some(q => /r1$/.test(q.qid)), 'old file: RW1-03 / M2-04 served');
    const R = sid => G.table('Responses').filter(r => r.session_id === sid);
    const before = Object.fromEntries(R(old1.sid).map(r => [r.qid, r.correct]));
    const sess = sid => G.table('Sessions').find(s => s.session_id === sid);
    const tot0 = sess(old1.sid).total_correct;
    check(G.sheets.Sessions.rows[0].indexOf('swap_items') >= 0 && sess(old1.sid).swap_items === '' && G.sheets.Questions.rows[0].indexOf('retired') >= 0, 'new columns: Sessions.swap_items (blank: no swap yet), Questions.retired');
    // Minh's own key edit on the item whose skill will be re-labelled (it must stay)
    const qh = G.sheets.Questions.rows[0], m105 = G.sheets.Questions.rows.find(r => r[0] === Q('M1-05'));
    m105[qh.indexOf('flags')] = 'edited_by_minh';

    console.log('[the form file is replaced on Drive + the Sheet update runs]');
    vm.runInContext(fs.readFileSync(path.join(WORK, 'gas_sat98_swap', 'Data_MOCK_SAT98.gs'), 'utf8'), C);
    C._rawCache = {}; C._formCache = {}; C._sheetKeys = null;
    const up = G.admin('doUpdate');
    const line = String(G.table('Settings').find(r => r.key === 'code_version').meaning || up.line || '');
    check(/re-graded 0 answers/.test(line) && /re-labelled \(skill\)/.test(line) && !/changed:/.test(line), 'update: re-graded 0 answers, skill re-labels counted, no "changed" (' + (line.match(/reports rebuilt[^·]*/) || [''])[0].trim() + ')');
    const qrow = id => G.table('Questions').find(r => r.qid === Q(id));
    check(qrow('RW1-03r1') && qrow('RW1-03r1').key === 'A' && qrow('M2-04r1').key === '12', 'Questions tab: rows for the new qids with their keys (RW1-03r1 = A, M2-04r1 = 12)');
    check(qrow('RW1-03').retired === '→ ' + Q('RW1-03r1') && qrow('M2-04').retired === '→ ' + Q('M2-04r1') && qrow('RW1-03').key === 'D', 'old rows kept and marked retired ("→ new qid"), their keys unchanged');
    check(qrow('M1-05').topic === 'Q.B' && qrow('M1-05').flags === 'edited_by_minh' && qrow('M1-05').key === '3/4|.75|0.75', 'M1-05 re-labelled Q.A → Q.B in the Questions tab; Minh\'s cells (flags, key) kept');
    const order = G.table('Questions').filter(r => r.form_id === SAT && r.part === 'RW1').map(r => r.qid.replace('MOCK-SAT98-', '')).slice(0, 4).join(',');
    check(order === 'RW1-01,RW1-02,RW1-03,RW1-03r1', 'new row right under the old one (' + order + ')');

    console.log('[old attempt]');
    const after = Object.fromEntries(R(old1.sid).map(r => [r.qid, r.correct]));
    check(JSON.stringify(after) === JSON.stringify(before) && sess(old1.sid).total_correct === tot0, 'all ' + Object.keys(before).length + ' results of the old attempt unchanged (total ' + tot0 + ')');
    const r103 = R(old1.sid).find(r => r.qid === Q('RW1-03'));
    check(!!r103 && !R(old1.sid).some(r => /r1$/.test(r.qid)), 'it still has RW1-03 (graded with its own key D: ' + r103.final_answer + ' → ' + r103.correct + '), no new item');
    check(R(old1.sid).find(r => r.qid === Q('M1-05')).topic === 'Q.B', 'its M1-05 row re-labelled Q.B (skill only)');
    const res = G.call('getResult', ['T03', old1.sid]);
    const js = JSON.stringify(res);
    check(js.includes(Q('RW1-03')) && !js.includes('RW1-03r1') && /Percentages/.test(js), 'result page: the old item; the skill list uses the new tag (Percentages)');
    const rv = G.call('getReview', ['T03', old1.sid]);
    const rq = rv.questions.find(q => q.qid === Q('RW1-03'));
    check(!!rq && !rv.questions.some(q => /r1$/.test(q.qid)) && rv.questions.length === 98, 'review: 98 questions, the old RW1-03 text');

    console.log('[old attempt resumed after the swap]');
    const r10 = G.call('getTest', ['T10', SAT, { resume: x10.session.session_id }]);
    check(r10.resumed && r10.questions.some(q => q.qid === Q('RW1-03')) && r10.questions.some(q => q.qid === Q('M2-04')) && !r10.questions.some(q => /r1$/.test(q.qid)) && r10.questions.length === 98,
      'resumed: still the old items (98)');

    console.log('[new attempt]');
    const nw = submitSat(G, 'T11', null, (q, i, key) => key);                // all right
    const ns = sess(nw.sid);
    check(ns.swap_items === Q('RW1-03r1') + ',' + Q('M2-04r1'), 'Sessions.swap_items = the 2 new items');
    const nq = G.call('getTest', ['T11', SAT, { fresh: true }]).questions;
    check(nq.length === 98 && nq.some(q => q.qid === Q('RW1-03r1')) && !nq.some(q => q.qid === Q('RW1-03') || q.qid === Q('M2-04')), 'a new attempt: 98 questions, the new items, never a retired one');
    const pos = nq.findIndex(q => q.qid === Q('RW1-03r1'));
    check(nq[pos].display_no === 3 && nq[pos - 1].qid === Q('RW1-02') && /SWAP57 new item/.test(nq[pos].stem_html || ''), 'at the same position (RW1 question 3)');
    const nr = R(nw.sid);
    check(nr.length === 98 && String(nr.find(r => r.qid === Q('RW1-03r1')).correct) === '1' && String(nr.find(r => r.qid === Q('M2-04r1')).correct) === '1' && String(ns.total_correct) === '98', 'graded with the new keys: RW1-03r1 "A" right, M2-04r1 "12" right; 98/98');
    let e1 = ''; try { G.call('teacherAnswer', [TC.toLowerCase(), nw.sid, Q('M2-04r1')]); } catch (e) { e1 = e.message; }
    check(!e1 && G.call('teacherAnswer', [TC.toLowerCase(), nw.sid, Q('M2-04r1')]).key.join() === '12', 'teacher Show answer of the new item: 12');

    console.log('[a re-grade later: nothing moves]');
    const again = String(G.admin('rebuildAll'));
    check(/Re-graded 0 answers/.test(again) && !/relabelled/.test(again), 'second re-grade: 0 answers, nothing left to re-label');

    console.log('[class with one old and one new attempt]');
    G.call('teacherCreateClass', [TC.toLowerCase(), { name: 'SW57', codes: ['T03', 'T11'] }]);
    const cid = G.table('Classes').find(r => r.name === 'SW57' || r.class_id === 'SW57').class_id;
    const cv = G.call('teacherClassView', [TC.toLowerCase(), cid, {}]);
    const codes = cv.questions.filter(q => q.part === 'RW1').slice(0, 4).map(q => q.code);
    check(codes.join() === 'V1-01,V1-02,V1-03 (old),V1-03' && cv.questions.length === 100, 'class: both versions of a swapped question (' + codes.join(' · ') + '), 100 lines');
    const c3 = cv.questions.find(q => q.qid === Q('RW1-03'));
    check(c3.cells.T03.st !== 'none' && c3.cells.T11.st === 'none', 'the old line has the old attempt\'s answer only');
    const cvOld = G.call('teacherCreateClass', [TC.toLowerCase(), { name: 'SW57b', codes: ['T03'] }]);
    void cvOld;
    const cid2 = G.table('Classes').find(r => r.name === 'SW57b' || r.class_id === 'SW57B').class_id;
    const cv2 = G.call('teacherClassView', [TC.toLowerCase(), cid2, {}]);
    check(cv2.questions.length === 98 && cv2.questions.some(q => q.qid === Q('RW1-03')) && !cv2.questions.some(q => /r1$/.test(q.qid)), 'class of old attempts only: 98 lines, the old items (no empty new line)');

    console.log('[Sheet check + build]');
    const ck = String(G.admin('checkSheet'));
    check(/✓ Forms: MOCK-SAT98 part RW1 n=27/.test(ck) && /✓ Forms: MOCK-SAT98 part M2 n=22/.test(ck), 'checkSheet: RW1 n=27, M2 n=22 (retired items not counted)');
    const reg = fs.readFileSync(path.join(WORK, 'gas_sat98_swap', 'Forms_Registry.gs'), 'utf8');
    check(/"part":"RW1"[^}]*"n":27/.test(reg) && /"n_total":98/.test(reg), 'build: registry counts 27 / 98 (retired items left out)');
    const bad = path.join(WORK, 'swap57_bad'); fs.rmSync(bad, { recursive: true, force: true }); fs.cpSync(path.join(WORK, 'satmock98_swap'), bad, { recursive: true });
    const bq = JSON.parse(fs.readFileSync(path.join(bad, 'questions.json'))); bq.questions.find(q => q.qid === Q('RW1-03')).replaced_by = Q('RW1-04');
    fs.writeFileSync(path.join(bad, 'questions.json'), JSON.stringify(bq));
    let out = ''; try { cp.execFileSync('python3', [path.join(__dirname, '..', 'tools', 'build_data.py'), bad, '--out', path.join(WORK, 'swap57_bad_out')], { stdio: 'pipe' }); } catch (e) { out = String(e.stdout) + String(e.stderr); }
    check(/retired, but replaced_by/.test(out) && /nothing written/.test(out), 'build refuses a retired item that does not point to its replacement');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
