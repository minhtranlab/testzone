/**
 * Test Zone — #64 v1.20 AP exams: free response on paper + photo upload, teacher scoring by the official scoring guidelines,
 * MCQ + FRQ → composite → AP score 1–5 (unit tests: % and points, no 1–5).
 *
 * Form data (built by tools/build_data.py from a profile.json with "ap_profile"): profile.ap = {profile_id, subject, key_status
 * official|unofficial, unit_test, sections, all_parts, whole_exam, scoring {mcq_multiplier, frq_multipliers[], cuts {5,4,3,2},
 * status official|estimate, source, ab_subscore?}, units}; parts have kind mcq | frq. FRQ questions: type 'frq', frq_parts
 * [{label, prompt_html, max_points, scoring_html}] — scoring_html never goes to a student before the teacher releases it.
 *
 * Photos: private Drive folder "Test Zone - FRQ Photos" (id in Settings frq_photos_folder_id) → one sub-folder per attempt
 * (session_id). Never shared. Tab FRQ_Photos = one row per photo (photo_id from the device → a resent upload is stored once;
 * removed photos keep their file and row, status = removed). Tab FRQ_Scores = one row per FRQ part (points, note, scored by / at).
 */
var FRQ_PHOTO_TAB = 'FRQ_Photos';
var FRQ_PHOTO_HEADERS = ['session_id', 'student_code', 'form_id', 'qid', 'photo_id', 'file_id', 'ord', 'status', 'uploaded_at', 'bytes'];
var FRQ_SCORE_TAB = 'FRQ_Scores';
var FRQ_SCORE_HEADERS = ['session_id', 'student_code', 'form_id', 'qid', 'part', 'points', 'max_points', 'note', 'scored_by', 'scored_at'];
var FRQ_SESSION_COLS = ['frq_points', 'ap_composite', 'ap_score', 'frq_scored_by', 'frq_scored_at', 'frq_release'];
var FRQ_FOLDER_NAME = 'Test Zone - FRQ Photos';
var FRQ_MAX_B64 = 9000000;          // ≈ 6.5 MB picture (the page sends ≈ 0.3–0.8 MB JPEGs)
var FRQ_MAX_PHOTOS = 12;            // per question
/* #74 AP English Language is fully digital (like the real exam): essays are TYPED in the app. Tab FRQ_Essays = one row per
 * typed essay (private Sheet, never public): the newest text, words, saved at. The text leaves the attempt's state (one Sheet cell
 * holds the whole state; three long essays + highlights would not fit) at every save and comes back into the state on resume. */
var FRQ_ESSAY_TAB = 'FRQ_Essays';
var FRQ_ESSAY_HEADERS = ['session_id', 'student_code', 'form_id', 'qid', 'text', 'words', 'chars', 'saved_at'];
var ESSAY_MAX_CHARS = 40000;        // one Sheet cell holds 50 000

/* ---------------- tabs ---------------- */
function ensureFrqTabs_() {
  var out = [];
  [[FRQ_PHOTO_TAB, FRQ_PHOTO_HEADERS], [FRQ_SCORE_TAB, FRQ_SCORE_HEADERS], [FRQ_ESSAY_TAB, FRQ_ESSAY_HEADERS]].forEach(function (t) {
    var sh = ss_().getSheetByName(t[0]);
    if (sh) { out.push(t[0] + ' kept'); return; }
    sh = ss_().insertSheet(t[0]);
    ensureGrid_(sh, 2, t[1].length);
    sh.getRange(1, 1, 1, t[1].length).setValues([t[1]]);
    try { sh.setFrozenRows(1); sh.getRange(1, 1, 1, t[1].length).setFontWeight('bold'); } catch (e) {}
    memoDrop_(t[0]);
    out.push(t[0] + ' created');
  });
  return out.join(' · ');
}
function frqTabRows_(tab, sessionId) {
  if (!ss_().getSheetByName(tab)) return [];
  return readTable_(tab).rows.filter(function (r) { return String(r.session_id) === String(sessionId); });
}
function frqPhotoRows_(sessionId, all) {
  return frqTabRows_(FRQ_PHOTO_TAB, sessionId).filter(function (r) { return all || String(r.status || 'active') !== 'removed'; })
    .sort(function (a, b) { return (Number(a.ord) || 0) - (Number(b.ord) || 0) || a._row - b._row; });
}
function frqScoreRows_(sessionId) { return frqTabRows_(FRQ_SCORE_TAB, sessionId); }

/* ---------------- #74 typed essays ---------------- */
function isTypedPart_(profile, part) { var d = partDef_(profile, part); return !!(d && d.kind === 'frq' && d.typed); }
function essayWords_(t) { var m = String(t || '').trim().match(/\S+/g); return m ? m.length : 0; }
/** What may be stored: text only, line ends as \n, no control characters, ≤ ESSAY_MAX_CHARS. null = not text. */
function cleanEssay_(v) {
  if (typeof v !== 'string') return null;
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, ESSAY_MAX_CHARS);
}
function essayMap_(sessionId) {
  var m = {};
  frqTabRows_(FRQ_ESSAY_TAB, sessionId).forEach(function (r) {
    m[String(r.qid)] = { text: r.text === null || r.text === undefined ? '' : String(r.text), words: Number(r.words) || 0, saved_at: dateStr_(r.saved_at), _row: r._row };
  });
  return m;
}
/** Before the merge (a late part's answers are rebuilt from the server copy): the essays the page sent, out of the state. */
function pickEssays_(clientState) {
  var out = {};
  if (!clientState || !clientState.parts || typeof clientState.parts !== 'object') return out;
  Object.keys(clientState.parts).forEach(function (p) {
    var ps = clientState.parts[p]; if (!ps || typeof ps !== 'object') return;
    if (ps.essay && typeof ps.essay === 'object') out[p] = { text: ps.essay, t: ps.essay_t && typeof ps.essay_t === 'object' ? ps.essay_t : {} };
    delete ps.essay; delete ps.essay_t;
  });
  return out;
}
/** autosave / submit: store the typed essays (newest text per question). Taken while the part is open on the server, and only
 *  text written in time: the page's own clock for the last keystroke (t = ms into the part, like answer events) ≤ the part's
 *  time, or the save arriving within the time + LATE_GRACE_MS. A resent save writes nothing new (same text). Returns rows written. */
function storeEssays_(session, serverState, state, picked, nowMs, limits) {
  var parts = Object.keys(picked || {}); if (!parts.length) return 0;
  var profile = profileOf_(session), fd = formDataRaw_(String(session.form_id)); if (!fd || !profile) return 0;
  var ended = (serverState && serverState.ended) || {}, starts = (state && state.part_starts) || {}, have = null, add = [], n = 0, now = nowIso_();
  parts.forEach(function (p) {
    if (ended[p] || !isTypedPart_(profile, p)) return;
    var lim = (Number(limits[p]) || 0) * 1000, start = Number(starts[p]) || 0, es = picked[p].text, et = picked[p].t;
    Object.keys(es).forEach(function (qid) {
      var q = fd.questions.filter(function (x) { return x.qid === qid && String(x.part) === p && x.type === 'frq'; })[0]; if (!q) return;
      var text = cleanEssay_(es[qid]); if (text === null) return;
      var t = Number(et[qid]);
      if (lim && start && nowMs > start + lim + LATE_GRACE_MS && !(et[qid] !== undefined && !isNaN(t) && t <= lim + 1000)) return;   // late, no in-time evidence
      have = have || essayMap_(session.session_id);
      var r = have[qid];
      if (r && r.text === text) return;
      if (!r && !text) return;
      var f = { text: txt_(text), words: essayWords_(text), chars: text.length, saved_at: now };
      if (r) { updateRow_(FRQ_ESSAY_TAB, r._row, f); r.text = text; }
      else add.push(Object.assign({ session_id: String(session.session_id), student_code: normCode_(session.student_code), form_id: String(session.form_id), qid: qid }, f));
      n++;
    });
  });
  if (add.length) { if (!ss_().getSheetByName(FRQ_ESSAY_TAB)) ensureFrqTabs_(); appendObjects_(FRQ_ESSAY_TAB, add); }
  return n;
}
/** Resume (any device): the stored essays back into the state the page gets. */
function essaysIntoState_(session, state, fd) {
  if (!state || !state.parts || !fd) return state;
  var m = essayMap_(session.session_id), ids = Object.keys(m); if (!ids.length) return state;
  ids.forEach(function (qid) {
    var q = fd.questions.filter(function (x) { return x.qid === qid; })[0]; if (!q) return;
    var ps = state.parts[q.part] = state.parts[q.part] || { cur: 0, ans: {}, elim: {}, mark: {}, hl: {} };
    (ps.essay = ps.essay || {})[qid] = m[qid].text;
  });
  return state;
}

/* ---------------- profile helpers ---------------- */
function apOf_(profile) { return profile && profile.ap ? profile.ap : null; }
function partDef_(profile, part) { return (profile && profile.parts || []).filter(function (p) { return p.part === String(part); })[0] || null; }
function isFrqPart_(profile, part) { var d = partDef_(profile, part); return !!(d && d.kind === 'frq'); }
/** The FRQ questions of one attempt (its scope), in booklet order. */
function frqQs_(fd, session, profile) {
  if (!fd || !apOf_(profile)) return [];
  var order = profile.parts.map(function (p) { return p.part; });
  return sessionQs_(fd, session).filter(function (q) { return (q.type === 'frq') && isFrqPart_(profile, q.part); })
    .sort(function (a, b) { return order.indexOf(a.part) - order.indexOf(b.part) || a.display_no - b.display_no; });
}
/** #72 FRQ number = place in the form's Section II in test order (Part A 1, 2 · Part B 3, 4 …; a unit test FA 1, FB 2), built into
 *  the data as q.no; older data: the printed number. Also the index of its multiplier (frq_multipliers[no − 1]). */
function frqNo_(q, i) { return Number(q.no) || Number(q.orig_no) || (i + 1); }
function frqMax_(q) { return (q.frq_parts || []).reduce(function (a, x) { return a + (Number(x.max_points) || 0); }, 0); }
function cutScore_(cuts, comp) {
  var c = cuts || {};
  for (var s = 5; s >= 2; s--) if (c[s] !== undefined && comp >= Number(c[s])) return s;
  return 1;
}
/** Every FRQ question of a finished attempt as the review / go-over shows it (no scoring text for a student before release). */
function frqReviewQs_(session, profile, fd, asTeacher) {
  var released = isYes_(session.frq_release), photos = frqPhotoRows_(session.session_id), scores = frqScoreRows_(session.session_id);
  var essays = null;
  return frqQs_(fd, session, profile).map(function (q, i) {
    var o = clientQuestion_(q), no = frqNo_(q, i);
    o.code = 'FRQ ' + no; o.no = no; o.status = 'frq';
    if (isTypedPart_(profile, q.part)) {                                // #74 the typed essay (the student's own; the teacher's to score)
      essays = essays || essayMap_(session.session_id);
      var e = essays[q.qid]; o.typed = true; o.essay = e ? e.text : ''; o.words = e ? e.words : 0; o.essay_saved_at = e ? e.saved_at : '';
    }
    o.photos = photos.filter(function (r) { return String(r.qid) === q.qid; }).map(function (r) { return String(r.photo_id); });
    var last = null;
    o.frq_parts = (q.frq_parts || []).map(function (x) {
      var r = scores.filter(function (s) { return String(s.qid) === q.qid && String(s.part) === String(x.label); })[0];
      if (r && (!last || toMs_(r.scored_at) > toMs_(last.scored_at))) last = r;
      var p = { label: x.label, prompt_html: x.prompt_html || '', max_points: Number(x.max_points) || 0,
                points: r && r.points !== '' && r.points !== null ? Number(r.points) : null, note: r ? String(r.note || '') : '' };
      if (asTeacher || released) p.scoring_html = x.scoring_html || '';
      if (x.row_title) p.row_title = x.row_title;
      return p;
    });
    if (q.scoring_ref_html && (asTeacher || released)) o.scoring_ref_html = q.scoring_ref_html;   // #72 Lang: the year's own 0–9 notes
    o.max_points = frqMax_(q);
    if (last) { o.scored_by = String(last.scored_by || ''); o.scored_at = dateStr_(last.scored_at); }
    return o;
  });
}

/** The AP block of a result page: MCQ raw + weighted, FRQ points per question, composite, AP score 1–5 (whole exam, every
 *  FRQ scored) — unit test: % and points, never 1–5. null = not an AP form with a profile (APCAB-2012 keeps its old page). */
function apResult_(session, rows, profile, asTeacher) {
  var ap = apOf_(profile); if (!ap) return null;
  var fd = formData_(String(session.form_id)); if (!fd) return null;
  var sc = ap.scoring || {}, mm = Number(sc.mcq_multiplier) || 1;
  var mcq = rows.filter(function (r) { return !isFrqPart_(profile, r.part); });
  var right = mcq.filter(function (r) { return Number(r.correct) === 1; }).length, n = mcq.length;
  var qs = frqReviewQs_(session, profile, fd, asTeacher), mults = sc.frq_multipliers || [];
  var frq = qs.map(function (q) {
    var done = q.frq_parts.length && q.frq_parts.every(function (p) { return p.points !== null; });
    var any = q.frq_parts.some(function (p) { return p.points !== null; });
    var pts = q.frq_parts.reduce(function (a, p) { return a + (p.points || 0); }, 0), mult = Number(mults[q.no - 1]);
    return { qid: q.qid, code: q.code, no: q.no, part: q.part, max: q.max_points, points: any ? pts : null, scored: !!done,
             mult: isNaN(mult) || !mult ? 1 : mult, photos: q.photos.length, typed: !!q.typed, words: q.words || 0, scored_by: q.scored_by || '', scored_at: q.scored_at || '',
             parts: q.frq_parts.map(function (p) { return { label: p.label, points: p.points, max: p.max_points, note: p.note }; }) };
  });
  var allScored = frq.length > 0 && frq.every(function (x) { return x.scored; });
  var frqPts = frq.reduce(function (a, x) { return a + (x.points || 0); }, 0), frqMax = frq.reduce(function (a, x) { return a + x.max; }, 0);
  var whole = !!ap.whole_exam && scopeOf_(session) === 'full' && !ap.unit_test;
  var wMcq = right * mm, wFrq = frq.reduce(function (a, x) { return a + (x.points || 0) * x.mult; }, 0);
  var compMax = Math.round(n * mm + frq.reduce(function (a, x) { return a + x.max * x.mult; }, 0));
  var out = { subject: ap.subject, format_note: ap.format_note || '', key_status: ap.key_status || 'official', unit_test: !!ap.unit_test, whole: whole,
              mcq: { right: right, n: n, mult: mm, weighted: round_(wMcq, 2) }, frq: frq, frq_points: frqPts, frq_max: frqMax,
              all_scored: allScored, released: isYes_(session.frq_release), has_frq: frq.length > 0,
              can_edit_photos: !asTeacher && frqCanEdit_(session) };
  var last = frq.filter(function (x) { return x.scored_at; }).sort(function (a, b) { return toMs_(b.scored_at) - toMs_(a.scored_at); })[0];
  if (last) { out.scored_by = last.scored_by; out.scored_at = last.scored_at; }
  if (ap.unit_test || !whole) {
    var tot = n + (allScored ? frqMax : 0), got = right + (allScored ? frqPts : 0);
    out.points = { got: got, of: tot, pct: tot ? Math.round(100 * got / tot) : 0, frq_waiting: frq.length > 0 && !allScored };
    return out;
  }
  out.composite = Math.round(wMcq + wFrq); out.composite_max = compMax;
  out.score = allScored ? cutScore_(sc.cuts, out.composite) : null;
  if (asTeacher) { out.scoring_status = sc.status || 'estimate'; out.scoring_source = sc.source || ''; out.cuts = sc.cuts || {}; out.profile_id = ap.profile_id; }
  if (sc.ab_subscore) {                                                // Calculus BC: the AB subscore (items tagged ab_subscore)
    var abT = {}; fd.questions.forEach(function (q) { if ((q.tags || {}).ab_subscore || q.ab_subscore) abT[q.qid] = 1; });
    var abM = mcq.filter(function (r) { return abT[String(r.qid)]; }), abF = frq.filter(function (x) { return abT[x.qid]; });
    if (abM.length || abF.length) {
      var abs = sc.ab_subscore, c = Math.round(abM.filter(function (r) { return Number(r.correct) === 1; }).length * (Number(abs.mcq_multiplier) || 1) +
        abF.reduce(function (a, x) { return a + (x.points || 0) * (Number(abs.frq_multiplier) || 1); }, 0));
      out.ab = { composite: c, score: allScored ? cutScore_(abs.cuts, c) : null };
    }
  }
  return out;
}
/** Students may add / change photos while the attempt is open and after submitting, until the teacher scores or releases. */
function frqCanEdit_(session) {
  if (isOpenStatus_(session.status)) return true;
  if (!isFinished_(session) || isYes_(session.frq_release)) return false;
  return !frqScoreRows_(session.session_id).some(function (r) { return r.points !== '' && r.points !== null; });
}

/* ---------------- Drive (private) ---------------- */
function frqRootFolder_() {
  var id = String(getSettings_().frq_photos_folder_id || '').trim();
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { console.warn('frq_photos_folder_id not readable: ' + e); } }
  var it = DriveApp.getFoldersByName(FRQ_FOLDER_NAME), f = it.hasNext() ? it.next() : DriveApp.createFolder(FRQ_FOLDER_NAME);
  setSetting_('frq_photos_folder_id', f.getId(), 'Drive folder of the students\' free-response photos (private; one folder per attempt). Filled by the app.');
  return f;
}
function frqAttemptFolder_(session) {
  var root = frqRootFolder_(), name = String(session.session_id), it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}
function setSetting_(key, value, meaning) {
  var r = readTable_('Settings').rows.filter(function (x) { return String(x.key).trim() === key; })[0];
  if (r) updateRow_('Settings', r._row, { value: value });
  else appendObjects_('Settings', [{ key: key, value: value, meaning: meaning || '' }]);
  memoDrop_('Settings');
}
function photoData_(fileId) {
  var b = DriveApp.getFileById(String(fileId)).getBlob();
  return 'data:' + (b.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(b.getBytes());
}
function frqSessionFor_(code, sessionId) {
  var s = requireSession_(code, sessionId), fd = formData_(String(s.form_id)), prof = profileOf_(s);
  return { s: s, fd: fd, prof: prof, qs: frqQs_(fd, s, prof) };
}

/* ---------------- student calls ---------------- */
/** One photo of one FRQ question. p = {qid, photo_id (from the device), data (base64 / data URL), mime}. The same photo_id
 *  again (a resent upload after a lost reply) is stored once. The Drive write happens outside the script lock. */
function frqUploadPhoto(code, sessionId, p) { return memo_(function () { return frqUploadPhotoRun_(code, sessionId, p); }); }
function frqUploadPhotoRun_(code, sessionId, p) {
  p = p || {};
  var F = frqSessionFor_(code, sessionId), s = F.s;
  var q = F.qs.filter(function (x) { return x.qid === String(p.qid || ''); })[0];
  if (!q) throw new Error('SESSION: This question does not take photos.');
  var pid = String(p.photo_id || '');
  if (!/^[A-Za-z0-9_-]{6,48}$/.test(pid)) throw new Error('SESSION: This photo could not be read. Take it again.');
  var data = String(p.data || '').replace(/^data:[^,]*,/, '');
  if (!data || data.length > FRQ_MAX_B64) throw new Error('SESSION: This photo is too large. Take it again.');
  var mime = /^image\/(jpeg|png|webp)$/.test(String(p.mime)) ? String(p.mime) : 'image/jpeg';
  if (!ss_().getSheetByName(FRQ_PHOTO_TAB)) ensureFrqTabs_();
  var have = frqPhotoRows_(sessionId, true).filter(function (r) { return String(r.photo_id) === pid; })[0];
  if (have) return { ok: true, dup: true, photo: { photo_id: pid, qid: String(have.qid), ord: Number(have.ord) || 0, status: String(have.status || 'active') } };
  if (!frqCanEdit_(s)) return { ok: false, locked: true, msg: 'Your teacher has started scoring. Photos can no longer be changed.' };
  if (frqPhotoRows_(sessionId).filter(function (r) { return String(r.qid) === q.qid; }).length >= FRQ_MAX_PHOTOS) return { ok: false, msg: 'Up to ' + FRQ_MAX_PHOTOS + ' photos per question.' };
  var bytes = Utilities.base64Decode(data), lock = LockService.getScriptLock(), folder, file;
  var n = q.qid + '_' + pid + (mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg');
  try {
    lock.waitLock(20000);
    try { folder = frqAttemptFolder_(s); } finally { releaseLock_(lock); }    // one folder per attempt (no twin from two uploads)
    file = withRetry_(function () { return folder.createFile(Utilities.newBlob(bytes, mime, n)); }, 'drive upload');
  } catch (e) {                                                             // Drive write not allowed yet (new scope not granted) →
    if (/permission|authori[sz]/i.test(String(e && e.message))) {           // the page keeps the photos and lets the student submit
      console.error('FRQ upload: Drive write not allowed — ' + e.message);
      return { ok: false, nodrive: true, msg: 'Photo upload is not switched on yet. Your photos are kept on this device.' };
    }
    throw e;
  }
  lock.waitLock(20000);
  try {
    memoDrop_(FRQ_PHOTO_TAB);
    var rows = frqPhotoRows_(sessionId, true), dup = rows.filter(function (r) { return String(r.photo_id) === pid; })[0];
    if (dup) return { ok: true, dup: true, photo: { photo_id: pid, qid: String(dup.qid), ord: Number(dup.ord) || 0, status: String(dup.status || 'active') } };
    var ord = rows.filter(function (r) { return String(r.qid) === q.qid; }).reduce(function (m, r) { return Math.max(m, Number(r.ord) || 0); }, 0) + 1;
    if (Number(p.ord) > 0) ord = Number(p.ord);                       // a retake goes where the old page was (the page sends the place)
    appendObjects_(FRQ_PHOTO_TAB, [{ session_id: String(s.session_id), student_code: normCode_(s.student_code), form_id: String(s.form_id), qid: q.qid,
      photo_id: txt_(pid), file_id: txt_(file.getId()), ord: ord, status: 'active', uploaded_at: nowIso_(), bytes: bytes.length }]);
    try { SpreadsheetApp.flush(); } catch (e) {}
    return { ok: true, photo: { photo_id: pid, qid: q.qid, ord: ord, status: 'active' } };
  } finally { releaseLock_(lock); }
}
/** The photos of one attempt (ids + order; pictures come one by one with frqPhoto). */
function frqPhotos(code, sessionId) { return memo_(function () {
  var F = frqSessionFor_(code, sessionId);
  return { ok: true, can_edit: frqCanEdit_(F.s),
           questions: F.qs.map(function (q, i) { return { qid: q.qid, code: 'FRQ ' + frqNo_(q, i), no: frqNo_(q, i) }; }),
           photos: frqPhotoRows_(sessionId).filter(function (r) { return F.qs.some(function (q) { return q.qid === String(r.qid); }); })
             .map(function (r) { return { photo_id: String(r.photo_id), qid: String(r.qid), ord: Number(r.ord) || 0 }; }) };
}); }
function frqPhoto(code, sessionId, photoId) { return memo_(function () {
  requireSession_(code, sessionId);
  var r = frqPhotoRows_(sessionId, true).filter(function (x) { return String(x.photo_id) === String(photoId); })[0];
  if (!r) throw new Error('SESSION: Photo not found.');
  return { ok: true, photo_id: String(r.photo_id), data: photoData_(r.file_id) };
}); }
/** Order / remove the photos of one question: spec = {qid, order: [photo_id …] (the page's order), remove: [photo_id …]}.
 *  A removed photo keeps its Drive file and row (status = removed). */
function frqPhotoEdit(code, sessionId, spec) { return memo_(function () {
  spec = spec || {};
  var F = frqSessionFor_(code, sessionId), qid = String(spec.qid || '');
  if (!F.qs.some(function (q) { return q.qid === qid; })) throw new Error('SESSION: This question does not take photos.');
  if (!frqCanEdit_(F.s)) return { ok: false, locked: true, msg: 'Your teacher has started scoring. Photos can no longer be changed.' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var rows = frqPhotoRows_(sessionId, true).filter(function (r) { return String(r.qid) === qid; });
    var rm = (spec.remove || []).map(String), order = (spec.order || []).map(String).filter(function (x) { return rm.indexOf(x) < 0; });
    rows.forEach(function (r) {
      var id = String(r.photo_id), f = {};
      if (rm.indexOf(id) >= 0 && String(r.status) !== 'removed') f.status = 'removed';
      var k = order.indexOf(id); if (k >= 0 && Number(r.ord) !== k + 1) f.ord = k + 1;
      if (Object.keys(f).length) updateRow_(FRQ_PHOTO_TAB, r._row, f);
    });
    try { SpreadsheetApp.flush(); } catch (e) {}
  } finally { releaseLock_(lock); }
  return { ok: true, photos: frqPhotoRows_(sessionId).filter(function (r) { return String(r.qid) === qid; }).map(function (r) { return { photo_id: String(r.photo_id), qid: qid, ord: Number(r.ord) || 0 }; }) };
}); }

/* ---------------- teacher calls ---------------- */
function teacherFrqPhoto(code, sessionId, photoId) { return memo_(function () {
  requireTeacher_(code);
  var r = frqPhotoRows_(sessionId, true).filter(function (x) { return String(x.photo_id) === String(photoId); })[0];
  if (!r) throw new Error('SESSION: Photo not found.');
  return { ok: true, photo_id: String(r.photo_id), data: photoData_(r.file_id) };
}); }
/** Points per part (0 … max from the scoring guidelines, whole numbers; '' = not scored yet) + a note per part.
 *  spec = {qid, by, parts: [{part, points, note}]}. Saved, editable; Sessions gets frq_points / ap_composite / ap_score. */
function teacherFrqScore(code, sessionId, spec) { return memo_(function () {
  spec = spec || {};
  var s = teacherSession_(code, sessionId), fd = formData_(String(s.form_id)), prof = profileOf_(s);
  var q = frqQs_(fd, s, prof).filter(function (x) { return x.qid === String(spec.qid || ''); })[0];
  if (!q) throw new Error('SESSION: Question not found.');
  var by = String(spec.by || '').trim().slice(0, 40) || 'Teacher', bad = [];
  var want = (spec.parts || []).map(function (x) {
    var def = (q.frq_parts || []).filter(function (d) { return String(d.label) === String(x.part); })[0];
    if (!def) { bad.push(String(x.part)); return null; }
    var v = x.points === '' || x.points === null || x.points === undefined ? '' : Number(x.points);
    if (v !== '' && (isNaN(v) || v < 0 || v > Number(def.max_points) || Math.round(v) !== v)) { bad.push('(' + def.label + ') 0–' + def.max_points); return null; }
    return { part: String(def.label), points: v, max: Number(def.max_points), note: String(x.note || '').slice(0, 1000) };
  }).filter(Boolean);
  if (bad.length) return { ok: false, msg: 'Points must be whole numbers: ' + bad.join(', ') + '.' };
  if (!ss_().getSheetByName(FRQ_SCORE_TAB)) ensureFrqTabs_();
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var rows = frqScoreRows_(sessionId).filter(function (r) { return String(r.qid) === q.qid; }), add = [], now = nowIso_();
    want.forEach(function (w) {
      var r = rows.filter(function (x) { return String(x.part) === w.part; })[0];
      var f = { points: w.points, max_points: w.max, note: txt_(w.note), scored_by: txt_(by), scored_at: now };
      if (r) {
        if (String(r.points) === String(w.points) && String(r.note || '') === w.note) return;   // unchanged → keep who / when
        updateRow_(FRQ_SCORE_TAB, r._row, f);
      } else add.push(Object.assign({ session_id: String(s.session_id), student_code: normCode_(s.student_code), form_id: String(s.form_id), qid: q.qid, part: txt_(w.part) }, f));
    });
    appendObjects_(FRQ_SCORE_TAB, add);
    var res = apResult_(s, responsesOf_(sessionId), prof, true);
    if (res) {
      ensureCols_('Sessions', FRQ_SESSION_COLS);
      updateRow_('Sessions', s._row, { frq_points: res.frq_points, ap_composite: res.composite === undefined ? '' : res.composite,
        ap_score: res.score === null || res.score === undefined ? '' : res.score, frq_scored_by: txt_(by), frq_scored_at: now });
    }
    try { SpreadsheetApp.flush(); } catch (e) {}
    return { ok: true, ap: res };
  } finally { releaseLock_(lock); }
}); }
/** The student sees the scoring guideline text only after this switch (per attempt). */
function teacherFrqRelease(code, sessionId, on) { return memo_(function () {
  var s = teacherSession_(code, sessionId);
  ensureCols_('Sessions', FRQ_SESSION_COLS);
  updateRow_('Sessions', s._row, { frq_release: on ? 'Yes' : 'No' });
  return { ok: true, released: !!on };
}); }
/** Append-only: missing columns at the end of a tab's header row (same rule as addMissingColumns_). */
function ensureCols_(tab, cols) {
  var have = headers_(tab), miss = cols.filter(function (c) { return have.indexOf(c) < 0; });
  if (!miss.length) return;
  var sh = sheet_(tab), last = 0; have.forEach(function (h, i) { if (h !== '') last = i + 1; });
  ensureGrid_(sh, 1, last + miss.length);
  sh.getRange(1, last + 1, 1, miss.length).setValues([miss]);
  memoDrop_(tab);
}

/** My Tests card extras (#64): key status label, unit test, subject. */
function apCardInfo_(f, fe) {
  var ap = fe && fe.profile && fe.profile.ap; if (!ap) return;
  f.key_status = ap.key_status || 'official'; f.unit_test = !!ap.unit_test; f.subject = ap.subject || f.exam;
  if (ap.format_note) f.format_note = ap.format_note;                  // #74 N4 older exam format
}
/** Teacher lists: 'todo' = an AP attempt with free response not scored yet, 'done' = scored, null = no free response. */
function frqTodo_(s) {
  var e = regEntry_(String(s.form_id)), p = e && e.profile; if (!p || !p.ap) return null;
  var sp = scopedProfile_(p, scopeOf_(s));
  if (!sp.parts.some(function (x) { return x.kind === 'frq'; })) return null;
  return s.frq_scored_at ? 'done' : 'todo';
}

/** Run ONCE from the Apps Script editor after v1.20 is pushed (Minh): Google asks for the new Drive permission (photos of the
 *  free-response answers) → Allow. Makes / finds the private folder "Test Zone - FRQ Photos" and shows where it is. */
function allowPhotoUpload() {
  var f = frqRootFolder_(), url = '';
  try { url = f.getUrl(); } catch (e) {}
  console.log('Photo upload is on. Private folder: ' + f.getName() + ' ' + url);  // the link only in the editor's log
  try { SpreadsheetApp.getUi().alert('Photo upload is on. Private folder in your Drive: ' + f.getName()); } catch (e) {}
  return 'Photo upload is on.';
}
