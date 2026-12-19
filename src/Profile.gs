/**
 * Test Zone — student profile (ticket #59, v1.19; idea and rename rule from Math Gym #45 / SAT Math Lib, adapted for mock tests).
 * Every student name on the teacher pages opens ONE page about that student, from ONE server call:
 *   header (name · code · classes · last test) · score history across tests (estimate per attempt, "not estimated" = a gap) ·
 *   skills across all tests (right / total + the trend, weakest first) · mistake types across tests (the automatic types +
 *   lucky guesses + the teacher's tags) · every attempt (form, parts, date, score, time used).
 * Hidden attempts (#32) are left out, like everywhere on the teacher pages. Read only, except the Edit box:
 *   teacherStudentEdit   — name + classes (the Classes tab lists; Students.classes mirror rewritten)
 *   teacherStudentRename — a new code: student_code rewritten in EVERY tab (and the Classes lists) under the script lock;
 *                          refuses a bad code, a code in use, the teacher code; all history kept (session ids keep the old code).
 */

var PROFILE_MIN_SKILL_ = 1;

function teacherStudentProfile(code, studentCode) { return memo_(function () { return teacherStudentProfileRun_(code, studentCode); }); }   // #60 one read per tab per call
function teacherStudentProfileRun_(code, studentCode) {
  requireTeacher_(code);
  var c = normCode_(studentCode), st = findStudent_(c);
  if (!st) throw new Error('SESSION: Student not found.');
  var S = getSettings_(), name = String(st.name || c);
  var sess = readTable_('Sessions').rows.filter(function (s) { return normCode_(s.student_code) === c && isFinished_(s) && !isHidden_(s); })
    .sort(function (a, b) { return toMs_(a.submitted_at) - toMs_(b.submitted_at); });
  var bySid = {}; sess.forEach(function (s) { bySid[String(s.session_id)] = []; });
  readTable_('Responses').rows.forEach(function (r) { var k = String(r.session_id); if (bySid[k]) bySid[k].push(r); });

  var attempts = [], skills = {}, types = {}, tags = {}, lucky = [];
  sess.forEach(function (s, i) {
    var sid = String(s.session_id), rows = bySid[sid], a = null;
    try { a = analyse_(s, rows, S, name); } catch (e) { console.error('PROFILE ANALYSE ' + sid + ': ' + e); }
    if (!a) return;
    var est = a.valid && a.estimate ? a.estimate : null, sec = {};
    var sl = String(a.scope_label || ''); if (sl && String(a.form || '').indexOf(sl) >= 0) sl = '';   // the title already names the part
    (a.sections || []).forEach(function (x) { sec[x.id] = x; });
    var at = {
      session_id: sid, form_id: String(s.form_id), title: a.form, scope_label: sl, scope: a.scope, attempt_no: a.attempt,
      date: dateStr_(s.submitted_at), ms: toMs_(s.submitted_at), sat: a.sat, right: a.right, n: a.n, pct: a.pct,
      rw: sec.RW ? sec.RW.right + '/' + sec.RW.n : '', math: sec.Math ? sec.Math.right + '/' + sec.Math.n : '',
      est_total: est && est.total ? est.total.score : null, est_rw: est && est.RW ? est.RW.score : null, est_math: est && est.Math ? est.Math.score : null,
      valid: !!a.valid, reasons: a.reasons || [], used: a.used, limit: a.limit, sittings: a.n_sittings,
      counts: a.counts, available: !!regEntry_(String(s.form_id)), first_wrong: ((a.wrong || [])[0] || {}).qid || ''
    };
    attempts.push(at);
    // skills (SAT: CB skill; AP: topic) — right / total over every attempt, and per attempt for the trend
    (a.units || []).forEach(function (U) {
      U.topics.forEach(function (T) {
        var k = (a.sat ? '' : 'AP ') + T.code;
        var o = skills[k] = skills[k] || { code: T.code, name: (a.sat && SAT_SKILL_NAMES_[T.code]) || T.name || T.code, unit: unitShort_(U.u), section: U.section || (a.sat ? '' : 'AP'), k: 0, t: 0, per: [] };
        o.k += T.k; o.t += T.t; o.per.push({ i: attempts.length - 1, k: T.k, t: T.t });
      });
    });
    Object.keys(a.counts || {}).forEach(function (k) { if (a.counts[k]) { var o = types[k] = types[k] || { key: k, label: (a.types[k] || {}).t || k, n: 0, per: {} }; o.n += a.counts[k]; o.per[attempts.length - 1] = a.counts[k]; } });
    var lq = luckyQs_(a.qs || [], S); if (lq.length) lucky.push({ i: attempts.length - 1, n: lq.length });
    rows.forEach(function (r) {
      var m = mistakeOf_(r); if (!m) return;
      var o = tags[m.t] = tags[m.t] || { type: m.t, short: m.s, n: 0, per: {}, notes: [] };
      o.n++; o.per[attempts.length - 1] = (o.per[attempts.length - 1] || 0) + 1;
      if (m.n && o.notes.length < 6) o.notes.push(m.n);
    });
  });

  // trend: the latest attempt with the skill against all the earlier ones (± 10 points); "new" with one attempt only
  var skillList = Object.keys(skills).map(function (k) {
    var o = skills[k], last = o.per[o.per.length - 1], before = o.per.slice(0, -1);
    var bk = before.reduce(function (x, p) { return x + p.k; }, 0), bt = before.reduce(function (x, p) { return x + p.t; }, 0);
    var trend = '';
    if (bt && last && last.t) { var d = 100 * last.k / last.t - 100 * bk / bt; trend = d >= 10 ? 'up' : d <= -10 ? 'down' : 'same'; }
    return { code: o.code, name: o.name, unit: o.unit, section: o.section, k: o.k, t: o.t, pct: o.t ? Math.round(100 * o.k / o.t) : 0, trend: trend,
             last: last ? last.k + '/' + last.t : '', n_tests: o.per.length };
  }).filter(function (o) { return o.t >= PROFILE_MIN_SKILL_; })
    .sort(function (a, b) { return (a.pct - b.pct) || (b.t - a.t) || String(a.code).localeCompare(String(b.code)); });
  var order = ['FAST_WRONG', 'SLOW_WRONG', 'WRONG', 'BLANK', 'SLOW_RIGHT'];
  var auto = order.filter(function (k) { return types[k]; }).map(function (k) { return types[k]; });
  if (lucky.length) { var lp = {}; lucky.forEach(function (x) { lp[x.i] = x.n; }); auto.push({ key: 'LUCKY', label: 'Could be a lucky guess', n: lucky.reduce(function (x, y) { return x + y.n; }, 0), per: lp }); }
  var mt = mistakeTypes_(), tagList = Object.keys(tags).map(function (k) { return tags[k]; })
    .sort(function (a, b) { var i = mt.indexOf(a.type), j = mt.indexOf(b.type); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });

  var cls = classesAll_(), mine = cls.filter(function (x) { return x.codes.indexOf(c) >= 0; });
  var last = attempts[attempts.length - 1] || null;
  return {
    ok: true,
    student: { code: c, name: name, track: String(st.track || ''), active: isYes_(st.active), note: String(st.note || ''),
               subjects: subjectList_(), ticks: ticksOf_(String(st.track || ''), subjectList_()),   // #77
               classes: mine.filter(function (x) { return x.active; }).map(function (x) { return { id: x.class_id, name: x.name }; }),
               all_classes: cls.map(function (x) { return { id: x.class_id, name: x.name, active: x.active, member: x.codes.indexOf(c) >= 0 }; }) },
    last: last ? { session_id: last.session_id, title: last.title, scope_label: last.scope_label, date: last.date, available: last.available } : null,
    history: attempts.map(function (a) { return { session_id: a.session_id, title: a.title, scope_label: a.scope_label, date: a.date, sat: a.sat, right: a.right, n: a.n, pct: a.pct,
                                                  rw: a.rw, math: a.math, total: a.est_total, est_rw: a.est_rw, est_math: a.est_math, valid: a.valid, reasons: a.reasons }; }),
    attempts: attempts.slice().reverse(),
    skills: skillList, auto: auto, tags: tagList, n_attempts: attempts.length
  };
}

/** Name + classes from the profile's Edit box. classes = class_ids the student is in afterwards (archived ones too). */
function teacherStudentEdit(code, studentCode, spec) {
  requireTeacher_(code);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var c = normCode_(studentCode), st = findStudent_(c);
    if (!st) throw new Error('SESSION: Student not found.');
    spec = spec || {};
    var name = String(spec.name === undefined ? st.name : spec.name).replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!name) return { ok: false, msg: 'Type a name.' };
    if (name !== String(st.name || '')) updateRow_('Students', st._row, { name: txt_(name) });
    if (spec.classes) {
      var want = spec.classes.map(function (x) { return String(x).trim().toUpperCase(); }), changed = 0;
      classesAll_().forEach(function (k) {
        var has = k.codes.indexOf(c) >= 0, should = want.indexOf(k.class_id.toUpperCase()) >= 0;
        if (has === should) return;
        var codes = should ? k.codes.concat([c]) : k.codes.filter(function (x) { return x !== c; });
        updateRow_(CLASS_TAB, k._row, { student_codes: codes.join(', ') }); changed++;
      });
      if (changed) syncClassMirror_();
    }
  } finally { releaseLock_(lock); }
  return teacherStudentProfile(code, studentCode);
}

/** A new code for a student: every tab with a student_code column + the Classes lists, one column read + write per tab. */
function teacherStudentRename(code, oldCode, newCode) {
  requireTeacher_(code);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  var n;
  try {
    var a = normCode_(oldCode), b = normCode_(newCode);
    if (!findStudent_(a)) throw new Error('SESSION: Student not found.');
    if (!/^[A-Z0-9][A-Z0-9-]{2,23}$/.test(b)) throw new Error('FORM: A code is 3–24 letters, digits or "-" (no spaces).');
    if (b === a) throw new Error('FORM: That is the same code.');
    if (findStudent_(b)) throw new Error('FORM: That code is already used by another student.');
    if (isTeacherCode_(b)) throw new Error('FORM: That code is the teacher code.');
    n = renameStudentCode_(a, b);
    try { syncClassMirror_(); } catch (e) {}
  } finally { releaseLock_(lock); }
  var out = teacherStudentProfile(code, newCode); out.renamed = n; out.old_code = normCode_(oldCode);
  return out;
}
function renameStudentCode_(oldC, newC) {
  var out = {};
  if (_memo) _memo = {};                                               // every tab is written directly here
  ss_().getSheets().forEach(function (sh) {
    var name = sh.getName(), lr = sh.getLastRow(), lc = sh.getLastColumn();
    if (lr < 2 || lc < 1) return;
    var h = sh.getRange(1, 1, 1, lc).getValues()[0].map(function (x) { return String(x).trim(); }), n = lr - 1, k = 0;
    var fix = function (col, f) {
      var i = h.indexOf(col); if (i < 0) return;
      var r = sh.getRange(2, i + 1, n, 1), v = r.getValues(), ch = false;
      v.forEach(function (row, j) { var x = f(row[0]); if (x !== null) { v[j][0] = x; ch = true; k++; } });
      if (ch) r.setValues(v);
    };
    fix('student_code', function (x) { return normCode_(x) === oldC ? newC : null; });
    if (name === CLASS_TAB) fix('student_codes', function (x) {
      var m = String(x || '').split(/[,;\s]+/).filter(String), hit = false;
      m = m.map(function (y) { if (normCode_(y) === oldC) { hit = true; return newC; } return y; });
      return hit ? m.join(', ') : null;
    });
    if (k) out[name] = k;
  });
  return out;
}
