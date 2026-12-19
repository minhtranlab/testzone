#!/usr/bin/env python3
"""#72 made-up AP forms for the harness (no real exam text — the repo is public):
  mock_aplang  MOCK-APLANG  "AP English Language" (lang-2020): 2 passage sets x 2 MCQ (passage in the stem as the transcription
               has it: <div …passage with line numbers + Notes…></div><p><b>N.</b> question</p>) + 1 essay scored in 3 rubric rows
  mock_apcalc  MOCK-APCALC  "AP Calculus AB" (calc-ab-2017): Part A 2 MCQ (no calculator), Part B 2 MCQ (graphing calculator, one with
               graph-only answer choices, printed numbers 76-77), FRQ Part A 1 (calculator), FRQ Part B 2 (no calculator); scoring text
               with the data's own "Scoring (as printed):" / "Total for this part" lines (the app shows one heading)
  mock_apecon  MOCK-APECON  "AP Macroeconomics" (macro-2012): 4 MCQ although the profile says 60 (like Macro 2015: 58) with the form's
               own MCQ multiplier, 3 FRQ
Stems, passages, choices, keys, prompts, rubric text and figures are invented."""
import json, os
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))


def write(folder, prof, qs, extra=None):
    out = os.path.join(HERE, 'fixtures', folder); os.makedirs(out, exist_ok=True)
    d = {'form_id': prof['form_id'], 'source_pdf': '(made up for engine tests)', 'questions': qs}
    d.update(extra or {})
    json.dump(d, open(os.path.join(out, 'questions.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(prof, open(os.path.join(out, 'profile.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('wrote', out, len(qs), 'questions')
    return out


def graph_png(path, slope, label):
    """A small made-up line graph with axes, tick numbers and a label (like a scanned answer-choice graph, 200 dpi)."""
    W, H = 360, 300
    im = Image.new('L', (W, H), 255); g = ImageDraw.Draw(im)
    ox, oy, s = 40, 260, 26
    g.line([(ox, 10), (ox, oy)], fill=0, width=2); g.line([(ox, oy), (W - 10, oy)], fill=0, width=2)
    for k in range(1, 12):
        g.line([(ox + k * s, oy - 4), (ox + k * s, oy + 4)], fill=0); g.text((ox + k * s - 3, oy + 8), str(k), fill=0)
    for k in range(1, 10):
        g.line([(ox - 4, oy - k * s), (ox + 4, oy - k * s)], fill=0); g.text((ox - 18, oy - k * s - 5), str(k), fill=0)
    g.line([(ox, oy - 2 * s), (ox + 10 * s, oy - 2 * s - slope * 10 * s)], fill=0, width=3)
    g.text((ox + 8, 12), label, fill=0)
    im.save(path, dpi=(200, 200))


# ---------------- AP English Language (lang-2020) ----------------
L = 'MOCK-APLANG'


def passage(title, lines, note):
    body = ''.join(('<span style="position:absolute;left:0;width:2.4em;text-align:right;color:#777;font-size:.8em">%d</span>' % (k + 1) if (k + 1) % 5 == 0 else '') + t + '<br>'
                   for k, t in enumerate(lines))
    return ('<div style="font-family:Georgia,serif;line-height:1.55;margin:0 0 1.2em;padding:.7em 1em;border:1px solid #ccc;border-radius:6px;background:#fcfcfa;overflow-x:auto">'
            '<p style="margin:0 0 .5em"><b>%s</b> Read the following made-up passage carefully before you choose your answers.</p>'
            '<div style="position:relative;padding-left:3.2em;white-space:nowrap">%s</div>'
            '<p style="margin:.6em 0 0;font-size:.85em"><b>Notes</b></p><p style="margin:.6em 0 0;font-size:.85em">1 %s</p></div>') % (title, body, note)


P1 = passage('Questions 1–2.', ['The lamplighter of a made-up town walked out each evening', 'with a ladder, a flame, and a habit of counting',
                                'the windows that were still dark. He kept the count', 'in a small notebook that nobody ever asked to see,',
                                'and the town believed its streets had always been bright.', 'When he retired, the notebook passed to a clerk.'],
             '<b>lamplighter</b>: an invented note under the passage.')
P2 = passage('Questions 3–4.', ['An imaginary letter writer argues that a library', 'should stay open at night, because the hours after',
                                'supper belong to people who work all day. She lists', 'the costs, then sets them beside the gain, and asks',
                                'the council to measure light by who can use it.'], '<b>council</b>: another invented note.')


def lmcq(n, pas, q, key, topic):
    return {'qid': '%s-A%02d' % (L, n), 'part': 'A', 'display_no': n, 'orig_no': n,
            'stem_html': pas + '<p><b>%d.</b> %s</p>' % (n, q), 'figures': [],
            'choices': [{'label': x, 'html': 'made-up choice %s%d' % (x, n)} for x in 'ABCDE'], 'key': key,
            'tags': {'topic': topic, 'topic_name': topic, 'tag_status': 'est'}}


RUB = ['Thesis', 'Evidence and Commentary', 'Sophistication']
write('mock_aplang', {'form_id': L, 'title': 'Practice Exam 2099', 'ap_profile': 'lang-2020', 'key_status': 'official',
                      'part_overrides': {'A': {'n': 4, 'minutes': 8}, 'F': {'n': 1, 'minutes': 20}},
                      'scoring': {'status': 'estimate', 'source': 'made-up', 'mcq_multiplier': 1, 'frq_multipliers': [1, 1, 1], 'cuts': {'5': 9, '4': 7, '3': 5, '2': 3}}},
      [lmcq(1, P1, 'The made-up speaker’s tone in lines 1–3 is best described as', 'B', 'Diction'),
       lmcq(2, P1, 'The notebook (line 4) mainly serves to', 'D', 'Diction'),
       lmcq(3, P2, 'The letter writer’s main claim is that', 'A', 'Purpose'),
       lmcq(4, P2, 'The final sentence (lines 4–5) mostly', 'E', 'Structure'),
       {'qid': L + '-F1', 'part': 'F', 'display_no': 1, 'orig_no': 1, 'type': 'frq', 'rubric_rows': True,
        'stem_html': '<p><b>Question 1 (argument).</b> Made-up prompt: write an essay that argues your position on whether towns should keep lamps lit all night.</p><p>Write your essay on paper.</p>',
        'figures': [], 'scoring_ref_html': '<p><b>The year’s own scoring notes</b></p><p>Made-up 0–9 holistic notes (teacher reference only).</p>',
        'frq_parts': [{'label': x, 'row_title': t, 'prompt_html': 'Row %s: %s' % (x, t), 'max_points': m,
                       'scoring_html': '<table class="rub"><tr><th>Points</th><th>Scoring criteria</th></tr><tr><td class="rub-pt">0</td><td>made-up row %s criteria</td></tr></table>' % x}
                      for x, t, m in zip('ABC', RUB, (1, 4, 1))],
        'tags': {'topic': 'Argument', 'topic_name': 'Argument', 'tag_status': 'est'}}])

# ---------------- AP Calculus AB (calc-ab-2017) ----------------
C = 'MOCK-APCALC'
cdir = os.path.join(HERE, 'fixtures', 'mock_apcalc'); os.makedirs(os.path.join(cdir, 'figures'), exist_ok=True)
for k, (sl, lab) in enumerate([(0.3, 'y = made-up A'), (-0.15, 'y = made-up B'), (0.0, 'y = made-up C'), (0.6, 'y = made-up D')]):
    graph_png(os.path.join(cdir, 'figures', 'g%d.png' % k), sl, lab)


def cmcq(part, n, orig, a, b, key, unit):
    vals = {x: a + b + (k - 'ABCD'.index(key)) for k, x in enumerate('ABCD')}
    return {'qid': '%s-%s%02d' % (C, part, n), 'part': part, 'display_no': n, 'orig_no': orig,
            'stem_html': 'Made-up calculus question %s%d: what is \\(%d + %d\\)?' % (part, n, a, b), 'figures': [],
            'choices': [{'label': x, 'html': '\\(%d\\)' % vals[x]} for x in 'ABCD'], 'key': key,
            'tags': {'unit': unit, 'topic': '%d.1' % unit, 'topic_name': 'Made-up topic %d' % unit, 'tag_status': 'est'}}


def cfrq(part, n, orig):
    return {'qid': '%s-%s%d' % (C, part, n), 'part': part, 'display_no': n, 'orig_no': orig, 'type': 'frq',
            'stem_html': 'Made-up free-response question (printed %d): \\(f(x) = %dx^2\\).' % (orig, orig), 'figures': [],
            'frq_parts': [{'label': x, 'prompt_html': 'Made-up part (%s).' % x, 'max_points': 3,
                           'scoring_html': '<p><b>Scoring (as printed):</b></p><ul><li>1: made-up setup</li><li>2: made-up answer</li></ul><p><b>Total for this part: 3 points</b></p>'}
                          for x in 'ab'],
            'tags': {'unit': 1, 'topic': '1.1', 'topic_name': 'Made-up topic 1', 'tag_status': 'est'}}


graphq = cmcq('B', 2, 77, 1, 1, 'C', 2)
graphq['stem_html'] = 'Made-up question B2: which graph shows the made-up line?'
graphq['choices'] = [{'label': x, 'html': '<img class="tz-choice-img" src="figures/g%d.png" alt="made-up graph %s">' % (k, x)} for k, x in enumerate('ABCD')]
write('mock_apcalc', {'form_id': C, 'title': 'Practice Exam 2098', 'ap_profile': 'calc-ab-2017', 'key_status': 'official',
                      'part_overrides': {'A': {'n': 2, 'minutes': 4}, 'B': {'n': 2, 'minutes': 4}, 'FA': {'n': 1, 'minutes': 4}, 'FB': {'n': 2, 'minutes': 4}},
                      'scoring': {'status': 'estimate', 'source': 'made-up', 'mcq_multiplier': 1, 'frq_multipliers': [1, 1, 1], 'cuts': {'5': 18, '4': 14, '3': 10, '2': 6}}},
      [cmcq('A', 1, 1, 2, 2, 'A', 1), cmcq('A', 2, 2, 3, 4, 'B', 1), cmcq('B', 1, 76, 5, 6, 'D', 2), graphq,
       cfrq('FA', 1, 1), cfrq('FB', 1, 2), cfrq('FB', 2, 3)])

# ---------------- AP Macroeconomics (macro-2012): fewer MCQ than the profile ----------------
E = 'MOCK-APECON'


def emcq(n, key):
    return {'qid': '%s-A%02d' % (E, n), 'part': 'A', 'display_no': n, 'orig_no': n,
            'stem_html': 'Made-up economics question %d: which made-up policy is best?' % n, 'figures': [],
            'choices': [{'label': x, 'html': 'made-up policy %s' % x} for x in 'ABCDE'], 'key': key,
            'tags': {'unit': 1, 'topic': '', 'tag_status': 'est'}}


def efrq(n, pts):
    return {'qid': '%s-F%d' % (E, n), 'part': 'F', 'display_no': n, 'orig_no': n, 'type': 'frq',
            'stem_html': 'Made-up economics free-response question %d.' % n, 'figures': [],
            'frq_parts': [{'label': 'a', 'prompt_html': 'Made-up part (a).', 'max_points': pts, 'scoring_html': '<p>made-up guideline</p>'}],
            'tags': {'unit': 1, 'topic': '', 'tag_status': 'est'}}


write('mock_apecon', {'form_id': E, 'title': 'Practice Exam 2097', 'ap_profile': 'macro-2012', 'key_status': 'official',
                      'scoring': {'status': 'estimate', 'source': 'made-up: 4 of 60 questions printed', 'mcq_multiplier': 15, 'frq_multipliers': [1.5, 1.5, 1.5],
                                  'cuts': {'5': 71, '4': 59, '3': 51, '2': 41}}},
      [emcq(1, 'A'), emcq(2, 'B'), emcq(3, 'C'), emcq(4, 'D'), efrq(1, 10), efrq(2, 5), efrq(3, 5)])
