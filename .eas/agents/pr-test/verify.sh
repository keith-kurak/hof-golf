#!/usr/bin/env bash
# Aggregate job of .eas/workflows/agent-pr-test-ios.yaml: run the verifier and
# set the job outputs. Each value is one line, so it fits in the doc and
# comment Markdown.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
# EAS set-output fails on an empty value. Skip it: an unset output reads as
# empty in expressions.
put() { if [ -n "$2" ]; then set-output "$1" "$2"; fi; }

node .eas/agents/pr-test/verify.mjs
V="$PWD/agent-output/verdict.json"

field() { node -p "String(require('$V')['$1'] ?? '').replace(/\s+/g, ' ').slice(0, 1500)"; }
put verdict "$(field verdict)"
put ios "$(field ios)"
put reason "$(field reason)"
put summary "$(field summary)"
put untested "$(field untested)"
put session_url "$(field sessionUrl)"
put journeys "$(node -p "require('$V').journeys.map(j => '**' + j.scenario + '**: ' + j.result + '. Expected: ' + j.expected + ' Observed: ' + j.observed).join('<br>').replace(/\s+/g, ' ').slice(0, 4000) || 'none'")"
