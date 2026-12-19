/**
 * Test Zone — #77 v1.21: the teacher ticks each student's subjects; the student sees only the tests of those subjects.
 * Subject = the `exam` of a registry profile (SAT, AP Precalculus, AP Calculus AB …) — a new subject shows up by itself.
 * Students.track = the ticked subjects joined by ", ". Reading uses trackAllows_ (Code.gs), so every old value keeps working:
 * "ALL" = everything ticked, "AP" = every AP subject, "AP Calc AB" etc. by the normal track rule.
 * An assignment still shows its test outside the ticked subjects (Code.gs listFormsRun_ / getTestRun_ unchanged).
 * Only Students.track is written; every change is appended to Track_Log (when / student / old → new). Saving is absolute
 * (the whole tick list), so a resent save changes nothing and logs nothing.
 */

var TRACK_LOG_TAB = 'Track_Log', TRACK_LOG_HEADERS = ['at', 'by', 'student_code', 'old_track', 'new_track'];

/** [{exam, n}] — every exam in the registry with its number of tests; SAT first, then AP subjects in teaching order, then the rest A–Z. */
function subjectList_() {
  var cnt = {}, order = [];
  var reg = formRegistry_();
  Object.keys(reg).forEach(function (id) {
    var p = reg[id] && reg[id].profile, ex = p && String(p.exam || '').trim();
    if (!ex) return;
    if (!(ex in cnt)) { cnt[ex] = 0; order.push(ex); }
    cnt[ex]++;
  });
  var pref = ['SAT', 'AP Precalculus', 'AP Calculus AB', 'AP Calculus BC', 'AP Microeconomics', 'AP Macroeconomics', 'AP English Language'];
  order.sort(function (a, b) {
    var i = pref.indexOf(a), j = pref.indexOf(b);
    return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b);
  });
  return order.map(function (ex) { return { exam: ex, n: cnt[ex] }; });
}

/** The ticked exam names of a Students.track value (trackAllows_ per subject). */
function ticksOf_(track, subjects) {
  return subjects.filter(function (s) { return trackAllows_(track, s.exam, ''); }).map(function (s) { return s.exam; });
}

function ensureTrackLog_() {
  var sh = ss_().getSheetByName(TRACK_LOG_TAB);
  if (sh) return TRACK_LOG_TAB + ' kept';
  sh = ss_().insertSheet(TRACK_LOG_TAB);
  ensureGrid_(sh, 2, TRACK_LOG_HEADERS.length);
  sh.getRange(1, 1, 1, TRACK_LOG_HEADERS.length).setValues([TRACK_LOG_HEADERS]);
  try { sh.setFrozenRows(1); sh.getRange(1, 1, 1, TRACK_LOG_HEADERS.length).setFontWeight('bold'); } catch (e) {}
  memoDrop_(TRACK_LOG_TAB);
  return TRACK_LOG_TAB + ' created';
}

/** Everything the "Students & subjects" grid shows. */
function teacherSubjects(code) { return memo_(function () { return teacherSubjectsRun_(code); }); }
function teacherSubjectsRun_(code) {
  requireTeacher_(code);
  var subs = subjectList_(), cls = classesAll_();
  var students = readTable_('Students').rows.filter(function (r) { return String(r.student_code).trim(); }).map(function (r) {
    var c = normCode_(r.student_code), tr = String(r.track || '');
    return { code: c, name: String(r.name || c), active: isYes_(r.active), track: tr, ticks: ticksOf_(tr, subs),
             classes: cls.filter(function (k) { return k.active && k.codes.indexOf(c) >= 0; }).map(function (k) { return k.class_id; }) };
  }).sort(function (a, b) { return (b.active ? 1 : 0) - (a.active ? 1 : 0) || a.name.localeCompare(b.name); });
  return { ok: true, subjects: subs, students: students,
           classes: cls.filter(function (k) { return k.active; }).map(function (k) { return { id: k.class_id, name: k.name }; }) };
}

/** One student's ticks → the Students.track text. Unknown names are ignored; the order is the subject list's. */
function trackText_(exams, subs) {
  var want = (exams || []).map(String);
  return subs.filter(function (s) { return want.indexOf(s.exam) >= 0; }).map(function (s) { return s.exam; }).join(', ');
}

/** changes = [{code, exams:[…]}]. Writes only Students.track, only where it differs; logs each change. */
function applySubjects_(changes) {
  var subs = subjectList_(), t = readTable_('Students'), byCode = {}, log = [], done = [];
  t.rows.forEach(function (r) { byCode[normCode_(r.student_code)] = r; });
  (changes || []).forEach(function (ch) {
    var c = normCode_(ch && ch.code), r = byCode[c];
    if (!r) throw new Error('SESSION: Student not found.');
    var nw = trackText_(ch.exams, subs), old = String(r.track || '');
    if (nw !== old) {
      updateRow_('Students', r._row, { track: txt_(nw) });
      log.push({ at: nowIso_(), by: 'teacher', student_code: c, old_track: txt_(old), new_track: txt_(nw) });
      r.track = nw;
    }
    done.push({ code: c, track: nw, ticks: ticksOf_(nw, subs), changed: nw !== old });
  });
  if (log.length) { ensureTrackLog_(); appendObjects_(TRACK_LOG_TAB, log); }
  return done;
}

/** Profile block: one student. Returns the new track + ticks (small answer; no reload of the whole profile). */
function teacherSetSubjects(code, studentCode, exams) {
  requireTeacher_(code);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  var out;
  try { out = applySubjects_([{ code: studentCode, exams: exams }]); } finally { releaseLock_(lock); }
  return { ok: true, student: out[0] };
}

/** Grid: many students at once (only the rows the teacher changed). */
function teacherSetSubjectsBulk(code, changes) {
  requireTeacher_(code);
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  var out;
  try { out = applySubjects_((changes || []).slice(0, 500)); } finally { releaseLock_(lock); }
  return { ok: true, students: out, n_changed: out.filter(function (x) { return x.changed; }).length };
}
