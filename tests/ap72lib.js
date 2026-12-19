// #72 shared driver: an AP form end to end through the REAL student screen (local harness), with a render check on every
// question: 0 MathJax errors / raw TeX, 0 broken images, no sideways overflow outside a scroll box, choices = data, graph
// choices (letter left of the graph, top-aligned, rendered size), number box + "Question X of N", calculator button only in
// calculator parts. Used by ap72_test.js (made-up forms, CI) and ap72_real.js (the 42 real forms, local only).
const H = require('./h'); const { sleep } = H;

/** Render facts of the question on screen. */
async function qMetrics(page) {
  return page.evaluate(() => {
    const b = document.querySelector('#qwrap .q.on'); if (!b) return null;
    const vw = window.innerWidth;
    const scrollBox = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(cs.overflowX) && p.getBoundingClientRect().right <= vw + 1) return true; } return false; };
    const over = [];
    b.querySelectorAll('*').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right > vw + 1 && !scrollBox(e)) over.push(e.tagName.toLowerCase() + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(' ')[0] + ' ' + Math.round(r.right)); });
    const txt = [...b.querySelectorAll('.stem, .ctext, .frq-pt, .frq-guide, .q-text-pass, .q-text')].map(x => { const c = x.cloneNode(true); c.querySelectorAll('mjx-container, script').forEach(m => m.remove()); return c.textContent; }).join(' ');
    const raw = /\\\(|\\\)|\\\[|\\\]|\\frac|\\dfrac/.test(txt);
    const imgs = [...b.querySelectorAll('img')];
    const broken = imgs.filter(i => i.complete && (!i.naturalWidth || !i.src)).map(i => (i.alt || '').slice(0, 40));
    const imgCh = [...b.querySelectorAll('.ch.img-ch')].map(c => { const l = c.querySelector('.ltr').getBoundingClientRect(), im = c.querySelector('img').getBoundingClientRect();
      return { L: c.querySelector('.ltr').textContent, w: Math.round(im.width), h: Math.round(im.height), left: l.right <= im.left + 1, top: Math.abs(l.top - im.top) <= 16 }; });
    const calcBtn = document.querySelector('#tool-calc'), pass = b.querySelector('.q-text-pass');
    return { qid: b.getAttribute('data-qid'), num: (b.querySelector('.q-num') || {}).textContent, nav: document.querySelector('#nav-label').textContent,
      mjErr: b.querySelectorAll('mjx-merror, [data-mjx-error]').length, raw, broken, over: over.slice(0, 4), nOver: over.length,
      choices: b.querySelectorAll('.ch-row').length, imgCh, calc: !!(calcBtn && !calcBtn.classList.contains('hidden') && calcBtn.offsetParent),
      split: b.classList.contains('split'), passage: pass ? pass.textContent.length : 0, passLines: pass ? pass.querySelectorAll('span[style*="absolute"]').length : 0,
      serif: getComputedStyle(b.querySelector('.stem') || b).fontFamily, frqParts: b.querySelectorAll('.frq-p').length, docOver: document.documentElement.scrollWidth > vw + 1,
      typed: (() => { const t = b.querySelector('.essay-in'); return t ? { spell: t.getAttribute('spellcheck'), ac: t.getAttribute('autocorrect'), cap: t.getAttribute('autocapitalize'), w: Math.round(t.getBoundingClientRect().width), h: Math.round(t.getBoundingClientRect().height) } : null; })(),
      paper: !!b.querySelector('.frq-paper:not([hidden])'), paperText: (b.querySelector('.frq-paper:not([hidden])') || {}).textContent || '' };
  });
}

/** Click through the screens between parts (transition / break / directions) until a part's first question shows. */
async function toQuestion(page, info) {
  const vis = sel => { const e = document.querySelector(sel); return !!(e && e.offsetParent && !e.disabled); };
  for (let k = 0; k < 10; k++) {
    const st = await (await page.waitForFunction(() => {
      const v = s => { const e = document.querySelector(s); return !!(e && e.offsetParent && !e.disabled); };
      return v('#v-question.on .q.on') ? 'q' : v('#v-upload.on .up-q') ? 'upload' : v('#btn-begin') ? 'begin' : v('#btn-resume') ? 'resume' : v('#btn-cont') ? 'cont' : document.querySelector('#scr-result.on') ? 'result' : false;
    }, null, { timeout: 60000 })).jsonValue();
    if (st === 'q' || st === 'upload' || st === 'result') { if (st === 'q') await H.waitMath(page); return st; }
    if (st === 'begin') {
      if (info) info.push(await page.evaluate(() => ({ title: document.querySelector('#tb-title').textContent, text: document.querySelector('#v-directions').innerText, fmt: (document.querySelector('#v-directions .fmt-note') || {}).textContent || '' })));
      const t0 = Date.now(); await page.click('#btn-begin'); await page.waitForSelector('#v-question.on .q.on', { timeout: 60000 }); await H.waitMath(page);
      if (info && info.length) info[info.length - 1].ms = Date.now() - t0;     // Begin → the part's questions built + typeset
      return 'q';
    }
    await page.click(st === 'resume' ? '#btn-resume' : '#btn-cont'); await sleep(200);
  }
  return '?';
}

/** One whole attempt as a student. answer(q) → letter or null. Returns per-question metrics, directions texts, session id. */
async function runStudent(page, E, G, code, formId, opts = {}) {
  const raw = G.ctx.formDataRaw_(formId), byId = {}; raw.questions.forEach(q => { byId[q.qid] = q; });
  await H.login(page, E.url, code);
  await page.waitForSelector('#scr-home.on .form-card');
  const sel = '#home-list .form-card[data-form="' + formId + '"]' + (opts.assigned ? '.assigned' : ':not(.assigned)');
  await page.waitForSelector(sel);
  const btn = await page.$(sel + ' .actions .btn-blue');
  const cardTitle = await btn.evaluate(b => b.closest('.form-card').querySelector('h2').textContent);
  const cardFmt = await btn.evaluate(b => (b.closest('.form-card').querySelector('.fc-fmt') || {}).textContent || '');   // #74 N4
  await btn.click();
  const out = { qs: [], dirs: [], cardTitle, cardFmt };
  for (;;) {
    const where = await toQuestion(page, out.dirs);
    if (where !== 'q') { out.end = where; break; }
    // every question of this part
    for (let guard = 0; guard < 200; guard++) {
      await page.waitForSelector('#v-question.on .q.on');
      if (opts.slow) await sleep(opts.slow);
      const m = await qMetrics(page); m.part = await page.evaluate(() => window.TZ.st.current_part);
      const q = byId[m.qid]; m.dataChoices = (q.choices || []).length; m.type = q.type || 'mcq';
      out.qs.push(m);
      if (!out.sid) out.sid = await page.evaluate(() => window.TZ.st.session_id);
      if (m.type === 'frq' && m.typed) { const t = opts.essay ? opts.essay(q) : 'Made-up essay for ' + q.qid + '. ' + 'The writer builds a line of reasoning. '.repeat(20); if (t) { await page.fill('#qwrap .q.on .essay-in', t); m.words = await page.textContent('#qwrap .q.on .essay-wc'); } }   // #74 typed essay
      if (opts.onQuestion) await opts.onQuestion(page, m, q);
      if (m.type !== 'frq') { const L = opts.answer ? opts.answer(q) : q.key; if (L) await page.click('#qwrap .q.on .ch-row[data-l="' + (Array.isArray(L) ? L[0] : L) + '"] .ch'); }
      await page.click('#btn-next');
      await page.waitForSelector('#v-question.on .q.on, #v-review.on');
      if (await page.isVisible('#v-review')) break;
    }
    await page.click('#btn-next'); await page.waitForSelector('#modal-root.on'); await page.click('#modal-root .btns button:last-child');
  }
  return out;
}

/** "Upload your answers": one made-up photo per FRQ, wait until uploaded, Submit; returns the session id. */
async function uploadAndSubmit(page, photo) {
  if (await page.isVisible('#scr-result.on')) return { sid: await page.evaluate(() => window.TZ.lastSid || null), labels: [], none: true };   // #74 typed essays only: submitted, no photos
  const n = await page.$$eval('#v-upload .up-q', a => a.length);
  const labels = await page.$$eval('#v-upload .up-q h2 span:first-child', a => a.map(x => x.textContent));
  const ins = await page.$$('#v-upload .up-files input');
  for (let i = 0; i < n; i++) await ins[i].setInputFiles([{ name: 'p' + i + '.png', mimeType: 'image/png', buffer: photo }]);
  await page.waitForFunction(k => document.querySelectorAll('#v-upload .up-ok').length >= k, n, { timeout: 60000 });
  const sid = await page.evaluate(() => window.TZ.st.session_id);
  await page.click('#up-submit');
  await page.waitForSelector('#scr-result.on', { timeout: 60000 }).catch(async () => { const m = await page.$('#modal-root.on'); if (m) { await page.click('#modal-root .btns button:last-child'); await page.waitForSelector('#scr-result.on', { timeout: 60000 }); } });
  return { sid, labels };
}

/** A made-up "handwritten page" PNG (no exam text). */
async function photoPng(E) {
  const { page, ctx } = await E.newPage();
  const b64 = await page.evaluate(() => { const cv = document.createElement('canvas'); cv.width = 600; cv.height = 800; const g = cv.getContext('2d'); g.fillStyle = '#fdfcf7'; g.fillRect(0, 0, 600, 800);
    g.fillStyle = '#1b2a6b'; g.font = 'italic 30px Georgia'; ['made-up work', '(a) 2 + 3 = 5', '(b) x = 4'].forEach((t, i) => g.fillText(t, 40, 80 + i * 70)); return cv.toDataURL('image/png').split(',')[1]; });
  await ctx.close();
  return Buffer.from(b64, 'base64');
}

/** Teacher scores every FRQ part with full marks (or 0) → teacherResult. */
function scoreAll(G, T, sid, formId, full) {
  const raw = G.ctx.formDataRaw_(formId);
  raw.questions.filter(q => q.type === 'frq').forEach(q => {
    const r = G.call('teacherFrqScore', [T, sid, { qid: q.qid, by: 'Harness', parts: q.frq_parts.map(p => ({ part: p.label, points: full ? p.max_points : 0, note: '' })) }]);
    if (!r.ok) throw new Error('teacherFrqScore ' + q.qid + ': ' + r.msg);
  });
  return G.call('teacherResult', [T, sid]);
}

/** Server-only attempt: every MCQ wrong (or right), FRQ parts timed out (paper) → submit. */
function playServer(G, code, formId, right) {
  const C = G.ctx, raw = C.formDataRaw_(formId), keys = {}; raw.questions.forEach(q => { keys[q.qid] = q.key; });
  const tt = G.call('getTest', [code, formId, { fresh: true }]), sid = tt.session.session_id, seq = tt.profile.parts.map(p => p.part), now = Date.now();
  const st = { seq_parts: seq, current_part: seq[seq.length - 1], phase: 'submitting', part_starts: {}, ended: {}, parts: {}, uploaded: true }, events = [];
  seq.forEach((p, i) => {
    st.part_starts[p] = now - (seq.length - i) * 6 * 60000; st.ended[p] = tt.profile.parts[i].kind === 'frq' ? 'timeout' : 'submit'; st.parts[p] = { ans: {}, elim: {}, mark: {} };
    let tm = 1000;
    tt.questions.filter(q => q.part === p).forEach(q => {
      events.push({ part: p, t_ms: tm, qid: q.qid, type: 'q_enter', value: null });
      if (q.type !== 'frq') {
        const k = Array.isArray(keys[q.qid]) ? keys[q.qid] : [keys[q.qid]], labels = q.choices.map(c => c.label);
        const v = right ? k[0] : labels.find(l => k.indexOf(l) < 0);
        events.push({ part: p, t_ms: tm + 29000, qid: q.qid, type: 'select', value: v }); st.parts[p].ans[q.qid] = v;
      }
      events.push({ part: p, t_ms: tm + 30000, qid: q.qid, type: 'q_leave', value: null }); tm += 30000;
    });
    events.push({ part: p, t_ms: tm, qid: '', type: 'part_end', value: st.ended[p] });
  });
  const r = G.call('submit', [code, sid, { state: st, events, ev_from: 0, copy: tt.copy }]);
  return { sid, r, tt };
}

module.exports = { qMetrics, toQuestion, runStudent, uploadAndSubmit, photoPng, scoreAll, playServer };
