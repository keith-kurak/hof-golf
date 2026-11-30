#!/usr/bin/env node
// Publish the evidence page for an Agent Session run, for the `evidence` job
// of .eas/workflows/agent-pr-test-ios.yaml.
//
// The agent job has no text outputs, so this reads the agent run's log:
//   - the agent's final message is the report (line 1: PASS or FAIL)
//   - the simulator_start result has the simulator session ID
// Then it runs eas-simulator-evidence on that session and deploys the page to
// EAS Hosting at https://hofgolf--pr-<PR>.expo.app.
//
// Env: EXPO_TOKEN, AGENT_RUN_ID, BUILD_ID, PR (a PR number, or "manual")
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

const { EXPO_TOKEN, AGENT_RUN_ID, BUILD_ID, PR } = process.env;
const DIR = 'evidence';

const res = await fetch('https://api.expo.dev/graphql', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${EXPO_TOKEN}` },
  body: JSON.stringify({
    query: 'query($id: ID!) { agentRuns { byId(agentRunId: $id) { turtleJobRun { logFileUrls } } } }',
    variables: { id: AGENT_RUN_ID },
  }),
});
const urls = (await res.json()).data.agentRuns.byId.turtleJobRun.logFileUrls;

// The log files are brotli-compressed JSON lines.
let text = '';
for (const url of urls) {
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  try {
    text += brotliDecompressSync(buf).toString();
  } catch {
    text += buf.toString();
  }
}
const msgs = text.split('\n').map((line) => {
  try {
    return JSON.parse(line).msg ?? '';
  } catch {
    return '';
  }
});

mkdirSync(DIR, { recursive: true });
const report = msgs.filter((m) => m.startsWith('Agent: ')).pop()?.slice(7).trim() ?? '';
const verdict = /^(PASS|FAIL)\b/.test(report)
  ? `${report}\n`
  : `INCONCLUSIVE: the agent did not report a verdict.\n\n${report}\n`;
writeFileSync(`${DIR}/verdict.md`, verdict);
console.log(verdict.split('\n')[0]);

// The first result with a simulatorSessionId is the simulator_start result.
// Do not take the next result after the call: results can arrive out of order.
const session = msgs.join('\n').match(/"simulatorSessionId"\s*:\s*"([^"]+)"/)?.[1];
if (!session) {
  console.error('The agent started no simulator session.');
  process.exit(1);
}
console.log(`Session: ${session}`);

execFileSync(
  'npx',
  [
    '--yes', 'eas-simulator-evidence@latest', 'run', DIR,
    '--session', session,
    '--screenshots',
    '--subject', `PR #${PR}`,
    '--verdict-file', `${DIR}/verdict.md`,
    '--build-id', BUILD_ID,
    '--agent', 'Claude',
    '--deploy-alias', `pr-${PR}`,
    '--url', `https://hofgolf--pr-${PR}.expo.app`,
  ],
  { stdio: 'inherit' },
);
