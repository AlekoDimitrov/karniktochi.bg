#!/bin/bash
# Deploys the committed code to STAGING only: all checks, staging build, deploy. Stops at the first failure and refuses
# any build that isn't karniktochi-staging. Use this instead of a bare `npx wrangler deploy` (DECISIONS 2026-12-25).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "STOPPED: commit first"; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir "$T/tmp"
npx astro check >"$T/check" 2>&1 & a=$!
TMPDIR="$T/tmp" npx vitest run --maxWorkers=5 >"$T/test" 2>&1 & b=$!
(npm run build && npm run check:admin-paths) >"$T/build" 2>&1 & c=$!
bad=0
wait $a || { bad=1; tail -20 "$T/check"; }
wait $b || { bad=1; grep -E "FAIL|Error|Tests " "$T/test" | head -30; }
wait $c || { bad=1; tail -20 "$T/build"; }
[ $bad = 0 ] || { echo "STOPPED: a check failed, nothing deployed"; exit 1; }
grep -E "Tests " "$T/test"
CLOUDFLARE_ENV=staging npm run build >"$T/build" 2>&1 || { tail -20 "$T/build"; exit 1; }
name=$(node -p "require('./dist/server/wrangler.json').name")
[ "$name" = karniktochi-staging ] || { echo "STOPPED: this build is for '$name', not staging"; exit 1; }
npx wrangler deploy
