#!/usr/bin/env python3
"""#74 made-up AP forms for the harness (no real exam text — the repo is public), copied from the #72 mocks:
  mock_aplang74  MOCK-APLANG14 "Practice Exam 2014" (lang-2020): the #72 Lang mock with TWO typed essays (F1, F2) —
                 older-format line "reading questions only"
  mock_apcalc74  MOCK-APCALC13 "Practice Exam 2013" (calc-ab-2017): the #72 Calc mock — older-format line with its own MCQ count
Run after make_mock_ap72.py."""
import copy, json, os, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
FX = os.path.join(HERE, 'fixtures')


def clone(src, dst, old_id, new_id, title, fix=None):
    s, d = os.path.join(FX, src), os.path.join(FX, dst)
    shutil.rmtree(d, ignore_errors=True); shutil.copytree(s, d)
    for f in ('questions.json', 'profile.json'):
        p = os.path.join(d, f)
        t = open(p, encoding='utf-8').read().replace(old_id + '-', new_id + '-').replace('"' + old_id + '"', '"' + new_id + '"')
        o = json.loads(t)
        if f == 'profile.json':
            o['title'] = title
        if fix:
            fix(f, o)
        json.dump(o, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('wrote', d)


def lang(f, o):
    if f == 'profile.json':
        o['part_overrides']['F'] = {'n': 2, 'minutes': 20}
        return
    e1 = [q for q in o['questions'] if q.get('type') == 'frq'][0]
    e2 = copy.deepcopy(e1)
    e2['qid'] = e1['qid'][:-1] + '2'; e2['display_no'] = 2; e2['orig_no'] = 2; e2.pop('no', None)
    e2['stem_html'] = '<p><b>Question 2 (argument).</b> Made-up prompt: Write an essay that argues your position on whether every town needs a lamplighter.</p>'
    e2['pages'] = []
    o['questions'].append(e2)


clone('mock_aplang', 'mock_aplang74', 'MOCK-APLANG', 'MOCK-APLANG14', 'Practice Exam 2014', lang)
clone('mock_apcalc', 'mock_apcalc74', 'MOCK-APCALC', 'MOCK-APCALC13', 'Practice Exam 2013')
