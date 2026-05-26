#!/usr/bin/env bash
# Copy the canonical design-system from packages/pi-plan-html into packages/plan-html-cli
# so both publish-paths render identically.
#
# Run before every release. Use as a pre-publish step.
# CI also runs this then fails if `git diff` is non-empty afterwards.

set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
SRC="$ROOT/packages/pi-plan-html/design-system"
DST="$ROOT/packages/plan-html-cli/design-system"

if [[ ! -d "$SRC" ]]; then
  echo "✗ source design-system not found: $SRC" >&2
  exit 1
fi

rm -rf "$DST"
mkdir -p "$DST"
cp -R "$SRC/." "$DST/"

# Verify result
diff -rq "$SRC" "$DST" >/dev/null && echo "✓ design-system synced into plan-html-cli/"
