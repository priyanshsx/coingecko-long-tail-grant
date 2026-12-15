#!/bin/bash
# Runs the non-graduate collector (ADR 0011) from a scheduler such as launchd.
# Stops doing anything once the freeze (2026-12-15 00:00 UTC) has passed.
set -euo pipefail

FREEZE_EPOCH=1797292800   # 2026-12-15T00:00:00Z
REPO="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$(date -u +%s)" -ge "$FREEZE_EPOCH" ]; then
  echo "$(date -u +%FT%TZ) past the freeze, not collecting"
  exit 0
fi

cd "$REPO"
echo "$(date -u +%FT%TZ) collecting"
"$REPO/.venv/bin/python" launchlab/collect_young.py
