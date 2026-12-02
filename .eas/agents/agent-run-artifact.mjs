// Download a sandbox artifact that an Agent Session (`type: agent` job)
// uploaded. The agent job has no text outputs, only `agent_run_id`. Each
// sandbox that the agent creates belongs to its agent run.
//
// Usage: node .eas/agents/agent-run-artifact.mjs <agent-run-id> <artifact-name> <output-file>
// Env: EXPO_TOKEN (every Expo Workflows job has it)
import { writeFile } from 'node:fs/promises';

const [agentRunId, name, outputFile] = process.argv.slice(2);
const token = process.env.EXPO_TOKEN;

if (!agentRunId || !name || !outputFile || !token) {
  console.error(
    'Usage: node agent-run-artifact.mjs <agent-run-id> <artifact-name> <output-file>, with EXPO_TOKEN set.'
  );
  process.exit(1);
}

const response = await fetch('https://api.expo.dev/graphql', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  body: JSON.stringify({
    query: `query($id: ID!) {
      agentRuns { byId(agentRunId: $id) { sandboxes { id createdAt artifacts { id name createdAt downloadUrl } } } }
    }`,
    variables: { id: agentRunId },
  }),
});
const result = await response.json();
if (!response.ok || result.errors) {
  console.error(`Expo returned ${response.status}: ${JSON.stringify(result.errors ?? result)}`);
  process.exit(1);
}

// The newest artifact with this name, from any sandbox of the agent run
const artifact = result.data.agentRuns.byId.sandboxes
  .flatMap(sandbox => sandbox.artifacts)
  .filter(item => item.name === name)
  .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  .pop();

if (!artifact) {
  console.error(`The agent run ${agentRunId} has no sandbox artifact named "${name}".`);
  process.exit(2);
}
if (!artifact.downloadUrl) {
  console.error(`The upload of the artifact ${artifact.id} did not finish.`);
  process.exit(2);
}

const download = await fetch(artifact.downloadUrl);
if (!download.ok) {
  console.error(`The download of the artifact ${artifact.id} returned ${download.status}.`);
  process.exit(1);
}
await writeFile(outputFile, Buffer.from(await download.arrayBuffer()));
console.log(`Downloaded the artifact ${artifact.id} to ${outputFile}.`);
