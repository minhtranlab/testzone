#!/usr/bin/env python3
"""
Test Zone — build a form's data file for Apps Script.

  python3 tools/build_data.py "<project folder>/data/ap-calc-ab-2012"   # → dist/APCAB-2012.json (+ Data_*.gs, csv, Forms_Registry.gs)
  python3 tools/build_data.py tests/fixtures/mock --out tests/.work/gas  # mock form for the test harness

dist/ and tests/.work/ are git-ignored: their files hold questions + keys and must NEVER be committed (public repo).
Production: <form_id>.json is uploaded to the Drive folder "Test Zone - Form Files" (tools/upload_form.mjs) and
read by the script from Drive; copy dist/Forms_Registry.gs (profiles only, no questions/keys) to src/.

Reads  <form_dir>/questions.json (SPEC §3) + its figures, and the exam profile from
       <form_dir>/profile.json if present, else tools/profiles/<form_id>.json.
Writes <form_id>.json : {form_id, profile, questions} — the file that goes to Drive (production)
       Data_<ID>.gs   : function FORM_<ID>_() { return JSON.parse("…"); }  (profile + questions incl. keys; server-side only)
                        A function, not a global constant: Apps Script runs every file's top-level code on every call, so a
                        constant would parse ALL forms each time. The function is parsed only when that form is needed.
       Questions_<FORM>.csv : rows for the Sheet's Questions tab (no stem text)
       Forms_Registry.gs : getFormRegistry_() = {form_id: {profile, load}} for every Data_*.gs in the output folder
                        (profile with question counts → My Tests / Forms never parse the big data files)
Figures are embedded as base64 PNG data URIs (lossless re-encode; greyscale when the image is grey).
SAT forms (profile exam "SAT") are also checked against data/taxonomy/sat_skills.csv and for leftover watermarks.
"""
import argparse, base64, csv, io, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TAXONOMY = None
QUESTION_FIELDS = ['qid', 'part', 'display_no', 'orig_no', 'orig_module', 'type', 'stem_html', 'passage_html', 'figures', 'choices', 'key',
                   'key_source', 'tags',
                   # #57 swapped items: the old one stays (retired + replaced_by) for past attempts; the new one has a NEW qid
                   'retired', 'replaced_by', 'replaces',
                   # #64 AP free response: prompt parts (label, prompt_html, max_points, scoring_html = server only) + booklet pages
                   'frq_parts', 'pages',
                   # #72 Lang essays scored in rubric rows (A/B/C) + the year's own notes (teacher reference); split-pane passage of a set
                   'rubric_rows', 'scoring_ref_html', 'passage_id', 'no', 'no_of']
CSV_FIELDS = ['qid', 'form_id', 'part', 'display_no', 'orig_no', 'key', 'unit', 'topic', 'topic_name', 'topic2', 'practice',
              'representation', 'difficulty', 'tag_status', 'type', 'orig_module', 'key_source', 'flags', 'retired']
SIZE_WARN_FILE = 2.5 * 1024 * 1024   # one Data_*.gs: pasting gets slow, keep it below this
SIZE_WARN_TOTAL = 8 * 1024 * 1024    # all Data_*.gs together: an Apps Script project tops out around 10 MB
WATERMARKS = re.compile(r'flash\s*sat|stewie', re.I)
SPR_RE = re.compile(r'^-?(\d+|\d*\.\d+|\d+\.|\d+/\d+)$')


def const_name(form_id):
    return 'FORM_' + re.sub(r'[^A-Za-z0-9]', '_', form_id)


def load_taxonomy(form_dir):
    for p in (os.path.join(form_dir, '..', 'taxonomy', 'sat_skills.csv'), os.path.join(HERE, '..', 'data', 'taxonomy', 'sat_skills.csv')):
        if os.path.exists(p):
            with open(p, encoding='utf-8') as fh:
                return {r['skill']: r for r in csv.DictReader(fh)}
    return None


def spr_ok(k):
    k = str(k).strip()
    return bool(SPR_RE.match(k)) and len(k) <= (6 if k.startswith('-') else 5)


def png_data_uri(path, default_dpi, scale=1.0):
    """Return (data_uri, css_width_px). Lossless: only drops alpha/colour when they carry no information."""
    try:
        from PIL import Image
    except ImportError:
        raw = open(path, 'rb').read()
        return 'data:image/png;base64,' + base64.b64encode(raw).decode(), None
    im = Image.open(path)
    dpi = default_dpi
    if im.info.get('dpi'):
        try:
            dpi = float(im.info['dpi'][0]) or default_dpi
        except Exception:
            pass
    if dpi < 100:  # PNG without real dpi metadata (often 72) → assume the render dpi
        dpi = default_dpi
    w = im.width
    if im.mode in ('RGBA', 'LA'):
        alpha = im.getchannel('A')
        if alpha.getextrema() == (255, 255):
            im = im.convert('RGB' if im.mode == 'RGBA' else 'L')
        else:  # flatten on white
            bg = Image.new('RGB', im.size, (255, 255, 255))
            bg.paste(im.convert('RGBA'), mask=alpha)
            im = bg
    if im.mode == 'P':
        im = im.convert('RGB')
    if im.mode == 'RGB':
        r, g, b = im.split()
        from PIL import ImageChops
        if ImageChops.difference(r, g).getbbox() is None and ImageChops.difference(r, b).getbbox() is None:
            im = r  # truly grey → 1 channel, identical pixels
    buf = io.BytesIO()
    im.save(buf, format='PNG', optimize=True)
    raw = buf.getvalue()
    orig = open(path, 'rb').read()
    if len(orig) < len(raw):
        raw = orig
    css_w = round(w * 96.0 / dpi * scale)
    return 'data:image/png;base64,' + base64.b64encode(raw).decode(), css_w


IMG_RE = re.compile(r'<img\b([^>]*?)\bsrc="([^"]+)"([^>]*)>', re.I)


def inline_imgs(html, form_dir, a):
    total = [0]

    def sub(m):
        pre, src, post = m.group(1), m.group(2), m.group(3)
        if src.startswith('data:') or src.startswith('http'):
            return m.group(0)
        fp = os.path.join(form_dir, src)
        if not os.path.exists(fp):
            sys.exit('inline image missing: %s' % src)
        uri, w = png_data_uri(fp, a.dpi, a.scale)
        total[0] += len(uri)
        style = '' if ('style=' in pre + post or 'width=' in pre + post or not w) else ' style="width:%dpx"' % w
        return '<img%ssrc="%s"%s%s>' % (pre if pre.endswith(' ') else pre + ' ', uri, post, style)
    return IMG_RE.sub(sub, html), total[0]


def directions_from_info(info):
    notes = ''.join('<li>%s</li>' % n for n in info.get('in_this_exam', []))
    return (MCQ_DIRECTIONS
            + ('<p><b>%s</b></p>' % info['header'] if info.get('header') else '')
            + ('<p><b>In this exam:</b></p><ol>%s</ol>' % notes if notes else ''))


def load_profile(form_dir, form_id):
    for p in (os.path.join(form_dir, 'profile.json'), os.path.join(HERE, 'profiles', form_id + '.json')):
        if os.path.exists(p):
            return json.load(open(p, encoding='utf-8')), p
    sys.exit('No profile for %s (looked in %s/profile.json and tools/profiles/%s.json)' % (form_id, form_dir, form_id))


# ---------------- #64 AP exam profiles (tools/ap_profiles.json) ----------------
AP_PROFILES = os.path.join(HERE, 'ap_profiles.json')
MCQ_DIRECTIONS = ('<p><b>Directions:</b> Solve each of the following problems. After examining the form of the choices, decide which is '
                  'the best of the choices given and select it. Do not spend too much time on any one problem.</p>')


def ap_profiles():
    return json.load(open(AP_PROFILES, encoding='utf-8'))['profiles']


def frq_directions(p, n, note=''):
    calc = ('<p><b>A GRAPHING CALCULATOR IS REQUIRED FOR SOME QUESTIONS ON THIS PART.</b></p>' if p.get('calculator')
            else '<p><b>NO CALCULATOR IS ALLOWED FOR THIS PART.</b></p>' if p.get('calculator') is False and p.get('math', True)
            else '<p>%s</p>' % note if note else '')
    read = ('<p>The time includes a %d-minute reading period. You may start writing at any time.</p>' % p['reading_min']) if p.get('reading_min') else ''
    if p.get('essay'):   # #74 English is fully digital like the real exam: each essay TYPED in the app (no spell check)
        return ('<p><b>Directions:</b> Type each essay in the box beside its question; the question and its sources stay on the left. '
                'There is no spell check or autocorrect, as on the real exam. Your essay is saved as you type. '
                'Move between the questions with <b>Back</b> and <b>Next</b>; plan your own time for each essay.</p>'
                + calc + read)
    return ('<p><b>Directions:</b> Write your answers on paper, then take photos and upload them. Start each question on a new page and '
            'label every part, for example <b>1(a)</b>, <b>1(b)</b>. Show your work. At the end of the test the app asks for the photos of '
            'your pages, question by question.</p>'
            + calc + read)


def expand_ap(profile, bank):
    """profile.json with "ap_profile": "<id>" → full parts list + profile['ap'] (sections, scoring, units, key status, unit test).
    A form without free-response data is MCQ only (its FRQ parts are left out); include_parts limits the parts (unit tests);
    part_overrides {part: {minutes, n, title, calculator}} changes one part (e.g. a Progress Check)."""
    pid = profile['ap_profile']
    P = ap_profiles().get(pid)
    if not P:
        sys.exit('ap_profile %r not in tools/ap_profiles.json (%s)' % (pid, ', '.join(sorted(ap_profiles()))))
    qs = [q for q in bank.get('questions', []) if not q.get('retired')]
    inc, ovr = profile.get('include_parts'), profile.get('part_overrides') or {}
    math = not re.search(r'English|Econom', P['subject'], re.I)
    parts, secs = [], []
    for s in P['sections']:
        sp = []
        for pp in s['parts']:
            pp = dict(pp, **(ovr.get(pp['part']) or {}))
            has = any(q.get('part') == pp['part'] for q in qs)
            if (inc and pp['part'] not in inc) or (not inc and not has):
                continue
            kind = s['kind']
            o = {'part': pp['part'], 'title': pp['title'], 'kind': kind, 'calculator': bool(pp.get('calculator')), 'reference': False,
                 'layout': pp.get('layout') or 'single', 'time_limit_sec': int(round(float(pp['minutes']) * 60)), 'n': pp.get('n'), 'can_return': False,
                 'break_after_sec': 0}
            if kind == 'mcq':
                o['choices'] = int(profile.get('choices') or P['choices'])
                o['directions_html'] = (P.get('mcq_directions') or MCQ_DIRECTIONS) + (   # #72 subject's own wording (Lang, Econ)
                    '<p><b>A GRAPHING CALCULATOR IS REQUIRED FOR SOME QUESTIONS ON THIS PART.</b></p>' if pp.get('calculator') else
                    ('<p><b>A CALCULATOR MAY NOT BE USED ON THIS PART.</b></p>' if math else
                     ('<p>%s</p>' % P['calculator_note'] if P.get('calculator_note') else '')))
            else:
                o['annotate'] = True
                if pp.get('reading_min'):
                    o['reading_min'] = pp['reading_min']
                essay = bool(re.search(r'English', P['subject']))
                if essay:
                    o['typed'] = True    # #74 essays typed in the app (Bluebook); photos only as a fallback
                o['directions_html'] = frq_directions(dict(pp, math=math, essay=essay), pp.get('n'), P.get('calculator_note', ''))
            sp.append(o)
        if sp:
            secs.append({'id': s['id'], 'title': s['title'], 'kind': s['kind'], 'weight': s.get('weight'), 'parts': [x['part'] for x in sp]})
            parts += sp
    if not parts:
        sys.exit('ap_profile %s: no part of the profile has questions in this form' % pid)
    if len(secs) > 1 and P.get('break_min') and not profile.get('unit_test'):
        last = [x for x in parts if x['part'] == secs[0]['parts'][-1]][0]
        last['break_after_sec'] = int(P['break_min']) * 60
        last['pause_after'] = True
    sc = json.loads(json.dumps(P.get('scoring') or {}))
    for k, v in (profile.get('scoring') or {}).items():
        sc[k] = v
    if profile.get('scoring'):
        sc['status'] = (profile['scoring'].get('status') or 'official')
        sc['source'] = profile['scoring'].get('source') or sc.get('source', '')
    full = [x['part'] for s in P['sections'] for x in s['parts']]
    profile['parts'] = parts
    profile.setdefault('exam', P['subject'])
    profile.setdefault('track', P['track'])
    profile['pause_allowed_between_parts'] = True
    profile.setdefault('question_font', 'serif')              # #72 Bluebook look as SAT: question text + choices in a serif face
    profile.setdefault('annotate_label', 'Highlights & Notes')
    # #74 N4 an old exam (2012-2018) kept exactly as printed: one short line on the card, the Directions and the teacher pages
    fmt_note = ''
    yr = re.search(r'Practice Exam (20\d\d)\b', profile.get('title') or '')
    if yr and int(yr.group(1)) <= 2018 and not profile.get('unit_test'):
        mcq_parts = [x['part'] for x in parts if x['kind'] == 'mcq']
        n_mcq = len([q for q in qs if q.get('part') in mcq_parts and q.get('type') != 'frq'])
        if re.search(r'economics', P['subject'], re.I):
            fmt_note = 'Practice exam from %s' % yr.group(1)   # #75: Micro/Macro 2012-2018 already have today's format (60 MCQ + 3 FRQ): no "older format" line
        else:
            fmt_note = ('Older format: reading questions only (no writing/revision questions)' if not math and re.search(r'English', P['subject'])
                        else 'Practice exam from %s (older format: %d multiple-choice questions)' % (yr.group(1), n_mcq))
    profile['ap'] = {'profile_id': pid, 'format_note': fmt_note, 'subject': P['subject'], 'format': P.get('format', ''),
                     'key_status': profile.get('key_status', 'official'), 'unit_test': bool(profile.get('unit_test')),
                     'sections': secs, 'all_parts': full, 'whole_exam': [x['part'] for x in parts] == full and not profile.get('unit_test'),
                     'scoring': sc, 'units': P.get('units') or {}, 'frq_points': P.get('frq_points') or [],
                     'calculator_note': P.get('calculator_note', '')}
    if P.get('mcq_directions'):
        profile['_mcq_directions'] = P['mcq_directions']   # used by main() with the bank's parts_info, then dropped
    if profile['ap']['key_status'] not in ('official', 'unofficial'):
        sys.exit('key_status must be official or unofficial, not %r' % profile['ap']['key_status'])
    for k in ('ap_profile', 'include_parts', 'part_overrides', 'scoring', 'key_status', 'unit_test', 'choices'):
        profile.pop(k, None)
    return profile


def validate_frq(q, part, errs, warns):
    qid = q.get('qid', '?')
    fp = q.get('frq_parts') or []
    if not fp:
        errs.append('%s: frq without frq_parts' % qid)
    labels = [x.get('label') for x in fp]
    if len(labels) != len(set(labels)) or any(not l for l in labels):
        errs.append('%s: frq_parts labels empty or repeated: %s' % (qid, labels))
    for x in fp:
        mp = x.get('max_points')
        if not isinstance(mp, int) or mp < 1:
            errs.append('%s(%s): max_points must be a whole number >= 1' % (qid, x.get('label')))
        if not (x.get('scoring_html') or '').strip():
            warns.append('%s(%s): no scoring_html (teacher scores without the guideline text)' % (qid, x.get('label')))
    if q.get('choices') or q.get('key'):
        errs.append('%s: frq question has choices / key' % qid)
    if part.get('kind') != 'frq':
        errs.append('%s: frq question in a multiple-choice part %s' % (qid, q.get('part')))


def validate(bank, profile, form_dir):
    errs, warns = [], []
    qs = bank.get('questions', [])
    ids = [q.get('qid') for q in qs]
    if len(ids) != len(set(ids)):
        errs.append('duplicate qid')
    parts = {p['part']: p for p in profile['parts']}
    for q in qs:
        qid = q.get('qid', '?')
        if q.get('part') not in parts:
            errs.append('%s: part %r not in profile' % (qid, q.get('part')))
            continue
        typ = q.get('type', 'mcq')
        if parts[q['part']].get('kind') == 'frq' and typ != 'frq':
            errs.append('%s: %s question in a free-response part %s' % (qid, typ, q.get('part')))
        if typ == 'frq':
            validate_frq(q, parts[q['part']], errs, warns)
        elif typ == 'mcq':
            labels = [c.get('label') for c in q.get('choices', [])]
            n = parts[q['part']].get('choices')
            if n and len(labels) != n:
                errs.append('%s: %d choices, profile expects %d' % (qid, len(labels), n))
            keys = q.get('key') if isinstance(q.get('key'), list) else [q.get('key')]
            if not keys or any(k not in labels for k in keys):
                errs.append('%s: key %r not among choices %s' % (qid, q.get('key'), labels))
        elif typ == 'spr':
            if not q.get('key'):
                errs.append('%s: spr without key' % qid)
        if not q.get('stem_html') and not (typ == 'frq' and (q.get('pages') or q.get('frq_parts'))):
            errs.append('%s: empty stem_html' % qid)
        for f in q.get('figures', []) + [{'file': x} if isinstance(x, str) else x for x in q.get('pages', [])]:
            fp = os.path.join(form_dir, f.get('file', ''))
            if not os.path.exists(fp):
                errs.append('%s: figure missing %s' % (qid, f.get('file')))
        t = q.get('tags') or {}
        for k in ('unit', 'topic'):
            if t.get(k) in (None, ''):
                warns.append('%s: tag %s empty' % (qid, k))
        if profile.get('exam') == 'SAT':
            if typ == 'spr':
                keys = q.get('key') if isinstance(q.get('key'), list) else [q.get('key')]
                if not keys or any(not str(k).strip() for k in keys):
                    errs.append('%s: spr key list empty' % qid)
                bad = [k for k in keys if not spr_ok(k)]
                if bad:
                    warns.append('%s: spr key(s) %s cannot be typed in the answer box (max 5 chars, 6 with "-")' % (qid, bad))
                if q.get('choices'):
                    errs.append('%s: spr question has choices' % qid)
            sec = 'RW' if q['part'].startswith('RW') else 'Math'
            if t.get('section') and t['section'] != sec:
                errs.append('%s: tags.section %s but part %s' % (qid, t['section'], q['part']))
            tax = TAXONOMY
            if tax is not None:
                row = tax.get(t.get('topic'))
                if not row:
                    errs.append('%s: skill %r not in sat_skills.csv' % (qid, t.get('topic')))
                elif row['domain'] != str(t.get('unit')) or row['section'] != sec:
                    errs.append('%s: skill %s belongs to %s/%s, tagged unit %s in %s' % (qid, t.get('topic'), row['section'], row['domain'], t.get('unit'), sec))
            blob = json.dumps(q, ensure_ascii=False)
            if WATERMARKS.search(blob.replace(q.get('qid', ''), '')):
                errs.append('%s: watermark / source name left in the question text' % qid)
            for f in q.get('figures', []):
                if WATERMARKS.search(f.get('file', '')):
                    errs.append('%s: figure file name contains a source name: %s' % (qid, f.get('file')))
    # #57 a retired item must point to its replacement (same part + position) and vice versa
    byid = {q.get('qid'): q for q in qs}
    for q in qs:
        if q.get('retired'):
            r = byid.get(q.get('replaced_by'))
            if not r or r.get('replaces') != q.get('qid') or r.get('part') != q.get('part') or r.get('display_no') != q.get('display_no'):
                errs.append('%s: retired, but replaced_by %r is not its replacement at the same position' % (q.get('qid'), q.get('replaced_by')))
        if q.get('replaces'):
            o = byid.get(q.get('replaces'))
            if not o or not o.get('retired') or o.get('replaced_by') != q.get('qid'):
                errs.append('%s: replaces %r, which is not retired with replaced_by = this qid' % (q.get('qid'), q.get('replaces')))
    live = [q for q in qs if not q.get('retired')]
    for pid, p in parts.items():
        n = sum(1 for q in live if q.get('part') == pid)
        if p.get('n') and n != p['n']:
            warns.append('part %s: %d questions in bank, profile says %d' % (pid, n, p['n']))
        nos = sorted(q.get('display_no') for q in live if q.get('part') == pid)
        if nos != list(range(1, n + 1)):
            warns.append('part %s: display_no not 1..%d: %s' % (pid, n, nos))
    return errs, warns


# ---------------- #72 presentation helpers ----------------
SCORING_HEAD_RE = re.compile(r'^\s*<p><b>Scoring \(as printed\):</b></p>\s*')
SCORING_TAIL_RE = re.compile(r'\s*<p><b>Total for (?:this part|part \([A-Za-z0-9]+\)): \d+ points?</b></p>\s*$')
NOTES_HEAD_RE = re.compile(r'<p[^>]*><b>Notes</b></p>')
NUM_RE = re.compile(r'^(<p[^>]*>)\s*<b>\s*\d+\.\s*</b>\s*')


def clean_scoring(h):
    """The app prints "Scoring guideline · N points" above each part: drop the data's own heading + total line (#73 for_72 #3)."""
    return SCORING_TAIL_RE.sub('', SCORING_HEAD_RE.sub('', h or ''))


def split_passage(stem):
    """Lang-style stem = <div …passage…></div><p><b>12.</b> question</p> → (passage_html, question_html) or None."""
    if not stem.startswith('<div'):
        return None
    depth = 0
    for m in re.finditer(r'<(/?)div\b[^>]*>', stem):
        depth += -1 if m.group(1) else 1
        if depth == 0:
            pas, rest = stem[:m.end()], stem[m.end():]
            # the set box of the single layout (border / background / padding) is not wanted in the passage pane
            pas = re.sub(r'^<div style="[^"]*"', '<div class="pass-set"', pas, count=1)
            pas = NOTES_HEAD_RE.sub('', pas)          # the booklet has no "Notes" heading over the footnotes (#73 for_72 #13)
            return pas, NUM_RE.sub(r'\1', rest)        # the number is in the app's number box
    return None


LITERAL_RE = re.compile(r'(?:const (FORM_\w+) = JSON\.parse\(|function (FORM_\w+)_\(\) \{ return JSON\.parse\()("(?:[^"\\]|\\.)*")\)', re.S)


def registry_profile(data):
    """Profile as the registry keeps it: part.n = questions in the data file."""
    prof = json.loads(json.dumps(data['profile']))
    live = [q for q in data['questions'] if not q.get('retired')]   # #57 retired items are for past attempts only
    for p in prof['parts']:
        p['n'] = sum(1 for q in live if q['part'] == p['part'])
    prof['n_total'] = len(live)
    return prof


def write_registry(out_dir):
    entries, sizes = [], []
    for fn in sorted(os.listdir(out_dir)):
        if fn.startswith('Data_') and fn.endswith('.gs'):
            src = open(os.path.join(out_dir, fn), encoding='utf-8').read()
            m1 = re.search(r'// form_id: (\S+)', src[:600])
            m2 = LITERAL_RE.search(src)
            if not (m1 and m2):
                continue
            name = m2.group(1) or m2.group(2)
            data = json.loads(json.loads(m2.group(3)))
            entries.append((m1.group(1), name, registry_profile(data)))
            sizes.append((fn, len(src.encode('utf-8'))))
    body = ',\n'.join(
        '    %s: { profile: %s,\n      has: function () { return typeof %s_ === \'function\' || typeof %s !== \'undefined\'; },\n'
        '      load: function () { return typeof %s_ === \'function\' ? %s_() : (typeof %s !== \'undefined\' ? %s : null); } }'
        % (json.dumps(fid), json.dumps(prof, ensure_ascii=True, separators=(',', ':')), c, c, c, c, c, c)
        for fid, c, prof in entries)
    src = ('// GENERATED by build_data.py — lists every Data_*.gs file. Re-run the script after adding a form.\n'
           '// profile = exam profile with question counts (cheap); load() parses that form\'s data file only when it is needed.\n'
           '// has() = a Data_*.gs file is in the project (tests only). In production has() is false and Code.gs loads <form_id>.json from Drive.\n'
           'function getFormRegistry_() {\n  return {\n' + body + '\n  };\n}\n')
    open(os.path.join(out_dir, 'Forms_Registry.gs'), 'w', encoding='utf-8').write(src)
    return [(f, c) for f, c, _ in entries], sizes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('form_dir')
    ap.add_argument('--out', default=os.path.join(HERE, '..', 'dist'), help='output folder (default: dist/, git-ignored)')
    ap.add_argument('--dpi', type=float, default=200, help='render dpi of figure PNGs without dpi metadata')
    ap.add_argument('--scale', type=float, default=1.35, help='screen size vs print size of figures (1 = same size as on paper)')
    a = ap.parse_args()
    global TAXONOMY
    form_dir = os.path.abspath(a.form_dir)
    TAXONOMY = load_taxonomy(form_dir)
    bank = json.load(open(os.path.join(form_dir, 'questions.json'), encoding='utf-8'))
    form_id = bank['form_id']
    profile, ppath = load_profile(form_dir, form_id)
    if profile.get('ap_profile'):
        profile = expand_ap(profile, bank)   # #64 parts + scoring from tools/ap_profiles.json
    if profile.get('form_id') != form_id:
        sys.exit('profile form_id %s != bank form_id %s' % (profile.get('form_id'), form_id))
    errs, warns = validate(bank, profile, form_dir)
    for w in warns:
        print('WARN ', w)
    if errs:
        for e in errs:
            print('ERROR', e)
        sys.exit('%d error(s) — nothing written' % len(errs))

    out_qs, fig_bytes, passages, pas_ids = [], 0, {}, {}
    order = [p['part'] for p in profile['parts']]
    split_parts = {p['part'] for p in profile['parts'] if p.get('layout') == 'split' and profile.get('ap')}
    frq_all = sorted([q for q in bank['questions'] if q.get('type') == 'frq' and not q.get('retired')], key=lambda q: (order.index(q['part']), q['display_no']))
    for q in sorted(bank['questions'], key=lambda q: (order.index(q['part']), q['display_no'])):
        o = {k: q[k] for k in QUESTION_FIELDS if k in q}
        o.setdefault('type', 'mcq')
        if o['type'] == 'frq' and q in frq_all:   # #72 free response numbered 1..n across Section II (in test order), "Question n of N"
            o['no'], o['no_of'] = frq_all.index(q) + 1, len(frq_all)
        if q['part'] in split_parts and not o.get('passage_html') and o['type'] != 'frq':
            sp = split_passage(o.get('stem_html', ''))   # #72 AP Lang: the passage once per set, shown in the left pane
            if sp:
                pid = pas_ids.get(sp[0])
                if not pid:
                    pid = pas_ids[sp[0]] = 'P%d' % (len(pas_ids) + 1)
                    passages[pid] = inline_imgs(sp[0], form_dir, a)[0]
                o['passage_id'], o['stem_html'] = pid, sp[1]
        for x in o.get('frq_parts') or []:
            if x.get('scoring_html'):
                x['scoring_html'] = clean_scoring(x['scoring_html'])
        figs = []
        for f in q.get('figures', []):
            uri, w = png_data_uri(os.path.join(form_dir, f['file']), a.dpi, a.scale)
            fig_bytes += len(uri)
            figs.append({'src': uri, 'alt': f.get('alt', ''), 'position': f.get('position', 'before_stem'),
                         'width': f.get('width') or w})
        o['figures'] = figs
        if q.get('pages'):   # #64 FRQ booklet pages as pictures (optional; the prompt text is the usual way)
            pg = []
            for x in q['pages']:
                x = {'file': x} if isinstance(x, str) else x
                uri, w = png_data_uri(os.path.join(form_dir, x['file']), a.dpi, a.scale)
                fig_bytes += len(uri)
                pg.append({'src': uri, 'alt': x.get('alt', 'page'), 'width': x.get('width') or w})
            o['pages'] = pg
        if o.get('scoring_ref_html'):
            o['scoring_ref_html'], nb = inline_imgs(o['scoring_ref_html'], form_dir, a)
            fig_bytes += nb
        for x in o.get('frq_parts') or []:
            for k in ('prompt_html', 'scoring_html'):
                if x.get(k):
                    x[k], nb = inline_imgs(x[k], form_dir, a)
                    fig_bytes += nb
        # <img src="figures/…"> inside stem / passage / choices (e.g. graph answer choices) → data URI + screen width
        for k in ('stem_html', 'passage_html'):
            if o.get(k):
                o[k], nb = inline_imgs(o[k], form_dir, a)
                fig_bytes += nb
        for c in o.get('choices', []):
            c['html'], nb = inline_imgs(c['html'], form_dir, a)
            fig_bytes += nb
        out_qs.append(o)
    # directions text from the bank's parts_info (Chat A transcription of the booklet notes), if present
    md = profile.pop('_mcq_directions', None)
    for p in profile['parts']:
        info = (bank.get('parts_info') or {}).get(p['part'])
        if info and p.get('kind', 'mcq') != 'frq' and not md:   # #72 a subject with its own MCQ wording (profile) keeps it
            p['directions_html'] = directions_from_info(info)
    data = {'form_id': form_id, 'profile': profile, 'questions': out_qs}
    if passages:
        data['passages'] = passages

    os.makedirs(a.out, exist_ok=True)
    cname = const_name(form_id)
    literal = json.dumps(json.dumps(data, ensure_ascii=True, separators=(',', ':')))
    gs = ('// GENERATED by build_data.py from %s — do not edit by hand.\n'
          '// form_id: %s\n'
          '// Contains the answer key: server-side only (never sent to the browser).\n'
          'function %s_() { return JSON.parse(%s); }\n') % (os.path.relpath(form_dir), form_id, cname, literal)
    gs_path = os.path.join(a.out, 'Data_%s.gs' % re.sub(r'[^A-Za-z0-9]', '_', form_id))
    open(gs_path, 'w', encoding='utf-8').write(gs)
    json_path = os.path.join(a.out, '%s.json' % form_id)
    open(json_path, 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=True, separators=(',', ':')))

    csv_path = os.path.join(a.out, 'Questions_%s.csv' % form_id)
    with open(csv_path, 'w', newline='', encoding='utf-8') as fh:
        wr = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
        wr.writeheader()
        for q in out_qs:
            t = q.get('tags') or {}
            wr.writerow({'qid': q['qid'], 'form_id': form_id, 'part': q['part'], 'display_no': q['display_no'],
                         'orig_no': q.get('orig_no', ''), 'key': '|'.join(q['key']) if isinstance(q.get('key'), list) else q.get('key', ''),
                         'unit': t.get('unit', ''), 'topic': t.get('topic', ''), 'topic_name': t.get('topic_name', ''),
                         'topic2': t.get('topic2') or '', 'practice': t.get('practice', ''),
                         'representation': t.get('representation', ''), 'difficulty': t.get('difficulty', ''),
                         'tag_status': t.get('tag_status', 'est'), 'type': q.get('type', 'mcq'),
                         'orig_module': q.get('orig_module', ''),
                         'key_source': '|'.join(q['key_source']) if isinstance(q.get('key_source'), list) else q.get('key_source', ''),
                         'flags': ','.join(t.get('flags') or []),
                         'retired': ('→ ' + q.get('replaced_by', '')) if q.get('retired') else ''})
    reg, sizes = write_registry(a.out)
    nret = sum(1 for q in out_qs if q.get('retired'))
    if nret:
        print('    %d retired item(s) kept for past attempts: %s' % (nret, ', '.join('%s → %s' % (q['qid'], q.get('replaced_by')) for q in out_qs if q.get('retired'))))
    print('OK  %s: %d questions (%s), figures %.0f KB, %s = %.0f KB' % (
        form_id, len(out_qs), ', '.join('%s=%d' % (p['part'], sum(1 for q in out_qs if q['part'] == p['part'])) for p in profile['parts']),
        fig_bytes / 1024, os.path.basename(gs_path), os.path.getsize(gs_path) / 1024))
    print('    profile: %s' % os.path.relpath(ppath))
    print('    wrote %s, %s, %s, Forms_Registry.gs (%s)' % (os.path.basename(json_path), os.path.basename(gs_path), os.path.basename(csv_path), ', '.join(f for f, _ in reg)))
    total = sum(b for _, b in sizes)
    print('    all Data files: %.1f MB (%s)' % (total / 1048576, ', '.join('%s %.0f KB' % (f, b / 1024) for f, b in sizes)))
    if os.path.getsize(gs_path) > SIZE_WARN_FILE:
        print('WARN %s is %.1f MB (> %.1f MB): pasting into the editor gets slow; consider smaller figures (--scale)'
              % (os.path.basename(gs_path), os.path.getsize(gs_path) / 1048576, SIZE_WARN_FILE / 1048576))
    if total > SIZE_WARN_TOTAL:
        print('WARN all Data files together are %.1f MB (> %.0f MB): close to the Apps Script project limit (~10 MB)'
              % (total / 1048576, SIZE_WARN_TOTAL / 1048576))


if __name__ == '__main__':
    main()
