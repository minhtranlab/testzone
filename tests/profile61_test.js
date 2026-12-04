// #61 part 2 (v1.19.2): the teacher student profile stays quick with many attempts (MSB path-v2 rule): one Sheet read per tab
// and one lookup per form per call (tag map, form profile, skill names, settings) — not one per attempt; same answer as before.
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check } = H;
const { SAT, satSetup, submitSat } = require('./sat53');
const TC = 'TEACH-61-PROF';
(async () => {
  const E = await H.setup(); const G = E.st.gas, C = G.ctx;
  try {
    satSetup(G, TC);
    for (let i = 0; i < 30; i++) submitSat(G, 'T10');
    const reads = {}; let on = false;
    Object.values(G.sheets).forEach(sh => { const gr = sh.getRange.bind(sh); sh.getRange = (...a) => { const r = gr(...a); return new Proxy(r, { get(t, k) { if (on && k === 'getValues' && (!a[2] || a[2] > 1)) reads[sh.name] = (reads[sh.name] || 0) + 1; return t[k]; } }); }; });
    const calls = {}; ['tagMapRun_', 'profileForRun_', 'topicNamesRun_', 'getSettingsRun_'].forEach(f => { const o = C[f]; C[f] = (...a) => { calls[f] = (calls[f] || 0) + 1; return o(...a); }; });
    on = true; const t0 = Date.now(); const p = G.call('teacherStudentProfile', [TC, 'T10']); const ms = Date.now() - t0; on = false;
    console.log('  PROFILE 30 attempts: ' + ms + ' ms (node) · reads ' + JSON.stringify(reads) + ' · lookups ' + JSON.stringify(calls));
    check(p.n_attempts === 30 && p.history.length === 30, 'a student with 30 attempts: the profile has all 30');
    check(Object.keys(reads).every(k => reads[k] <= 1), 'every tab read from the Sheet once (' + JSON.stringify(reads) + ')');
    check(Object.keys(calls).every(k => calls[k] <= 1), 'the tag map / form profile / skill names / settings worked out once per call, not per attempt (' + JSON.stringify(calls) + ')');
    check(ms < 3000, 'the profile with 30 attempts takes ' + ms + ' ms here (< 3 s)');
    const ref = C.teacherStudentProfileRun_(TC, 'T10');   // outside one-call memory = the old way
    check(JSON.stringify(ref) === JSON.stringify(p), 'the same profile as without the one-call memory (history, skills, mistakes, attempts)');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close(); process.exit(H.summary() ? 1 : 0);
})();
