// #53 helper: the mock SAT form + a finished attempt (every other answer wrong) through getTest + submit, as a student would.
const SAT = 'MOCK-SAT98';
function satSetup(G, tc) {
  G.admin('addMissingColumns'); G.admin('importQuestions');
  G.sheets.Forms.rows.push([SAT, 'SAT', 'RW1', '', 27, 32, 'No', 'mock'], [SAT, 'SAT', 'RW2', '', 27, 32, 'No', 'mock'],
                           [SAT, 'SAT', 'M1', '', 22, 35, 'Yes', 'mock'], [SAT, 'SAT', 'M2', '', 22, 35, 'Yes', 'mock']);
  G.ctx.doGet({ parameter: { update: '1' } });
  G.sheets.Settings.rows.push(['teacher_code', tc, '']);
  G.sheets.Students.rows.push(['T10', 'Tenth Sat', 'SAT', 'Yes', ''], ['T11', 'Eleventh Sat', 'SAT', 'Yes', '']);
}
/** pick(q, i, key, wrong) → the answer ('' = blank). Default: odd = right, even = wrong. */
function submitSat(G, code, scope, pick) {
  const fd = G.ctx.formData_(SAT), key = q => String(Array.isArray(q.key) ? q.key[0] : q.key), wrong = q => q.type === 'spr' ? '99999' : ['A', 'B', 'C', 'D'].find(l => l !== key(q));
  const seq = scope ? [scope] : ['RW1', 'RW2', 'M1', 'M2'];
  const x = G.call('getTest', [code, SAT, scope ? { scope, fresh: true } : { fresh: true }]);
  const st = { seq_parts: seq, current_part: seq[seq.length - 1], phase: 'submitting', part_starts: {}, ended: {}, parts: {} }, evs = []; let end = Date.now();
  seq.slice().reverse().forEach(p => { st.part_starts[p] = end - 30 * 60000; end -= 30 * 60000 + 1000; });
  seq.forEach(p => { st.ended[p] = 'submit'; st.parts[p] = { ans: {} }; let t = 0;
    evs.push({ part: p, t_ms: 0, qid: '', type: 'part_start', value: p });
    x.questions.filter(q => q.part === p).forEach((q, i) => { const f = fd.questions.find(z => z.qid === q.qid);
      const v = pick ? pick(f, i, key(f), wrong(f)) : (i % 2 ? key(f) : wrong(f));
      evs.push({ part: p, t_ms: t * 1000, qid: q.qid, type: 'q_enter', value: 1 });
      if (v) { evs.push({ part: p, t_ms: (t + 40) * 1000, qid: q.qid, type: 'select', value: v }); st.parts[p].ans[q.qid] = v; }
      t += 60; evs.push({ part: p, t_ms: t * 1000, qid: q.qid, type: 'q_leave', value: null }); });
    evs.push({ part: p, t_ms: t * 1000, qid: '', type: 'part_end', value: 'submit' }); });
  G.call('submit', [code, x.session.session_id, { state: st, events: evs, ev_from: 0, copy: x.copy }]);
  return { sid: x.session.session_id, fd };
}
module.exports = { SAT, satSetup, submitSat };
