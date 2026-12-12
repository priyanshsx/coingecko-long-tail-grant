#!/usr/bin/env bash
# The freeze in one command (spec 01, ADR 0006). Run it after 2026-12-14 00:00 UTC:
#
#   tools/freeze.sh             the real freeze
#   tools/freeze.sh --rehearse  a full run before the freeze, measured as of now;
#                               a rehearsal's study hash is never the frozen one
#
# Steps, stopping at the first failure:
#   1. graduate lists and samples for every study day (only missing days are scanned)
#   2. check that all 35 launch days are present for both venues
#   3. rebuild the dataset as of the freeze
#   4. export the web data and the parity fixtures
#   5. pytest, vitest (with parity on every pool), lint and the production build
#   6. study memo dry run, which checks that study.json carries the manifest's hash
#
# It never sends the memo, commits or pushes: it prints those commands at the end.
# Logs go to data/probe/freeze/.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PY="$ROOT/.venv/bin/python"
LOGS="$ROOT/data/probe/freeze"
FREEZE="2026-12-14T00:00:00Z"
mkdir -p "$LOGS"

rehearse=0
[[ "${1:-}" == "--rehearse" ]] && rehearse=1

now_s=$(date -u +%s)
freeze_s=$("$PY" -c "from datetime import datetime; print(int(datetime.fromisoformat('$FREEZE'.replace('Z','+00:00')).timestamp()))")
if (( now_s < freeze_s && rehearse == 0 )); then
  echo "The freeze is $FREEZE and it is $(date -u +%Y-%m-%dT%H:%MZ)."
  echo "Run with --rehearse to try the whole run now."
  exit 1
fi

step() { echo; echo "== $1 ($(date -u +%H:%M:%SZ))"; }
run() {  # run <log name> <command...>, showing the tail on failure
  local log="$LOGS/$1.log"; shift
  if ! "$@" > "$log" 2>&1; then
    echo "FAILED: $*"; echo "--- last lines of $log"; tail -20 "$log"; exit 1
  fi
  tail -3 "$log"
}

step "1. Graduate lists"
run graduates "$PY" launchlab/graduates.py

step "2. All study days present"
"$PY" - <<EOF
import sys; sys.path.insert(0, "launchlab")
from config import COHORT_DAYS
from graduates import VENUES, study_days, sample_path
days = study_days()   # after the freeze: all COHORT_DAYS days; in a rehearsal: up to yesterday
missing = [(v, str(d)) for v in VENUES for d in days if not sample_path(v, d).exists()]
print(f"{len(days)} launch days per venue, {days[0]}..{days[-1]}")
if missing:
    sys.exit(f"missing samples: {missing}")
if not $rehearse and len(days) != COHORT_DAYS:
    sys.exit(f"expected {COHORT_DAYS} days")
EOF

step "3. Dataset"
# The non-graduate group comes from data/young/ (ADR 0011), not data/registry/
young_last=$("$PY" -c "import json; print(max(json.loads(l)['run_at'] for l in open('data/young/runs.jsonl') if l.strip())[:16] + 'Z')")
echo "Latest non-graduate capture: $young_last"
run dataset "$PY" launchlab/build_dataset.py

step "4. Web data and parity fixtures"
run export_web "$PY" launchlab/export_web.py
run parity "$PY" tools/export_parity.py

step "5. Tests and build"
run pytest "$PY" -m pytest -q tests
run vitest bash -c "cd web && pnpm test"
run lint bash -c "cd web && pnpm lint"
run build bash -c "cd web && pnpm build"

step "6. Study memo (dry run)"
run memo bash -c "cd web && node scripts/write-study-memo.ts"

hash=$("$PY" -c "import json; print(json.load(open('web/data/study.json'))['study_hash'])")
echo
if (( rehearse )); then
  echo "Rehearsal passed. Study hash $hash is NOT the frozen hash; don't commit these outputs."
  echo "To put the files back: git checkout -- data/processed data/registry web/data web/tests/fixtures/parity"
  exit 0
fi
cat <<EOF
Freeze build passed. Study hash: $hash

Next, in order:
  1. Review: git status && git diff --stat
  2. Commit on a branch and open a PR: data/processed data/registry web/data web/tests/fixtures/parity
  3. After merge and deploy, write the memo from the team wallet:
       cd web && HELIUS_API_KEY=... node scripts/write-study-memo.ts --send --keypair <team keypair file>
  4. Commit web/data/study.json (memo_signature), fill the README memo line, redeploy
  5. tools/smoke.py <app url>
EOF
