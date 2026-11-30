#!/usr/bin/env bash
# Plan job of .eas/workflows/agent-pr-test-ios.yaml: pin the head and base
# commits, select scenarios with plan.mjs, and set the job outputs.
# Env: PR_BASE_SHA (empty on a manual run), BASE_REF.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

set-output started_at "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
  git fetch --quiet --unshallow origin || true
fi
HEAD_SHA=$(git rev-parse HEAD)
if [ -n "${PR_BASE_SHA:-}" ]; then
  git cat-file -e "$PR_BASE_SHA^{commit}" 2>/dev/null || git fetch --quiet origin "$PR_BASE_SHA"
  BASE_TIP="$PR_BASE_SHA"
else
  git fetch --quiet origin "${BASE_REF:-main}"
  BASE_TIP=$(git rev-parse FETCH_HEAD)
fi
# Compare with the merge base, so commits on the base branch that the PR does
# not have are not in the diff.
BASE_SHA=$(git merge-base "$BASE_TIP" "$HEAD_SHA")
echo "head $HEAD_SHA, base $BASE_SHA (merge base with $BASE_TIP)"

P=/tmp/plan.json
node .eas/agents/pr-test/plan.mjs --base "$BASE_SHA" --head "$HEAD_SHA" --out "$P"

out() { node -p "const p = require('$P'); $1"; }
set-output status "$(out 'p.status')"
set-output head "$HEAD_SHA"
set-output base "$BASE_SHA"
set-output diff_sha256 "$(out 'p.diffSha256')"
set-output selected "$(out "p.selected.map(s => s.id).join(',')")"
set-output scenarios "$(out "p.selected.map((s, i) => '(' + (i + 1) + ') ' + s.id + '. Journey: ' + s.journey + ' Expected: ' + s.expected).join(' ')")"
set-output excluded "$(out "p.excluded.map(e => e.id + ' (' + e.reason + ')').join(', ') || 'none'")"
set-output changed "$(out "(p.changedPaths.slice(0, 40).join(', ') + (p.changedPaths.length > 40 ? ', and ' + (p.changedPaths.length - 40) + ' more' : '')) || 'none'")"
set-output unsupported "$(out "p.unsupportedPaths.slice(0, 20).join(', ')")"
