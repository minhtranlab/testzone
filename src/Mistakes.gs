/**
 * #53 (v1.18, copied from SAT Math Lib #68) Mistake type of one answer, tagged by the teacher on the go-over screen.
 * Only a wrong or blank answer gets one. Responses.mistake_type / mistake_note / tagged_by / tagged_at (columns at the end).
 * The list = Settings.mistake_types (";" separated, order = the select's order and the keys 1–7). Students see the tags
 * on their result page ("Careless" on the question, "Teacher's notes" in Types of mistakes); auto types are not changed.
 */
var MISTAKE_TYPES_DEFAULT_ = "Concept Gap; Didn't Understand The Question; Misread A Detail; Careless Calculation; Wrong Input/Format; Others; Not A Mistake";
var MISTAKE_SHORT_ = { 'Concept Gap': 'Concept gap', "Didn't Understand The Question": 'Misunderstood', 'Misread A Detail': 'Misread',
  'Careless Calculation': 'Careless', 'Wrong Input/Format': 'Input/format', 'Others': 'Other', 'Not A Mistake': 'Not a mistake' };

function mistakeTypes_(S) {
  var t = String((S || getSettings_()).mistake_types || '').split(/\s*;\s*/).map(function (x) { return x.trim(); }).filter(String);
  return t.length ? t : MISTAKE_TYPES_DEFAULT_.split(/\s*;\s*/);
}
/** The small label on a question ("Careless"); a type not in the default list → itself, cut to 16 characters. */
function mistakeShort_(t) { t = String(t || '').trim(); return MISTAKE_SHORT_[t] || (t.length > 16 ? t.slice(0, 15) + '…' : t); }
/** The teacher's tag of one Responses row: only on a wrong / blank answer (a re-grade that makes it right hides it). */
function mistakeOf_(r) {
  if (!r || Number(r.correct) === 1) return null;
  var t = String(r.mistake_type || '').trim(); if (!t) return null;
  return { t: t, s: mistakeShort_(t), n: String(r.mistake_note || '').trim() };
}

function teacherTagMistake(code, sessionId, qid, type, note) { return memo_(function () { return teacherTagMistakeRun_(code, sessionId, qid, type, note); }); }   // #60 one read per tab per call
function teacherTagMistakeRun_(code, sessionId, qid, type, note) {
  requireTeacher_(code);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { return tagMistakeOne_(sessionId, qid, type, note); } finally { releaseLock_(lock); }
}
/** "Set all to …" on a class go-over: one call, one lock. list = [{session_id, qid}] */
function teacherTagMistakes(code, list, type) { return memo_(function () { return teacherTagMistakesRun_(code, list, type); }); }   // #60 one read per tab per call
function teacherTagMistakesRun_(code, list, type) {
  requireTeacher_(code);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var rows = readTable_('Responses').rows;
    return { ok: true, items: (list || []).slice(0, 60).map(function (x) { return tagMistakeOne_(x.session_id, x.qid, type, undefined, rows); }) };
  } finally { releaseLock_(lock); }
}
function tagMistakeOne_(sessionId, qid, type, note, rows) {
  var types = mistakeTypes_();
  type = String(type || '').trim();
  if (type && types.indexOf(type) < 0) throw new Error('FORM: Unknown mistake type.');
  var r = (rows || readTable_('Responses').rows).filter(function (x) { return String(x.session_id) === String(sessionId) && String(x.qid) === String(qid); })[0];
  if (!r) throw new Error('FORM: Answer not found.');
  if (Number(r.correct) === 1) throw new Error('FORM: Only a wrong or blank answer gets a mistake type.');
  var old = { type: String(r.mistake_type || ''), note: String(r.mistake_note || '') };
  var nn = note === undefined || note === null ? old.note : String(note).replace(/\s+/g, ' ').trim().slice(0, 300);
  var f = { mistake_type: type, mistake_note: type ? txt_(nn) : '', tagged_by: type ? 'teacher' : '', tagged_at: type ? nowIso_() : '' };
  updateRow_('Responses', r._row, f);
  r.mistake_type = type; r.mistake_note = type ? nn : '';
  return { ok: true, session_id: String(sessionId), qid: String(qid), type: type, note: type ? nn : '', old: old };
}

/** Result page: per question {qid → tag} + the "Teacher's notes" block [{type, short, n, qs}] (types in the Settings order). */
function mistakeBlock_(rows, qRefOf) {
  var by = {}, tags = {};
  rows.forEach(function (r) { var m = mistakeOf_(r); if (!m) return; tags[String(r.qid)] = m; (by[m.t] = by[m.t] || []).push(String(r.qid)); });
  var order = mistakeTypes_(), keys = Object.keys(by).sort(function (a, b) { var i = order.indexOf(a), j = order.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
  return { tags: tags, block: keys.map(function (k) { return { type: k, short: mistakeShort_(k), n: by[k].length, qs: by[k].map(qRefOf).filter(Boolean) }; }) };
}
