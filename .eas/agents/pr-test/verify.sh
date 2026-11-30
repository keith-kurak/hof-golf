#!/usr/bin/env bash
# Aggregate job of .eas/workflows/agent-pr-test-ios.yaml: run the verifier and
# set the job outputs. Each value is one line, so it fits in the doc and
# comment Markdown.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

node .eas/agents/pr-test/verify.mjs
V="$PWD/agent-output/verdict.json"

field() { node -p "String(require('$V')['$1'] ?? '').replace(/\s+/g, ' ').slice(0, 1500)"; }
set-output verdict "$(field verdict)"
set-output ios "$(field ios)"
set-output reason "$(field reason)"
set-output summary "$(field summary)"
set-output untested "$(field untested)"
set-output session_url "$(field sessionUrl)"
set-output journeys "$(node -p "require('$V').journeys.map(j => '**' + j.scenario + '**: ' + j.result + '. Expected: ' + j.expected + ' Observed: ' + j.observed).join('<br>').replace(/\s+/g, ' ').slice(0, 4000) || 'none'")"
