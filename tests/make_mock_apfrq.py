#!/usr/bin/env python3
"""#64 made-up AP forms for the harness (no real exam text — the repo is public):
  mock_apfrq   MOCK-APPC   "AP Precalculus" full exam shape (precalc-2024): Part A 3 MCQ, Part B 2 MCQ, FRQ Part A 1, FRQ Part B 1
  mock_apunit  MOCK-APPCU  unit test (Progress Check shape): Part A 2 MCQ + FRQ Part A 1, key_status unofficial, no AP score
Stems, choices, keys, prompts and scoring text are invented."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))

def mcq(fid, part, n, a, b, key, unit, topic, name, diff='M'):
    vals = {L: a + b + (k - 'ABCD'.index(key)) for k, L in enumerate('ABCD')}
    return {'qid': '%s-%s%02d' % (fid, part, n), 'part': part, 'display_no': n, 'orig_no': n,
            'stem_html': 'Made-up question %s%d: what is \\(%d + %d\\)?' % (part, n, a, b), 'figures': [],
            'choices': [{'label': L, 'html': '\\(%d\\)' % vals[L]} for L in 'ABCD'], 'key': key,
            'tags': {'unit': unit, 'topic': topic, 'topic_name': name, 'difficulty': diff, 'tag_status': 'est'}}

def frq(fid, part, n, no, unit, topic, name, pts):
    return {'qid': '%s-%s%d' % (fid, part, n), 'part': part, 'display_no': n, 'orig_no': no, 'type': 'frq',
            'stem_html': 'Made-up free-response question %d. The function \\(g\\) is given by \\(g(x) = %dx + 1\\).' % (no, no + 1),
            'figures': [],
            'frq_parts': [{'label': L, 'prompt_html': 'Made-up part (%s): find \\(g(%d)\\) and show your work.' % (L, k + 1),
                           'max_points': p, 'scoring_html': '<p>Made-up scoring guideline for part (%s): 1 point for the setup, '
                           '%s for the answer \\(g(%d)\\).</p>' % (L, 'and 1 point' if p > 1 else 'none', k + 1)}
                          for k, (L, p) in enumerate(zip('abc', pts))],
            'tags': {'unit': unit, 'topic': topic, 'topic_name': name, 'difficulty': 'M', 'tag_status': 'est'}}

def write(folder, prof, qs):
    out = os.path.join(HERE, 'fixtures', folder); os.makedirs(out, exist_ok=True)
    json.dump({'form_id': prof['form_id'], 'source_pdf': '(made up for engine tests)', 'questions': qs},
              open(os.path.join(out, 'questions.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(prof, open(os.path.join(out, 'profile.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('wrote', out, len(qs), 'questions')

F = 'MOCK-APPC'
write('mock_apfrq', {'form_id': F, 'title': 'Mock Practice Exam', 'ap_profile': 'precalc-2024', 'key_status': 'official',
                     'part_overrides': {'A': {'n': 3, 'minutes': 6}, 'B': {'n': 2, 'minutes': 4}, 'FA': {'n': 1, 'minutes': 5}, 'FB': {'n': 1, 'minutes': 5}},
                     'scoring': {'status': 'estimate', 'cuts': {'5': 22, '4': 17, '3': 12, '2': 8}, 'source': 'made-up cuts sized for this tiny mock form'}},
      [mcq(F, 'A', 1, 2, 3, 'B', 1, '1.1', 'Change in Tandem', 'E'), mcq(F, 'A', 2, 4, 5, 'C', 1, '1.2', 'Rates of Change'),
       mcq(F, 'A', 3, 6, 1, 'A', 2, '2.1', 'Change in Arithmetic and Geometric Sequences', 'H'),
       mcq(F, 'B', 1, 7, 2, 'D', 2, '2.3', 'Exponential Functions'), mcq(F, 'B', 2, 3, 8, 'B', 3, '3.1', 'Periodic Phenomena'),
       frq(F, 'FA', 1, 1, 1, '1.4', 'Polynomial Functions and Rates of Change', [2, 2, 2]),
       frq(F, 'FB', 1, 3, 3, '3.4', 'Sine and Cosine Function Values', [3, 3])])
U = 'MOCK-APPCU'
write('mock_apunit', {'form_id': U, 'title': 'Mock Progress Check Unit 1', 'ap_profile': 'precalc-2024', 'key_status': 'unofficial', 'unit_test': True,
                      'include_parts': ['A', 'FA'],
                      'part_overrides': {'A': {'n': 2, 'minutes': 5, 'title': 'Part A: Multiple Choice'}, 'FA': {'n': 1, 'minutes': 5, 'title': 'Part B: Free Response'}}},
      [mcq(U, 'A', 1, 1, 1, 'A', 1, '1.1', 'Change in Tandem'), mcq(U, 'A', 2, 2, 2, 'C', 1, '1.2', 'Rates of Change'),
       frq(U, 'FA', 1, 1, 1, '1.4', 'Polynomial Functions and Rates of Change', [2, 2])])
