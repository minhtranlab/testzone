#!/usr/bin/env python3
"""#57 test fixture: the made-up SAT form after a "data round" (swap of 2 items + 1 skill re-label), like S-fix #55.
   fixtures/satmock98 → <out>/satmock98_swap/questions.json (figures + profile linked):
   RW1-03 retired → RW1-03r1 (new MCQ, key A) · M2-04 (SPR) retired → M2-04r1 (SPR, key 12) · M1-05 tag Q.A → Q.B.
   Made-up questions only (public repo)."""
import json, os, shutil, sys

src = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'satmock98')
out = os.path.join(sys.argv[1], 'satmock98_swap')
shutil.rmtree(out, ignore_errors=True)
os.makedirs(out)
shutil.copytree(os.path.join(src, 'figures'), os.path.join(out, 'figures'))
shutil.copy(os.path.join(src, 'profile.json'), out)
d = json.load(open(os.path.join(src, 'questions.json')))
qs, new = d['questions'], []
for q in qs:
    if q['qid'] == 'MOCK-SAT98-RW1-03':
        q['retired'] = True; q['replaced_by'] = q['qid'] + 'r1'
        r = json.loads(json.dumps(q)); del r['retired']; del r['replaced_by']
        r.update(qid=q['qid'] + 'r1', replaces=q['qid'], key='A', key_source='A',
                 stem_html='SWAP57 new item: which choice completes the text with the most logical word?',
                 choices=[{'label': 'A', 'html': 'steady'}, {'label': 'B', 'html': 'sudden'}, {'label': 'C', 'html': 'hidden'}, {'label': 'D', 'html': 'brief'}])
        new.append((q, r))
    elif q['qid'] == 'MOCK-SAT98-M2-04':
        q['retired'] = True; q['replaced_by'] = q['qid'] + 'r1'
        r = json.loads(json.dumps(q)); del r['retired']; del r['replaced_by']
        r.update(qid=q['qid'] + 'r1', replaces=q['qid'], key=['12'], key_source='12', stem_html='SWAP57 new item: if \\(x + 3 = 15\\), what is \\(x\\)?')
        new.append((q, r))
    elif q['qid'] == 'MOCK-SAT98-M1-05':
        q['tags']['topic'] = 'Q.B'; q['tags']['topic_name'] = 'Percentages'
for old, r in new:
    qs.insert(qs.index(old) + 1, r)
json.dump(d, open(os.path.join(out, 'questions.json'), 'w'), ensure_ascii=False, indent=1)
print('swap fixture:', out)
