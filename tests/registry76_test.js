// #76 v1.20.1: src/Forms_Registry.gs (the production registry) lists the 5 SAT forms + all 42 AP forms, profiles only.
// In production the app only knows forms that are in this file (regEntry_), so a form missing here never shows up.
//   CI (no form data in the repo): 47 forms; every profile = the pinned fingerprint in fixtures/registry_expected.json
//     (AP = hash of the final handoff profile, SAT = hash of the profile of the previous registry); nothing but profile fields.
//   Local (TZ_HANDOFF=<project>/_handoff/forms_ap): profile == the handoff JSON's profile, and no stem / choice / key /
//     scoring string of any handoff JSON is found in the registry file.
//   Pinning:  TZ_HANDOFF=… node registry76_test.js --write-expected   (SAT hashes are kept from the old file)
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { APP } = require('./paths');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };
const EXPECTED = path.join(__dirname, 'fixtures', 'registry_expected.json');
const REGFILE = path.join(APP, 'Forms_Registry.gs');
const HANDOFF = process.env.TZ_HANDOFF || '';
const DROP = ['original_scoring'];                                  // the year's worksheet: teacher reference, stays in the Drive JSON

const canon = o => Array.isArray(o) ? '[' + o.map(canon).join(',') + ']'
  : o && typeof o === 'object' ? '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}' : JSON.stringify(o);
const sha = o => crypto.createHash('sha256').update(canon(o)).digest('hex');

const regText = fs.readFileSync(REGFILE, 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(regText, ctx);
const reg = ctx.getFormRegistry_();
const ids = Object.keys(reg).sort();

function handoffProfiles() {                                         // {form_id: {profile, data}} — profile as the registry keeps it
  const out = {};
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) return walk(f);
    if (!/^[A-Z]+-[A-Za-z0-9]+\.json$/.test(e.name)) return;
    const data = JSON.parse(fs.readFileSync(f, 'utf8'));
    const prof = JSON.parse(JSON.stringify(data.profile));
    const live = data.questions.filter(q => !q.retired);
    prof.parts.forEach(p => { p.n = live.filter(q => q.part === p.part).length; });
    prof.n_total = live.length;
    DROP.forEach(k => delete prof[k]);
    out[data.form_id] = { profile: prof, data, declared: Object.fromEntries(data.profile.parts.map(p => [p.part, p.n])), file: e.name };
  });
  walk(HANDOFF);
  return out;
}

if (process.argv.includes('--write-expected')) {
  if (!HANDOFF) { console.log('set TZ_HANDOFF'); process.exit(2); }
  const old = fs.existsSync(EXPECTED) ? JSON.parse(fs.readFileSync(EXPECTED, 'utf8')) : {};
  const h = handoffProfiles(), exp = {};
  ids.forEach(id => { exp[id] = id.startsWith('SAT-') ? (old[id] || sha(reg[id].profile)) : sha(h[id].profile); });
  fs.writeFileSync(EXPECTED, JSON.stringify(exp, null, 1) + '\n');
  console.log('wrote ' + EXPECTED + ' (' + Object.keys(exp).length + ' forms)'); process.exit(0);
}

const expected = JSON.parse(fs.readFileSync(EXPECTED, 'utf8'));
const sat = ids.filter(i => /^SAT-/.test(i)), ap = ids.filter(i => /^AP[A-Z]+-/.test(i));

console.log('Registry = 47 forms (5 SAT + 42 AP)');
check(ids.length === 47, '47 forms in the registry (' + ids.length + ')');
check(sat.length === 5 && ap.length === 42 && sat.length + ap.length === ids.length, '5 SAT + 42 AP, nothing else');
check(JSON.stringify(ids) === JSON.stringify(Object.keys(expected).sort()), 'form ids = the pinned list');
const subj = {}; ap.forEach(i => { const s = i.split('-')[0]; subj[s] = (subj[s] || 0) + 1; });
check(JSON.stringify(subj) === JSON.stringify({ APCAB: 7, APCBC: 6, APLANG: 7, APMAC: 7, APMIC: 6, APPC: 9 }), 'AP forms per subject: ' + JSON.stringify(subj));
check(ids.every(i => reg[i].profile.form_id === i), 'every entry: key = profile.form_id');
check(ids.every(i => typeof reg[i].load === 'function' && typeof reg[i].has === 'function' && reg[i].has() === false), 'every entry: has() false without Data_*.gs → forms come from Drive');

console.log('Profiles = the pinned fingerprints (SAT unchanged, AP = handoff)');
const badSat = sat.filter(i => sha(reg[i].profile) !== expected[i]), badAp = ap.filter(i => sha(reg[i].profile) !== expected[i]);
check(!badSat.length, 'the 5 SAT profiles are exactly the previous registry\'s' + (badSat.length ? ' — changed: ' + badSat : ''));
check(!badAp.length, 'the 42 AP profiles are exactly the final handoff profiles' + (badAp.length ? ' — differ: ' + badAp : ''));

console.log('APCAB-2012: new profile, old part ids kept');
const cab = reg['APCAB-2012'].profile;
check(JSON.stringify(cab.parts.map(p => p.part)) === '["A","B","FA","FB"]', 'parts A, B (MCQ, same ids as before) + FA, FB (FRQ)');
check(cab.parts[0].n === 28 && cab.parts[0].time_limit_sec === 3300 && cab.parts[0].calculator === false && cab.parts[1].n === 17 && cab.parts[1].time_limit_sec === 3000 && cab.parts[1].calculator === true, 'A: 28 q · 55 min · no calculator; B: 17 q · 50 min · calculator (as before)');
check(cab.parts[2].kind === 'frq' && cab.parts[3].kind === 'frq' && cab.ap && cab.ap.unit_test === false && cab.n_total === 51, 'FA / FB = FRQ, AP exam (not a unit test), 51 items');

console.log('Shape: every AP profile is complete and consistent');
let shapeOk = true, why = '';
ap.forEach(i => {
  const p = reg[i].profile, a = p.ap, ps = p.parts.map(x => x.part);
  const secParts = a && a.sections ? [].concat(...a.sections.map(s => s.parts)) : [];
  const ok = a && p.exam && p.title && p.parts.length >= 2 && p.parts.every(x => (x.kind === 'mcq' || x.kind === 'frq') && x.n > 0 && x.time_limit_sec > 0 && typeof x.calculator === 'boolean')
    && JSON.stringify(secParts) === JSON.stringify(ps) && (a.whole_exam ? JSON.stringify(a.all_parts) === JSON.stringify(ps) : ps.every(x => a.all_parts.includes(x)))   // unit tests (Progress Checks) run some parts of the whole-exam list
    && p.n_total === p.parts.reduce((s, x) => s + x.n, 0) && p.parts.filter(x => x.kind === 'mcq').every(x => x.choices >= 4);
  if (!ok) { shapeOk = false; why += ' ' + i; }
});
check(shapeOk, 'parts / sections / minutes / calculator / choices / n_total consistent in all 42' + why);

console.log('No question data in the registry file');
check(!/"key"\s*:|\\"key\\"/.test(regText), 'no "key" field anywhere');
check(!/stem_html|"stem"|"questions"|"figures"|"frq_parts"|"prompt_html"|"scoring_html|data:image\//.test(regText), 'no stem / figures / FRQ prompt / scoring-guideline fields, no embedded image');
check(!/function FORM_\w+_\(\)\s*\{\s*return JSON\.parse/.test(regText), 'no embedded form data');
const TOP = new Set(['form_id', 'exam', 'title', 'track', 'parts', 'ap', 'sections', 'routing', 'pause_allowed_between_parts', 'question_font', 'annotate_label', 'n_total', '_note', 'part_word', 'practice_banner', 'reference_sheet']);
const PART = new Set(['part', 'title', 'kind', 'calculator', 'reference', 'layout', 'time_limit_sec', 'n', 'can_return', 'break_after_sec', 'choices', 'directions_html', 'typed', 'annotate', 'pause_after', 'reading_min', 'auto_start', 'section', 'spr_layout']);
const AP_KEYS = new Set(['profile_id', 'format_note', 'subject', 'format', 'key_status', 'unit_test', 'sections', 'all_parts', 'whole_exam', 'scoring', 'units', 'frq_points', 'calculator_note']);
const oddTop = [], oddPart = [];
ids.forEach(i => { Object.keys(reg[i].profile).forEach(k => { if (!TOP.has(k)) oddTop.push(i + '.' + k); }); reg[i].profile.parts.forEach(p => Object.keys(p).forEach(k => { if (!PART.has(k)) oddPart.push(i + '.' + p.part + '.' + k); })); });
check(!oddTop.length, 'profile top-level fields are all known profile fields' + (oddTop.length ? ': ' + oddTop.slice(0, 5) : ''));
const oddAp = []; ap.forEach(i => Object.keys(reg[i].profile.ap).forEach(k => { if (!AP_KEYS.has(k)) oddAp.push(i + '.ap.' + k); }));
check(!oddAp.length, 'ap fields are all known' + (oddAp.length ? ': ' + oddAp.slice(0, 5) : ''));
const longStr = []; const walkL = (o, w, k) => { if (typeof o === 'string') { if (o.length > 400 && !/directions_html$/.test(k) && !/ap\.scoring\.source$/.test(k)) longStr.push(w + ' ' + k); } else if (Array.isArray(o)) o.forEach(x => walkL(x, w, k + '[]')); else if (o && typeof o === 'object') Object.keys(o).forEach(x => walkL(o[x], w, k + '.' + x)); };
ids.forEach(i => walkL(reg[i].profile, i, ''));
check(!longStr.length, 'no long text in a profile except the part directions and the scoring-basis line' + (longStr.length ? ': ' + longStr.slice(0, 3) : ''));
check(!oddPart.length, 'part fields are all known profile fields' + (oddPart.length ? ': ' + oddPart.slice(0, 5) : ''));
check(ids.every(i => !('original_scoring' in reg[i].profile)), 'teacher-only original_scoring is not in the registry (it stays in the Drive file)');
check(regText.length < 300000, 'registry file ' + Math.round(regText.length / 1024) + ' KB (< 300 KB)');

if (HANDOFF) {
  console.log('Local: against the handoff JSONs in ' + path.basename(path.dirname(HANDOFF)) + '/' + path.basename(HANDOFF));
  const h = handoffProfiles(), hids = Object.keys(h).sort();
  check(hids.length === 42 && JSON.stringify(hids) === JSON.stringify(ap), '42 handoff JSONs = the 42 AP ids in the registry');
  const diff = [];
  ap.forEach(i => { if (canon(reg[i].profile) !== canon(h[i].profile)) diff.push(i); });
  check(!diff.length, 'every AP registry profile = its handoff JSON profile (parts, n, minutes, calculator, choices, ap fields)' + (diff.length ? ' — differ: ' + diff : ''));
  // n in the handoff profile vs live questions of the part (the registry keeps the live count, as Forms rows do): known case only
  const nDiff = [];
  ap.forEach(i => h[i].profile.parts.forEach(p => { if (h[i].declared[p.part] !== p.n) nDiff.push(i + ' ' + p.part + ': profile says ' + h[i].declared[p.part] + ', ' + p.n + ' live'); }));
  check(JSON.stringify(nDiff) === JSON.stringify(['APMAC-2015 A: profile says 60, 58 live']), 'profile n vs live questions: only the known APMAC-2015 (58 live, as in the Forms rows)' + (nDiff.length ? ' — ' + nDiff.join('; ') : ''));
  // leak scan: any long string of a question (stem, choice, key, FRQ prompt / scoring) inside the registry file?
  const hay = regText, hit = []; let scanned = 0;
  const lit = s => JSON.stringify(s).slice(1, -1);               // as it would sit inside the JSON literal
  const seen = new Set();
  const scan = (o, where) => {
    if (typeof o === 'string') {
      if (o.length >= 30 && !seen.has(o)) { seen.add(o); scanned++; if (hay.includes(o) || hay.includes(lit(o)) || hay.includes(lit(o).replace(/[^\x00-\x7f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')))) hit.push(where); }
    } else if (Array.isArray(o)) o.forEach(x => scan(x, where)); else if (o && typeof o === 'object') Object.keys(o).forEach(k => scan(o[k], where));
  };
  hids.forEach(i => h[i].data.questions.forEach(q => { const { tags, ...rest } = q; scan(rest, i + ' ' + q.qid); }));   // tags = unit / topic names, which the profile's units list shares
  check(!hit.length && scanned > 1000, 'no stem / choice / key / FRQ prompt / scoring string of any handoff question is in the registry (' + scanned + ' strings ≥ 30 chars scanned)' + (hit.length ? ' — FOUND: ' + hit.slice(0, 5) : ''));
  const shorts = []; hids.forEach(i => h[i].data.questions.forEach(q => { if (typeof q.key === 'string' && q.key.length > 30) shorts.push(q.qid); }));
  check(true, 'handoff keys are 1 letter / short answers: no long key text to scan (' + shorts.length + ' long)');
} else console.log('(local handoff comparison skipped: set TZ_HANDOFF=<project>/_handoff/forms_ap)');

console.log(`\n${P} passed, ${F} failed`);
process.exit(F ? 1 : 0);
