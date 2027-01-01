#!/bin/bash
# The only way Atlas front-end changes go out: every release check must pass first, then both repos are updated together.
# Usage: tools/ship.sh "what changed"
set -e
msg="${1:?Say what changed}"
root="$(cd "$(dirname "$0")/.." && pwd)"; lov="${ATLAS_LOVABLE_REPO:-/home/claude/atlas-momentum-workspace}"
cd "$root"
# every script gets a version taken from its own contents, so a changed file can never be served from an old copy
lh=$(cat site/atlas/lang-es.json site/atlas/lang-ht.json | sha1sum | cut -c1-8); sed -i -E "s#json\?v=[0-9a-z]+'\)\.then\(r=>r\.ok\?r\.json\(\):\{\}\)#json?v=$lh').then(r=>r.ok?r.json():{})#" site/atlas/i18n.js
for f in app.js ask.js tools.js i18n.js; do h=$(sha1sum "site/atlas/$f" | cut -c1-8); sed -i -E "s#($f)\?v=[0-9a-z]+#\1?v=$h#" site/atlas/index.html; done
bash tools/test/release_check.sh || { echo "NOT SHIPPED: fix the failing check first."; exit 1; }
git checkout -- tools/test/*.png 2>/dev/null || true; rm -f ph_*.png tools/test/ph_3browse.png
git add site/atlas tools && git commit -qm "$msg" || true
git pull -q --rebase && git push -q
cd "$lov" && git stash -q 2>/dev/null; git pull -q --rebase; git stash pop -q 2>/dev/null || true
for f in app.js ask.js index.html i18n.js tools.js lang-es.json lang-ht.json sheriff.json; do cp "$root/site/atlas/$f" public/site/atlas/$f; done
git add public/site/atlas && git commit -qm "Atlas front end: $msg" || true
git push -q && echo "SHIPPED: $(git log --oneline -1)"
