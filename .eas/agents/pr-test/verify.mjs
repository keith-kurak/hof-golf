#!/usr/bin/env node
// Trusted evidence verifier for .eas/workflows/agent-pr-test-ios.yaml.
//
// The agent job has no outputs. The agent uploads its JSON report and its
// screenshots as sandbox artifacts. This script finds them with the EAS
// GraphQL API, checks them against the pinned plan, and writes the verdict.
// The model's prose never goes to the gate directly.
//
// Environment (all set by the aggregate job):
//   EXPO_TOKEN, APP_ID, WORKFLOW_RUN_ID, REPORT_NAME, BUILD_ID, AGENT_STATUS,
//   PLAN_JOB_STATUS,
//   PLAN_STATUS, PLAN_SELECTED (comma list), PLAN_HEAD, PLAN_BASE,
//   PLAN_DIFF_SHA256, PLAN_STARTED_AT, PLAN_UNSUPPORTED
//
// Writes agent-output/verdict.json and agent-output/evidence/*.
// verdict: PASS | FAIL | INCOMPLETE
// ios:     PASS | FAIL | INCOMPLETE | SKIPPED | NOT_RUN
import { mkdirSync, writeFileSync } from 'node:fs';

const env = process.env;
const OUT_DIR = 'agent-output';
const EVIDENCE_DIR = `${OUT_DIR}/evidence`;
const MAX_REPORT_BYTES = 1024 * 1024;
const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const REPORT_VERDICTS = ['PASS', 'FAIL', 'BLOCKED'];

mkdirSync(EVIDENCE_DIR, { recursive: true });

function finish(result) {
  const out = {
    verdict: result.verdict,
    ios: result.ios,
    reason: result.reason ?? '',
    sessionUrl: result.report?.session_url ?? '',
    summary: result.report?.summary ?? '',
    untested: result.report?.untested ?? '',
    journeys: result.report?.journeys ?? [],
  };
  writeFileSync(`${OUT_DIR}/verdict.json`, JSON.stringify(out, null, 2) + '\n');
  console.log(JSON.stringify(out, null, 2));
}

// Evidence that is missing or does not match the run never becomes a pass.
function incomplete(reason, report) {
  finish({ verdict: 'INCOMPLETE', ios: 'INCOMPLETE', reason, report });
}

async function graphql(query, variables) {
  const res = await fetch('https://api.expo.dev/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.EXPO_TOKEN}` },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) {
    throw new Error(`GraphQL ${res.status}: ${JSON.stringify(body.errors ?? body).slice(0, 500)}`);
  }
  return body.data;
}

async function download(url, maxBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download returned ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error(`file is ${buf.length} bytes, over ${maxBytes}`);
  return buf;
}

const SANDBOXES = `
  query Sandboxes($appId: ID!) {
    sandboxes {
      byAppIdPaginated(appId: $appId, first: 50) {
        edges { node { id createdAt status artifacts { id name filename fileSizeBytes downloadUrl createdAt } } }
      }
    }
  }`;

async function main() {
  const status = env.PLAN_STATUS ?? '';
  const selected = (env.PLAN_SELECTED ?? '').split(',').filter(Boolean);

  // Outputs of a plan job that failed part way can look valid. Use none of them.
  if (env.PLAN_JOB_STATUS !== 'success') {
    return incomplete(`The plan job did not complete successfully (status "${env.PLAN_JOB_STATUS || 'unknown'}").`);
  }

  if (status === 'NEEDS_HUMAN') {
    return finish({
      verdict: 'INCOMPLETE',
      ios: 'NOT_RUN',
      reason: `The policy has no scenario for these paths, so a person must plan the test: ${env.PLAN_UNSUPPORTED || '(empty diff)'}`,
    });
  }
  if (status === 'NO_DEVICE') {
    if (env.AGENT_STATUS && env.AGENT_STATUS !== 'skipped') {
      return incomplete(`The plan needs no device test, but the agent job status is "${env.AGENT_STATUS}".`);
    }
    return finish({
      verdict: 'PASS',
      ios: 'SKIPPED',
      reason: 'Not tested on the simulator: this PR changes no app files (only docs, CI, tests, or web-only files, per .eas/agents/pr-test/policy.json).',
    });
  }
  if (status !== 'DEVICE' || selected.length === 0) {
    return incomplete('The plan job did not produce a valid plan.');
  }
  if (env.AGENT_STATUS !== 'success') {
    return incomplete(`The agent job did not complete successfully (status "${env.AGENT_STATUS || 'unknown'}").`);
  }

  const windowStart = Date.parse(env.PLAN_STARTED_AT ?? '');
  if (Number.isNaN(windowStart)) return incomplete('The plan job did not record its start time.');

  const data = await graphql(SANDBOXES, { appId: env.APP_ID });
  const sandboxes = data.sandboxes.byAppIdPaginated.edges
    .map((e) => e.node)
    .filter((s) => Date.parse(s.createdAt) >= windowStart);
  const matches = sandboxes.flatMap((s) =>
    s.artifacts.filter((a) => a.name === env.REPORT_NAME).map((a) => ({ sandbox: s, artifact: a })),
  );
  if (matches.length !== 1) {
    return incomplete(
      `Expected exactly one report artifact named ${env.REPORT_NAME} in this run's time window, found ${matches.length}.`,
    );
  }
  const { sandbox, artifact } = matches[0];
  if (!artifact.downloadUrl) return incomplete('The report artifact did not finish its upload.');

  let report;
  try {
    report = JSON.parse((await download(artifact.downloadUrl, MAX_REPORT_BYTES)).toString('utf8'));
  } catch (e) {
    return incomplete(`The report is not valid JSON: ${e.message}`);
  }
  writeFileSync(`${EVIDENCE_DIR}/report.json`, JSON.stringify(report, null, 2) + '\n');

  // The report must name this exact run, revision, diff, and build.
  const expected = {
    platform: 'ios',
    workflow_run_id: env.WORKFLOW_RUN_ID,
    head_sha: env.PLAN_HEAD,
    base_sha: env.PLAN_BASE,
    diff_sha256: env.PLAN_DIFF_SHA256,
    build_id: env.BUILD_ID,
  };
  for (const [key, value] of Object.entries(expected)) {
    if (report[key] !== value) {
      return incomplete(`The report has ${key}=${JSON.stringify(report[key])}, expected ${JSON.stringify(value)}.`, report);
    }
  }
  if (!REPORT_VERDICTS.includes(report.verdict)) {
    return incomplete(`The report verdict ${JSON.stringify(report.verdict)} is not PASS, FAIL, or BLOCKED.`, report);
  }
  if (!Array.isArray(report.journeys)) return incomplete('The report has no journeys list.', report);

  const tested = new Set(report.journeys.map((j) => j.scenario));
  const extra = [...tested].filter((id) => !selected.includes(id));
  if (extra.length) return incomplete(`The report has scenarios that the plan did not select: ${extra.join(', ')}.`, report);

  // Each listed screenshot must be a PNG artifact of the same sandbox.
  const byName = new Map(sandbox.artifacts.map((a) => [a.name, a]));
  for (const journey of report.journeys) {
    if (!['PASS', 'FAIL', 'BLOCKED'].includes(journey.result)) {
      return incomplete(`Journey ${journey.scenario} has result ${JSON.stringify(journey.result)}.`, report);
    }
    for (const name of journey.screenshots ?? []) {
      const shot = byName.get(name);
      if (!shot?.downloadUrl) return incomplete(`Screenshot ${name} is not an uploaded artifact of the report's sandbox.`, report);
      if ((shot.fileSizeBytes ?? 0) > MAX_SCREENSHOT_BYTES) return incomplete(`Screenshot ${name} is too large.`, report);
      let buf;
      try {
        buf = await download(shot.downloadUrl, MAX_SCREENSHOT_BYTES);
      } catch (e) {
        return incomplete(`Screenshot ${name}: ${e.message}`, report);
      }
      if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) return incomplete(`Screenshot ${name} is not a PNG file.`, report);
      writeFileSync(`${EVIDENCE_DIR}/${name.replace(/[^\w.-]/g, '_')}`, buf);
    }
  }

  if (report.verdict === 'BLOCKED') {
    return finish({ verdict: 'INCOMPLETE', ios: 'INCOMPLETE', reason: 'The agent reported BLOCKED.', report });
  }
  if (report.verdict === 'FAIL') {
    if (!report.journeys.some((j) => j.result === 'FAIL')) {
      return incomplete('The report says FAIL, but no journey failed.', report);
    }
    return finish({ verdict: 'FAIL', ios: 'FAIL', reason: 'An app assertion failed.', report });
  }

  // PASS needs every selected scenario tested, passed, and backed by a screenshot.
  const missing = selected.filter((id) => !tested.has(id));
  if (missing.length) return incomplete(`The report says PASS but did not test: ${missing.join(', ')}.`, report);
  const weak = report.journeys.filter((j) => j.result !== 'PASS' || !(j.screenshots ?? []).length);
  if (weak.length) {
    return incomplete(`The report says PASS, but these journeys did not pass with a screenshot: ${weak.map((j) => j.scenario).join(', ')}.`, report);
  }
  return finish({ verdict: 'PASS', ios: 'PASS', reason: 'Each selected scenario passed with screenshot evidence.', report });
}

main().catch((e) => incomplete(`The verifier failed: ${e.message}`));
