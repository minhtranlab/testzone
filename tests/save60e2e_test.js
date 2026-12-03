// #60 (v1.19.1, MSB #77) never lose a save — the page: one save at a time (a save asked for meanwhile goes right after),
// numbered saves, quiet retries ("Saving…" → "Saving… (slow connection)"), a lost reply, a lost submit reply (submitted once).
process.env.DATA_DIR = process.env.DATA_DIR || require('./paths').WORK + '/gas_sat98';
const H = require('./h'); const { check, sleep } = H;
const { SAT, satSetup } = require('./sat53');
const TC = 'TEACH-60-E2E';

(async () => {
  const E = await H.setup(); const G = E.st.gas;
  satSetup(G, TC);
  G.sheets.Assignments.rows.push(['T10', SAT, 'M1', 'Yes', '']);
  const S = E.st, log = fn => S.rpcLog.filter(r => r.fn === fn);
  const sess = () => G.table('Sessions').find(s => s.student_code === 'T10' && s.form_id === SAT);
  const stateOf = () => JSON.parse(sess().state_json || '{}');
  try {
    const { page } = await E.newPage('ipad');
    await H.login(page, E.url, 'T10'); await page.waitForSelector('#hero-start'); await page.click('#hero-start'); await page.waitForSelector('#btn-begin'); await page.click('#btn-begin');
    await page.waitForSelector('#qwrap .q.on'); await sleep(800);
    const dot = () => page.textContent('#save-dot');

    console.log('[one save at a time]');
    S.fnLatency.autosave = 1200; S.maxInflight.autosave = 0;
    const n0 = log('autosave').length;
    await page.evaluate(() => { for (let i = 0; i < 6; i++) window.TZ.saveNow(); });
    await sleep(200);
    check(/^Saving…$/.test((await dot()).trim()), '"Saving…" while a save is on its way');
    await sleep(3200);
    const sv = log('autosave').slice(n0);
    const seqs = sv.map(r => JSON.parse(r.body).args[2].seq);
    check(S.maxInflight.autosave === 1 && sv.length === 2 && seqs[1] > seqs[0], '6 saves asked at once → 1 on its way + 1 right after it (never 2 at once; numbers ' + seqs.join(', ') + ')');
    check(/^Saved /.test((await dot()).trim()) && stateOf().save_seq.n === seqs[1], 'then "Saved hh:mm"; the server has save ' + seqs[1]);
    S.fnLatency.autosave = 0;

    console.log('[a failed save is tried again quietly]');
    await page.click('#qwrap .q.on .ch-row[data-l="C"] .ch'); await sleep(150);
    const qid = await page.$eval('#qwrap .q.on', q => q.getAttribute('data-qid'));
    S.fail.autosave = 2; const n1 = log('autosave').length;
    await page.evaluate(() => window.TZ.saveNow()); await sleep(400);
    check(/slow connection/.test(await dot()) && !(await page.$('.modal.on, #modal.on')), 'no answer from the server → "Saving… (slow connection)", nothing in the student\'s way');
    await sleep(1700);
    check(log('autosave').length === n1 + 2, 'tried again after 1.5 s');
    await sleep(4300);
    const tries = log('autosave').slice(n1);
    check(tries.length === 3 && tries.filter(r => r.failed).length === 2 && /^Saved /.test((await dot()).trim()) && stateOf().parts.M1.ans[qid] === 'C', 'third try (after 4 s more) saved: the answer C is on the server; "Saved hh:mm"');

    console.log('[a lost reply]');
    await page.click('#qwrap .q.on .ch-row[data-l="D"] .ch'); await sleep(150);
    S.lose.autosave = 1; const n2 = log('autosave').length;
    await page.evaluate(() => window.TZ.saveNow()); await sleep(2600);
    const lt = log('autosave').slice(n2);
    check(lt.length === 2 && lt[0].lost && JSON.parse(lt[1].res).result.ok && stateOf().parts.M1.ans[qid] === 'D', 'the save landed but its reply was lost → the page tries again (newer number) → saved, no error');
    // the same numbered save resent (e.g. the browser sends it twice) is written once
    const body = JSON.parse(lt[1].body), before = sess().last_saved_at;
    const dup = G.call('autosave', body.args);
    check(dup.ok && dup.dup && sess().last_saved_at === before, 'the same numbered save resent → "already saved", nothing written');

    console.log('[submit: a lost reply, submitted once]');
    S.lose.submit = 1;
    await page.evaluate(() => { const A = window.TZ; A.st.ended = A.st.ended || {}; });
    for (let i = 0; i < 40 && !(await page.isVisible('#v-review')); i++) { await page.click('#btn-next'); await sleep(40); }
    await page.click('#btn-next'); await page.waitForSelector('.modal .btns .btn-blue'); await page.click('.modal .btns .btn-blue');
    await sleep(800);
    check(log('submit').length >= 1 && log('submit')[0].lost && /safe on this device/.test(await page.textContent('#v-wait')), 'the submit landed but its reply was lost → "Your answers are safe on this device. Retrying automatically…"');
    await page.click('#sub-retry .btn-blue').catch(() => {});
    await page.waitForSelector('#scr-result.on', { timeout: 15000 });
    const subs = log('submit'), seqS = subs.map(r => JSON.parse(r.body).args[2].seq);
    const nResp = G.table('Responses').filter(r => r.session_id === sess().session_id).length;
    check(subs.length === 2 && seqS[0] === seqS[1] && sess().status === 'completed' && nResp === 22, 'tried again with the SAME number → the saved result; submitted once (22 answers, not 44)');
    check(stateOf().save_seq && stateOf().save_seq.submit, 'the submit number is kept with the attempt');
  } catch (e) { console.error(e); check(false, 'exception: ' + e.message); }
  await E.close();
  process.exit(H.summary() ? 1 : 0);
})();
