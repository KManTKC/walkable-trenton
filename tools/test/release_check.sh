#!/usr/bin/env bash
# Release gate: every Atlas update runs this before it is pushed. Nothing ships if a step fails.
set -u
cd "$(dirname "$0")"
mkdir -p out
fail=0
step(){ echo "== $1"; shift; if ! "$@" > out/last.log 2>&1; then echo "   FAILED (see tools/test/out/last.log)"; fail=1; fi; }
for f in ../../site/atlas/app.js ../../site/atlas/ask.js ../../site/atlas/tools.js; do
  step "parses: $(basename $f)" node -e "new Function(require('fs').readFileSync('$f','utf8'))"
done
step "golden questions (asktest)" bash -c "python3 asktest.py | tee /dev/stderr | grep -q '^health \[[0-9]*, 0, 0\]'"
step "no light-on-light text (contrast)" bash -c "python3 contrast.py | grep -q 'TOTAL 0'"
step "phone layout has no errors" bash -c "python3 phone.py | grep -q '^errors \[\]'"
step "map layers draw" bash -c "python3 check_layers.py | grep -qv FAIL"
step "phone / iPad / desktop flows" bash -c "python3 ux_devices.py | grep -q '\"errs\": \[\]'"
step "Atlas works the map" bash -c "python3 map_drive.py | grep -q '\"errs\": \[\]'"
step "no button covers another; rows start at the beginning (all devices)" bash -c "python3 no_overlap.py | grep -q 'NO OVERLAP OK'"
step "the page never moves or gets stuck (computer, iPad, phone)" bash -c "python3 page_lock.py | grep -q 'PAGE LOCK OK'"
step "Spanish and Kreyòl translate the whole platform; English restores" bash -c "python3 translate.py | grep -q 'TRANSLATION OK'"
step "Atlas stays fast (computer and slowed phone, English and Spanish)" bash -c "python3 speed.py | grep -q 'SPEED OK'"
step "hostile input never runs; unsafe links blocked; page can't be framed (security)" bash -c "python3 security.py | grep -q 'SECURITY OK'"
step "no screen scrolls or pans sideways on phones and iPads (native feel)" bash -c "python3 sideways.py | grep -q 'SIDEWAYS OK'"
step "Atlas answers everyday questions without AI (564-question search test)" bash -c "cd bench && for b in search_bench.json holdout_bench.json holdout2_bench.json holdout3_bench.json; do BENCH=\$b BENCH_MIN=92 python3 run_bench.py | grep -q 'SEARCH OK' || exit 1; done"
step "accessibility basics on every screen (WCAG 2.2 AA)" bash -c "python3 a11y.py | grep -q 'A11Y OK'"
step "Ask Atlas with Claude (chat, memory, replay, Stop)" bash -c "python3 ai_chat.py | grep -q 'AI CHAT OK'"
[ $fail = 0 ] && echo "ALL CHECKS PASSED" || { echo "RELEASE BLOCKED"; exit 1; }
