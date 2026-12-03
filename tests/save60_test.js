// #60 (v1.19.1, MSB #77) speed + never lose a save — server side:
//  fixed form-cache keys (no pile-up), Google's passing errors retried (0.4 / 1.2 / 2.5 s), numbered saves (a resent save is
//  saved once, an older save never overwrites a newer one), submit once, one read per tab per call (+ the Sheet calls counted).
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-60-SAVE';

(async () => {
  const E = await H.setup(); const G = E.st.gas, C = G.ctx;
  try {
    satSetup(G, TC); submitSat(G, 'T11');
    G.sheets.Assignments.rows.push(['T10', SAT, 'M1', 'Yes', '']);
    const sess = sid => G.table('Sessions').find(s => s.session_id === sid);
    const stateOf = sid => JSON.parse(sess(sid).state_json || '{}');

    console.log('[cache: fixed keys, the version inside]');
    { // the production layout: registry only + the form file on "Drive" (like drive_test)
      const fs = require('fs'), path = require('path'), { createGas } = require('./gas'), { initialTabs } = require('./server'), { APP, WORK } = require('./paths');
      const REG = path.join(WORK, 'drive60_reg'), DRV = path.join(WORK, 'drive60');
      for (const d of [REG, DRV]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
      fs.copyFileSync(path.join(WORK, 'gas_sat98', 'Forms_Registry.gs'), path.join(REG, 'Forms_Registry.gs'));
      const big = JSON.parse(fs.readFileSync(path.join(WORK, 'gas_sat98', SAT + '.json'), 'utf8')); big.questions[0].stem_html += '<p>' + 'x'.repeat(200000) + '</p>';
      fs.writeFileSync(path.join(DRV, SAT + '.json'), JSON.stringify(big));
      const FOLDER = /FORM_FILES_FOLDER_ID = '([^']+)'/.exec(fs.readFileSync(path.join(APP, 'Code.gs'), 'utf8'))[1];
      const D = createGas(APP, REG, initialTabs(), { driveDir: DRV, folderId: FOLDER }), DC = D.ctx;
      DC.console = { log() {}, warn() {}, error() {}, info() {} };
      const dfresh = () => { DC._driveIdx = null; DC._formCache = {}; DC._rawCache = {}; };
      const keys = () => [...D.cache.keys()].filter(k => /^tz_f/.test(k)).sort();
      dfresh(); DC.driveFormData_(SAT); dfresh(); DC.driveFormData_(SAT);
      const k0 = keys(), n0 = D.cache.get('tz_fc_MOCK_SAT98_n'), tag = n0.slice(0, n0.lastIndexOf('|') + 1);
      check(k0.length > 2 && k0.every(k => k.startsWith('tz_fc_MOCK_SAT98_')) && D.dstats.reads === 1, 'form cache keys are fixed per form (' + k0.length + ' keys: ' + k0.slice(0, 2).join(', ') + ' …), no file id / time in the name; Drive read once');
      check(k0.filter(k => !/_n$/.test(k)).every(k => D.cache.get(k).indexOf(tag) === 0), 'every chunk starts with the file version (' + tag + ')');
      const t = new Date(Date.now() + 60000); fs.utimesSync(path.join(DRV, SAT + '.json'), t, t);   // the file replaced on Drive
      D.cache.delete('tz_drive_idx');                                   // … and the 10-minute Drive index has run out
      dfresh(); const fd2 = DC.driveFormData_(SAT);
      check(D.dstats.reads === 2 && JSON.stringify(keys()) === JSON.stringify(k0) && D.cache.get('tz_fc_MOCK_SAT98_n') !== n0 && fd2.questions.length === 98, 'a replaced file: read from Drive once more, written over the SAME ' + k0.length + ' keys (no pile-up)');
      const n1 = D.cache.get('tz_fc_MOCK_SAT98_n'), tag1 = n1.slice(0, n1.lastIndexOf('|') + 1);
      D.cache.set('tz_fc_MOCK_SAT98_1', tag + D.cache.get('tz_fc_MOCK_SAT98_1').slice(tag1.length));   // one chunk of the old version
      dfresh(); const fd3 = DC.driveFormData_(SAT);
      check(D.dstats.reads === 3 && fd3.questions.length === 98 && fd3.questions[0].stem_html.length === big.questions[0].stem_html.length, 'a chunk of another version is never mixed in: read from Drive again, whole form');
    }

    console.log('[autosave: numbered, no cache write, retried]');
    const x = G.call('getTest', ['T10', SAT, { scope: 'M1', fresh: true }]), sid = x.session.session_id, q1 = x.questions[0].qid, q2 = x.questions[1].qid;
    const st = n => ({ seq_parts: ['M1'], current_part: 'M1', phase: 'test', part_starts: { M1: Date.now() - 60000 }, ended: {}, parts: { M1: { cur: n, ans: n >= 2 ? { [q1]: 'A', [q2]: 'B' } : { [q1]: 'A' } } } });
    const save = (seq, n, extra) => G.call('autosave', ['T10', sid, Object.assign({ state: st(n), events: [], ev_from: 0, copy: x.copy, seq }, extra || {})]);
    const puts0 = G.cstats.puts, cacheN0 = G.cache.size;
    for (let i = 1; i <= 10; i++) save(i, 1);
    check(G.cstats.puts === puts0 && G.cache.size === cacheN0, '10 saves: 0 cache writes, the cache does not grow (' + G.cache.size + ' keys)');
    const r11 = save(11, 2);
    check(r11.ok && !r11.dup && stateOf(sid).parts.M1.ans[q2] === 'B' && stateOf(sid).save_seq.n === 11, 'save 11 (2 answers) written; save_seq = 11');
    const saved11 = sess(sid).last_saved_at, w0 = G.calls();
    const again = save(11, 2);
    check(again.ok && again.dup && !again.older && sess(sid).last_saved_at === saved11, 'save 11 sent again (a lost reply): answered "already saved", nothing written');
    const old = save(9, 1);
    check(old.ok && old.dup && old.older && stateOf(sid).parts.M1.ans[q2] === 'B' && stateOf(sid).save_seq.n === 11, 'save 9 arriving after save 11: refused as older — the newer answers stay');
    check(Array.isArray(again.part_starts ? [] : null) || again.events_saved >= 0, 'the "already saved" answer carries what the page needs (events saved, part starts)');
    // a forged save_seq in the page state is ignored (server bookkeeping)
    G.call('autosave', ['T10', sid, { state: Object.assign(st(2), { save_seq: { c: x.copy, n: 999 } }), events: [], ev_from: 0, copy: x.copy, seq: 12 }]);
    check(stateOf(sid).save_seq.n === 12, 'save_seq comes from the server only (a page cannot jump it to 999)');
    // a new window (new copy token) starts again at 1
    const y = G.call('getTest', ['T10', SAT, { resume: sid }]);
    const ny = G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 1 }]);
    check(ny.ok && !ny.dup && stateOf(sid).save_seq.n === 1 && stateOf(sid).save_seq.c === y.copy, 'the attempt opened again (new window): its save 1 is taken (numbers are per window)');
    const oc = G.call('autosave', ['T10', sid, { state: st(1), events: [], ev_from: 0, copy: x.copy, seq: 50 }]);
    check(oc.other_copy, 'the old window is still stopped (one live window per attempt, N1)');

    console.log('[Google\'s passing errors]');
    G.fstats.slept.length = 0;
    G.failNext(2, 'Exception: Service Spreadsheets failed while accessing document with id X. (DEADLINE_EXCEEDED)', 'write');
    const rr = G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 2 }]);
    check(rr.ok && G.failHits() === 2 && stateOf(sid).save_seq.n === 2 && JSON.stringify(G.fstats.slept) === '[400,1200]', 'a write failing twice ("DEADLINE_EXCEEDED") → tried again after 0.4 s, 1.2 s → saved');
    G.fstats.slept.length = 0; G.failNext(1, 'Exception: We\'re sorry, a server error occurred while reading from storage.', 'read');
    const rr2 = G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 3 }]);
    check(rr2.ok && JSON.stringify(G.fstats.slept) === '[400]', 'a read failing once ("reading from storage") → read again after 0.4 s');
    G.fstats.slept.length = 0; G.failNext(1, 'Exception: Service error: Spreadsheets', 'flush');
    const f0 = G.fstats.flushes, rr3 = G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 4 }]);
    check(rr3.ok && G.fstats.flushes === f0 + 1 && JSON.stringify(G.fstats.slept) === '[400]', 'the flush before the lock goes: retried too ("Service error")');
    G.fstats.slept.length = 0; G.failNext(4, 'Exception: Service Spreadsheets timed out while accessing document with id X.', 'write');
    let thrown = ''; try { G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 5 }]); } catch (e) { thrown = e.message; }
    check(/timed out/.test(thrown) && JSON.stringify(G.fstats.slept) === '[400,1200,2500]', 'still failing after 0.4 / 1.2 / 2.5 s → the error goes back to the page (which tries again)');
    G.failNext(0);
    G.fstats.slept.length = 0; G.failNext(1, 'Exception: Range not found', 'write');
    thrown = ''; try { G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 6 }]); } catch (e) { thrown = e.message; }
    check(/Range not found/.test(thrown) && G.fstats.slept.length === 0, 'any other error is not retried');
    G.failNext(0);
    check(C.transient_(new Error('SESSION: This attempt was not found. (storage)')) === false && C.transient_(new Error('Exception: Service Spreadsheets failed')) === true, 'the app\'s own messages are never taken for Google\'s');
    const ok7 = G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 7 }]);
    check(ok7.ok && !ok7.dup && stateOf(sid).save_seq.n === 7, 'the next save goes through');

    console.log('[submit: once, never lost]');
    const nResp = () => G.table('Responses').filter(r => r.session_id === sid).length;
    const sst = Object.assign(st(2), { phase: 'submitting', ended: { M1: 'submit' } });
    G.fstats.slept.length = 0; G.failNext(1, 'Exception: Service Spreadsheets failed while accessing document with id X.', 'write');
    const s1 = G.call('submit', ['T10', sid, { state: sst, events: [], ev_from: 0, copy: y.copy, seq: 8 }]);
    check(s1 && s1.session_id === sid && nResp() === 22 && sess(sid).status === 'completed' && G.fstats.slept.length === 1, 'submit with a passing write error: retried, submitted once (22 answers)');
    const s2 = G.call('submit', ['T10', sid, { state: sst, events: [], ev_from: 0, copy: y.copy, seq: 8 }]);
    check(s2 && s2.session_id === sid && nResp() === 22 && JSON.stringify(s2.total_correct === undefined ? s2.score : s2.total_correct) === JSON.stringify(s1.total_correct === undefined ? s1.score : s1.total_correct), 'the same submit sent again: the saved result, no second set of answers');
    const late = G.call('autosave', ['T10', sid, { state: st(2), events: [], ev_from: 0, copy: y.copy, seq: 7 }]);
    check(late.closed && sess(sid).status === 'completed' && nResp() === 22, 'a save still on its way after the submit changes nothing (attempt closed)');

    console.log('[one read per tab per call]');
    const reads = {}; let on = false;
    Object.values(G.sheets).forEach(sh => { const gr = sh.getRange.bind(sh); sh.getRange = (...a) => { const r = gr(...a); return new Proxy(r, { get(t, k) { if (on && k === 'getValues' && (!a[2] || a[2] > 1)) reads[sh.name] = (reads[sh.name] || 0) + 1; return t[k]; } }); }; });
    const count = f => { Object.keys(reads).forEach(k => delete reads[k]); on = true; try { f(); } finally { on = false; } return Object.assign({}, reads); };
    const once = (r, tabs) => tabs.every(t => (r[t] || 0) <= 1);
    const REF = ['Settings', 'Forms', 'Questions', 'Students'];
    const cr = count(() => G.call('getResult', ['T10', sid]));
    check(once(cr, REF.concat(['Sessions', 'Responses'])), 'result page: every tab read once (' + JSON.stringify(cr) + ')');
    const ct = count(() => G.call('teacherResult', [TC, sid])), cp = count(() => G.call('teacherStudentProfile', [TC, 'T10']));
    check(once(ct, REF.concat(['Sessions', 'Responses'])) && once(cp, REF.concat(['Sessions', 'Responses', 'Classes'])), 'teacher result + student profile: every tab read once');
    const x2 = G.call('getTest', ['T11', SAT, { fresh: true }]);
    const cs = count(() => G.call('submit', ['T11', x2.session.session_id, { state: { seq_parts: ['RW1', 'RW2', 'M1', 'M2'], current_part: 'M2', phase: 'submitting', part_starts: { RW1: Date.now() - 4e6, RW2: Date.now() - 3e6, M1: Date.now() - 2e6, M2: Date.now() - 1e6 }, ended: { RW1: 'submit', RW2: 'submit', M1: 'submit', M2: 'submit' }, parts: {} }, events: [], ev_from: 0, copy: x2.copy, seq: 1 }]));
    check(once(cs, REF) && (cs.Sessions || 0) <= 3, 'submit: Settings / Forms / Questions / Students read once (were 6 / 11 / 13 / 4); ' + JSON.stringify(cs));
    // inside one call a tab written is read again (never the old copy)
    const res = G.call('getResult', ['T11', x2.session.session_id]);
    check(res && res.session_id === x2.session.session_id && G.table('Sessions').find(s => s.session_id === x2.session.session_id).status !== 'in_progress', 'what a call wrote is what it reads next (result after submit)');
    check(C._memo === null, 'nothing kept after the call');
    // a teacher tag (write) inside one call
    const fdq = G.ctx.formData_(SAT).questions.find(q => q.part === 'M1');
    const tg = G.call('teacherTagMistake', [TC, sid, fdq.qid, G.ctx.mistakeTypes_()[0], 'n60']);
    check(tg && G.table('Responses').find(r => r.session_id === sid && r.qid === fdq.qid).tutor_note !== undefined, 'teacher tag saved (write inside a one-read call)');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
