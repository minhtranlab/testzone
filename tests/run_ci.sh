#!/usr/bin/env bash
# Every suite that runs on made-up fixtures (= what the GitHub Action runs before deploying). Stops at the first failure.
set -euo pipefail
cd "$(dirname "$0")"
bash setup.sh
run() { echo "::group::$*"; env "$@"; echo "::endgroup::"; }
run node no_leak_test.js                         # repo holds no question data / keys / secrets
run node drive_test.js                           # forms from Drive JSON + Sheet update once per version
run node score_test.js                           # SAT estimated score vs SC's agreed examples
run node qa16_test.js                           # #16 QA fixes: answers as text, re-grade, lock-out, answer check, Report tab
run node qa21_test.js                           # #21: Report pick without Drive (B1), pick kept (N2), m6 rest, sign-in limit, copy token
run node copies_test.js                         # #21 N1: two windows of one attempt (QA case)
run node qa44c_test.js                          # #44 v1.15 part 1: classes (Sheet + teacher page, mirror, class assignment, go-over order, grid = Responses, archive)
run node cls_test.js                            # #44 v1.15 part 1: classes in the browser (teacher tabs, new class, class screen, grid filters, question with every answer)
run node qa44i_test.js                          # #44 v1.15 part 2: integrity on the server (leave merge, < 2 s, open leave, ⚠ rule, teacher strings, — for old attempts)
run node ig_test.js                             # #44 v1.15 part 2: integrity in the browser (blocked menu / copy, highlight + Desmos + grid-in still work, leaves, break, submit)
run node pr_test.js                             # #44 v1.15 part 3: one practice line under each skill tip (chip = link), teacher weak skills, skill on the question bar
run node qa46_test.js                           # #46 v1.15.1: blanks ≠ not reliable, advice always, leaves ≥ 20 s headline, keys only for the teacher
run node ui46_test.js                           # #46 v1.15.1: browser — Score not estimated line, no teacher explanation text, quiet short leaves, instant Show answer, class switch + ⚠
run node go47_test.js                           # #47 v1.16: teacher go-over copied from SAT Math Lib (nothing on open, Student's answer, Wrong only Back/Next, Details, Notes pad, pen, browser Back, iPad)
run node ui48_test.js                           # #48 v1.17 part 1: result page bars, practice lines on click, lucky guess, one legend, student times
run node assign48_test.js                       # #48 v1.17 part 2: Assign tab writes Assignments rows, home "Assigned:"
run node go48_test.js                           # #48 v1.17 part 3: pen over both panes + lasso, teacher green / cross out, notes math first on Math
run node qa40_test.js                           # #40 v1.14: time to final answer, module times, R/S from it (+ re-grade), SAT Math Lib recs
run node t40_test.js                            # #40 v1.14: teacher time block + time to answer, student SAT Math Lib lines (desktop + phone)
run node hl_test.js                             # #36 v1.13: highlight toolbar at the selection (colours, underline, note, delete, reload, review)
run node qa35_test.js                           # #35 v1.12: home data — hero rule, pick-up, no estimate, past assignments
run node home_test.js                           # #35 v1.12: new home + sign-in in the browser (desktop 1280 + phone 390)
run node qa32_test.js                           # #32 v1.11: README (VN, yellow), Sessions.progress, hide / show attempts, past assignments
run node qa29_test.js                           # #29 v1.10: Assignments tab, part codes, scope, estimate per part, reports
run node assign_test.js                         # #29 v1.10: assignment cards + flows in the browser (RW1, MATH, RW1+M1 break, M2, AP B)
run node qa24_test.js                           # #24 v1.9: Time_Norms from CSV, codes + badges, no method text, practise tips
run node sync_test.js                            # per-deploy Sheet update on the old Sheet layout + Questions-tab keys
run node spr_test.js
run node spr52_test.js                          # #52 v1.17.2: grid-in answers by the official SAT entry rules, input box, Show answer text, re-grade
run node refresh53_test.js                      # #53 v1.18 part 1: Refresh (teacher home, class, result; one call, tab / section / scroll kept, Updated hh:mm), logo = Home
run node ipad53_test.js                         # #53 v1.18 part 2: Apple Pencil draws at once, finger scrolls, Finger draws switch, 32 px divider 25-75 % (port of SML ipad107)
run node mistake53_test.js                      # #53 v1.18 part 3: Mistake select / class popover + Set all, Undo, keys 1-7, note, wrong / blank only; students see the tags; Report tab column
run node swap57_test.js                         # #57 v1.18.1 swapped items: old attempts keep theirs (keys, results), new attempts get the new ones, Questions rows + retired, skill re-label only
run node pen59_test.js                          # #59 v1.19 part 1: pen bar icons set A, one Pen button, Redo, 4 pens + 3 highlighters under the ink, Finger draws off by default
run node paper59_test.js                        # #59 v1.19 part 2: blank paper under each go-over question (both panes, the pen covers it), fold the top bar (kept)
run node site59_test.js                         # #59 v1.19 part 3: Pages wrapper manifest (standalone, white, Brand icons), apple tags, safe-area frame
run node profile59_test.js                      # #59 v1.19 part 4: student profile (history + chart, skills + trend, mistake types, attempts, edit name/classes, change code everywhere)
run node save60_test.js                         # #60 v1.19.1: fixed form-cache keys (no pile-up), Google's passing errors retried, numbered saves (resent = once, older never over newer), submit once, one read per tab per call
run node save60e2e_test.js                      # #60 the page: one save at a time, quiet retries ("Saving… (slow connection)"), lost replies (save + submit), submitted once
run node zoom60_test.js                         # #60 A− / A+ on the go-over (ink follows, remembered), tap-to-zoom figures (go-over + review, never in a live test)
run node pen61_test.js                          # #61 v1.19.2 URGENT iPad pen lag: 1 repaint per frame, cached base, live area only, scroll moves the base, even highlighter, ≤ 16 M px, pointer offset ≤ 1 px at 80–200 % (single + split), frame time 40 + 40 strokes, Snapshot
run node profile61_test.js                      # #61 student profile with 30 attempts: one read per tab, one lookup per form, same answer
run node ap64_test.js                           # #64 v1.20 AP engine (server): every AP profile builds, FRQ prompts without scoring text, photos (private Drive, once, order / remove, locked after scoring), teacher scoring, composite + 1–5, release, unofficial, unit test, Assign sections, APCAB unchanged
run node ap64ui_test.js                         # #64 v1.20 AP in the browser: FRQ booklet, Upload your answers (iPad + phone, reorder, waits on the device after a failure + reload), teacher scoring beside the guideline, composite + AP 1–5, release switch, Assign by subject, unit test %
run node ap72_test.js                           # #72 v1.20.1 AP looks like SAT: Lang split pane + shared highlights, essay rubric rows, numbering per part / Section II, calculator per part, graph choices, subject directions, fewer MCQ, render check iPad / phone / laptop
run node ap74_test.js                           # #74 v1.20.1 AP: leave after every part (FRQ too), paper FRQ wording, Lang essays typed in the app (own private rows, reload / offline / other device / resend / late), teacher scores typed essays, older-format line, Highlights & Notes
run node registry76_test.js                      # #76 v1.20.1 production registry: 47 forms (5 SAT unchanged + 42 AP = handoff profiles), profiles only (no stems / keys / scoring text), APCAB-2012 new profile keeps parts A, B
run node subjects77_test.js                     # #77 v1.21 teacher ticks each student's subjects: all old track values read, profile + grid save (teacher code, resend-safe, Track_Log), student home follows at once, assignments still show, iPad / phone
run node guard_test.js
run node grid_proof.js
run node report_sheet_test.js
run node sat_report_test.js
run node tests.js                                # AP engine, mock form
run node pause_test.js
run node minors.js
run DATA_DIR=.work/gas_sat node sat.js           # adaptive routing engine
run DATA_DIR=.work/gas_sat98 node sat98.js       # SAT end to end
run node site_test.js                           # #25 nice link: GitHub Pages wrapper (cross-site frame), desktop + iPad sizes
run node result_test.js                          # result page, read-only review, teacher mode + Show answer
run DATA_DIR=.work/gas_sat98 node break_test.js  # break countdown auto-starts Math; SAT estimate on the result
echo "ALL SUITES PASSED"
