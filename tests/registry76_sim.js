// #76 LOCAL ONLY (needs the real handoff JSONs, never in CI): the deploy update + students, with the PRODUCTION code path:
//   registry = src/Forms_Registry.gs · forms = <form_id>.json files in a fake Drive folder, read through driveFormIndex_ / driveFormData_
//   Forms tab = the real header + the 22 rows of the real "Test Zone – Data" Sheet (read 2026-12-19; it is still on the old layout).
//   TZ_HANDOFF=<project>/_handoff/forms_ap [TZ_REPORT=<path of registry_check.md>] node registry76_sim.js
const fs = require('fs'), path = require('path');
const { createGas } = require('./gas');
const { initialTabs } = require('./server');
const { APP, WORK } = require('./paths');
const HANDOFF = process.env.TZ_HANDOFF;
if (!HANDOFF) { console.log('set TZ_HANDOFF=<project>/_handoff/forms_ap'); process.exit(2); }
let F = 0, P = 0; const md = [];
const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); md.push('- ✅ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); md.push('- ❌ **FAIL:** ' + m); } };
const say = s => { console.log(s); md.push(s); };

// ---- the real Forms tab, as read from the Sheet (old layout: 8 columns, old SAT ids, no data_file_id column)
const SRC_SAT = 'Đề dự đoán bên thứ ba (không phải College Board) · Sample Test: ';
const REAL_FORMS = [['form_id', 'exam', 'part', 'part_title', 'n_questions', 'time_limit_min', 'calculator', 'source'],
  ['APCAB-2012', 'AP Calculus AB', 'A', 'Section I, Part A', '28', '55', 'No', 'AP Calculus AB Practice Exam 2012 (College Board), MCQ q1–28, key p66 of SOL'],
  ['APCAB-2012', 'AP Calculus AB', 'B', 'Section I, Part B', '17', '50', 'Yes', 'AP Calculus AB Practice Exam 2012 (College Board), MCQ q76–92, key p66 of SOL']];
[['SAT-2026-08-I2', '2026 08 ver 1'], ['SAT-2026-09-USA', '2026 09 ver 1 (KEY)'], ['SAT-2026-09-I2', '2026 09 ver 2'], ['SAT-2026-10-A', '2026 10 ver 1 (KEY)'], ['SAT-2026-11-A', '2026 11 ver 1 (KEY)']]
  .forEach(([id, s]) => [['RW1', 'Section 1, Module 1: Reading and Writing', 27, 32, 'No'], ['RW2', 'Section 1, Module 2: Reading and Writing', 27, 32, 'No'],
    ['M1', 'Section 2, Module 1: Math', 22, 35, 'Yes'], ['M2', 'Section 2, Module 2: Math', 22, 35, 'Yes']]
    .forEach(([p, t, n, m, c]) => REAL_FORMS.push([id, 'SAT', p, t, String(n), String(m), c, SRC_SAT + s])));

const FOLDER = /FORM_FILES_FOLDER_ID = '([^']+)'/.exec(fs.readFileSync(path.join(APP, 'Code.gs'), 'utf8'))[1];
const REG = path.join(WORK, 'r76_reg'); fs.rmSync(REG, { recursive: true, force: true }); fs.mkdirSync(REG, { recursive: true });
fs.copyFileSync(path.join(APP, 'Forms_Registry.gs'), path.join(REG, 'Forms_Registry.gs'));   // the production registry, untouched

const handoff = {};                                            // form_id → handoff JSON path
(function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/^[A-Z]+-[A-Za-z0-9]+\.json$/.test(e.name)) handoff[e.name.replace(/\.json$/, '')] = f; }); })(HANDOFF);
const ALL = Object.keys(handoff).sort();
const NEW41 = ALL.filter(i => i !== 'APCAB-2012');

function driveDir(name, cab) {                                  // cab: 'none' | 'old' | 'new'
  const d = path.join(WORK, 'r76_drive_' + name); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
  NEW41.forEach(i => fs.copyFileSync(handoff[i], path.join(d, i + '.json')));
  fs.writeFileSync(path.join(d, 'notes.txt'), 'not a form');
  if (cab === 'new') fs.copyFileSync(handoff['APCAB-2012'], path.join(d, 'APCAB-2012.json'));
  if (cab === 'old') {                                          // stand-in for the file on Drive today: the 45 MCQ only, no FRQ
    const o = JSON.parse(fs.readFileSync(handoff['APCAB-2012'], 'utf8'));
    o.questions = o.questions.filter(q => q.part === 'A' || q.part === 'B'); o.profile.parts = o.profile.parts.filter(p => p.part === 'A' || p.part === 'B');
    fs.writeFileSync(path.join(d, 'APCAB-2012.json'), JSON.stringify(o));
  }
  return d;
}
function newGas(drive) {
  const tabs = initialTabs();
  tabs.Forms = REAL_FORMS.map(r => r.slice());
  tabs.Students = [['student_code', 'name', 'track', 'active', 'note'], ['AP01', 'AP Student', 'AP', 'Yes', '']];
  const G = createGas(APP, REG, tabs, { driveDir: drive, folderId: FOLDER });
  G.ctx.console = { log() {}, warn() {}, error() {}, info() {} };
  return G;
}
const fresh = G => { G.ctx._driveIdx = null; G.ctx._formCache = {}; G.ctx._formReg = null; G.ctx._rawCache = {}; G.cache.clear(); };
const key = r => r.form_id + '|' + r.part;
const rowsOf = G => G.table('Forms');

function runUpdate(G) {
  const before = new Set(rowsOf(G).map(key));
  const r = G.ctx.doGet({ parameter: { update: '1' } }).getContent();
  const after = rowsOf(G);
  return { msg: r, added: after.filter(x => x.exam !== 'SAT' && !before.has(key(x))), all: after };   // SAT rows are renamed in place (old id → new id), not added
}
const byForm = rows => { const o = {}; rows.forEach(r => (o[r.form_id] = o[r.form_id] || []).push(r)); return o; };
const lastLog = G => (G.table('Settings').find(s => s.key === 'code_version') || {}).meaning || '';

// =============== S1: deploy while APCAB-2012.json is NOT on Drive ===============
say('# #76 registry check — deploy update simulated with the production code path\n');
say('Registry = `src/Forms_Registry.gs` (47 forms). Drive folder = fake, holding the handoff JSONs. Forms tab = the real header + the 22 real rows (read from the live Sheet on 2026-12-19; the Sheet is still on the old layout: 8 columns, old SAT ids, no `data_file_id` column).\n');
say('## S1 — deploy when APCAB-2012.json is not on Drive (41 other forms uploaded)');
let G = newGas(driveDir('s1', 'none'));
check(G.ctx.formRegistry_ && Object.keys(G.ctx.formRegistry_()).length === 47, 'registry in the running code: 47 forms');
let u = runUpdate(G);
check(/^Test Zone update: done · /.test(u.msg), 'update ran: ' + u.msg.split(' · ')[0]);
let rows = byForm(u.added);
const addedForms = Object.keys(rows).sort();
check(JSON.stringify(addedForms) === JSON.stringify(NEW41), 'rows added for exactly the 41 new AP forms (' + addedForms.length + ' forms, ' + u.added.length + ' rows)');
check(!rows['APCAB-2012'], 'APCAB-2012: NO new rows (its file is not on Drive → the update skips it; FA/FB rows appear only on an update run after its file is there)');
const hexp = {}; ALL.forEach(i => { hexp[i] = JSON.parse(fs.readFileSync(handoff[i], 'utf8')); });
let bad = [];
NEW41.forEach(i => {
  const prof = hexp[i].profile, got = rows[i] || [];
  if (got.length !== prof.parts.length) return bad.push(i + ': ' + got.length + ' rows');
  prof.parts.forEach((p, k) => {
    const r = got[k], live = hexp[i].questions.filter(q => !q.retired && q.part === p.part).length;
    if (r.part !== p.part || Number(r.n_questions) !== live || Number(r.time_limit_min) !== Math.round(p.time_limit_sec / 60) || r.calculator !== (p.calculator ? 'Yes' : 'No') || r.data_file_id !== 'DRV_' + i + '.json') bad.push(i + ' ' + p.part);
  });
});
check(!bad.length, 'each new row: part, n_questions (live items), minutes, calculator, data_file_id = the form\'s Drive file' + (bad.length ? ' — ' + bad.slice(0, 5) : ''));
const csv = fs.readFileSync(path.join(HANDOFF, 'ALL_forms_rows.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(x => x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
const csvBad = []; csv.forEach(c => { if (c[0] === 'APCAB-2012') return; const r = u.added.find(x => x.form_id === c[0] && x.part === c[2]); if (!r || String(r.n_questions) !== c[4] || String(r.time_limit_min) !== c[5] || r.calculator.toLowerCase() !== c[6].trim()) csvBad.push(c[0] + ' ' + c[2]); });
check(!csvBad.length && csv.filter(c => c[0] !== 'APCAB-2012').length === u.added.length, 'the added rows = the handoff ALL_forms_rows.csv rows (n, minutes, calculator) for these 41 forms' + (csvBad.length ? ' — ' + csvBad.slice(0, 5) : ''));
const sat = u.all.filter(r => r.exam === 'SAT');
check(sat.length === 20 && sat.every(r => /^SAT-2026-(08|09A|09B|10|11)$/.test(r.form_id) && r.data_file_id === ''), 'SAT: 20 rows renamed to the new ids, no data_file_id yet (SAT files are not in this fake folder)');
check(u.all.filter(r => r.form_id === 'APCAB-2012').length === 2, 'APCAB-2012 keeps its 2 rows (A, B)');
const colHead = G.sheets.Forms.rows[0].map(String);
check(colHead.includes('data_file_id'), 'Forms header got the new column data_file_id');
// students
fresh(G);
let lf = G.call('listForms', ['AP01']).forms;
const cardOf = id => lf.find(f => f.form_id === id);
check(NEW41.every(i => cardOf(i) && cardOf(i).available), 'student home: all 41 new forms have a card, available');
check(cardOf('APCAB-2012') && cardOf('APCAB-2012').available === false, 'APCAB-2012 card: listed but not available ("Coming soon") until its file is on Drive');

// =============== S2: today's file still there (45 MCQ, no FRQ) when the update runs ===============
say('\n## S2 — deploy while the OLD APCAB-2012.json (MCQ only) is still on Drive, before Brain uploads the new one');
G = newGas(driveDir('s2', 'old'));
u = runUpdate(G); rows = byForm(u.added);
check(Object.keys(rows).length === 42 && u.added.length === NEW41.reduce((s, i) => s + hexp[i].profile.parts.length, 0) + 2, 'rows added: 41 forms + the 2 new FRQ parts of APCAB-2012 (' + u.added.length + ' rows)');
check((rows['APCAB-2012'] || []).map(r => r.part + ':' + r.n_questions + ':' + r.time_limit_min + ':' + r.calculator).join() === 'FA:2:30:Yes,FB:4:60:No', 'APCAB-2012 new rows: FA 2 q · 30 min · calculator, FB 4 q · 60 min · no calculator');
check(u.all.filter(r => r.form_id === 'APCAB-2012' && /^[AB]$/.test(r.part)).every(r => r.data_file_id === 'DRV_APCAB-2012.json'), 'APCAB-2012 rows A and B: data_file_id filled with the file on Drive');
check(rows['APCAB-2012'].every(r => r.data_file_id === 'DRV_APCAB-2012.json'), 'APCAB-2012 FA / FB rows carry the same data_file_id');
const A = u.all.filter(r => r.form_id === 'APCAB-2012' && /^[AB]$/.test(r.part));
check(A.map(r => r.time_limit_min + '/' + r.calculator).join() === '55/No,50/Yes', 'APCAB-2012 A / B rows keep their typed minutes + calculator (55 / No, 50 / Yes)');
fresh(G);
let t2 = null, e2 = '';
try { t2 = G.call('getTest', ['AP01', 'APCAB-2012', {}]); } catch (e) { e2 = e.message; }
say('- ℹ️ Window between deploy and Brain\'s upload: a student who opens APCAB-2012 gets ' + (t2 ? 'profile with parts ' + t2.profile.parts.map(p => p.part).join('/') + ' but questions only in parts ' + [...new Set(t2.questions.map(q => q.part))].join('/') + ' (' + t2.questions.length + ' items)' : 'an error: ' + e2) + '.');

// =============== S3: the end state: Brain uploaded the new APCAB-2012.json, update run again ===============
say('\n## S3 — Brain uploads the new APCAB-2012.json (same file id, "Upload new version"), then the update is run again');
fs.copyFileSync(handoff['APCAB-2012'], path.join(WORK, 'r76_drive_s2', 'APCAB-2012.json'));
fs.utimesSync(path.join(WORK, 'r76_drive_s2', 'APCAB-2012.json'), new Date(Date.now() + 60000), new Date(Date.now() + 60000));
fresh(G);
const u3 = (() => { const before = new Set(rowsOf(G).map(key)); G.ctx.doUpdate_(); return { added: rowsOf(G).filter(x => x.exam !== 'SAT' && !before.has(key(x))), all: rowsOf(G) }; })();
check(u3.added.length === 0, 'second update run (menu "Update after new version"): nothing more to add (' + u3.added.length + ' rows) — idempotent');
check(u3.all.length === 22 + NEW41.reduce((s, i) => s + hexp[i].profile.parts.length, 0) + 2, 'Forms tab: ' + u3.all.length + ' rows = 22 existing (20 SAT + APCAB-2012 A, B) + 2 APCAB-2012 FRQ + ' + NEW41.reduce((s, i) => s + hexp[i].profile.parts.length, 0) + ' rows of the 41 new forms');
const frqRows = u3.all.filter(r => r.form_id === 'APCAB-2012').map(r => r.part).join();
check(frqRows === 'A,B,FA,FB', 'APCAB-2012 rows: ' + frqRows);

// =============== one student per form: card, start, MCQ part + FRQ part load ===============
say('\n## Student check — every AP form, production path (home card → start → MCQ part + FRQ part)');
const subjectOf = id => id.split('-')[0];
const results = [];
fresh(G);
lf = G.call('listForms', ['AP01']).forms;
ALL.forEach(id => {
  fresh(G);
  const prof = G.ctx.getFormRegistry_()[id].profile, card = lf.find(f => f.form_id === id);
  let t = null, err = '';
  try { t = G.call('getTest', ['AP01', id, { device: 'sim' }]); } catch (e) { err = e.message; }
  const mcq = prof.parts.filter(p => p.kind === 'mcq'), frq = prof.parts.filter(p => p.kind === 'frq');
  const qs = t ? t.questions : [], cnt = p => qs.filter(q => q.part === p.part).length;
  const live = hexp[id].questions.filter(q => !q.retired);
  const payload = t ? JSON.stringify(t) : '';
  const ok = !!card && card.available && !!t && JSON.stringify(t.profile.parts.map(p => p.part)) === JSON.stringify(prof.parts.map(p => p.part))
    && prof.parts.every(p => cnt(p) === live.filter(q => q.part === p.part).length && cnt(p) > 0)
    && !/"key"|key_source|"tags"|scoring_html/.test(payload)
    && frq.every(p => qs.filter(q => q.part === p.part).every(q => q.type === 'frq' && q.frq_parts && q.frq_parts.length && q.frq_parts.every(x => x.prompt_html)));
  results.push({ id, subject: subjectOf(id), card: !!card && card.available, parts: prof.parts.map(p => p.part + (p.kind === 'frq' ? '(FRQ)' : '') + ':' + cnt(p)).join(' '), ok, err });
});
const bySub = {}; results.forEach(r => (bySub[r.subject] = bySub[r.subject] || []).push(r));
Object.keys(bySub).forEach(s => check(bySub[s].every(r => r.ok), s + ': ' + bySub[s].length + ' forms — card visible, starts, every part loads with its items, FRQ prompts present, no key / scoring text in the payload' + (bySub[s].some(r => !r.ok) ? ' — FAIL: ' + bySub[s].filter(r => !r.ok).map(r => r.id + ' ' + r.err).join('; ') : '')));
check(results.length === 42 && results.every(r => r.ok), 'all 42 AP forms open as a student');
md.push('\n| form | home card | parts (items loaded) |\n|---|---|---|');
results.forEach(r => md.push('| ' + r.id + ' | ' + (r.card ? 'yes' : '**no**') + ' | ' + r.parts + ' |'));

// =============== the list for Brain ===============
const list = ['\n## Rows the deploy update adds to the Forms tab (S2: old APCAB-2012 file still on Drive; S1 = the same minus the 2 APCAB-2012 FRQ rows)\n', '| form_id | part | n | min | calc | data_file_id |', '|---|---|---|---|---|---|'];
(function () { const G2 = newGas(driveDir('list', 'old')); const uu = runUpdate(G2); uu.added.forEach(r => list.push('| ' + r.form_id + ' | ' + r.part + ' | ' + r.n_questions + ' | ' + r.time_limit_min + ' | ' + r.calculator + ' | ' + r.data_file_id + ' |')); list.splice(1, 0, '**' + uu.added.length + ' rows** (' + Object.keys(byForm(uu.added)).length + ' forms). `data_file_id` shows the fake Drive id (`DRV_<form>.json`); in production the update writes the real Drive file id.\n'); })();
md.push(...list);

say(`\n${P} passed, ${F} failed`);
const out = process.env.TZ_REPORT;
if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, md.join('\n') + '\n'); console.log('wrote ' + out); }
process.exit(F ? 1 : 0);
