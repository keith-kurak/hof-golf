#!/usr/bin/env node
// Deterministic test plan for .eas/workflows/agent-pr-test-ios.yaml.
//
// Reads the diff between two pinned commits and maps each changed path to
// scenarios with policy.json (first matching rule wins). No model is involved,
// so the plan cannot redefine what a pass means.
//
//   node .eas/agents/pr-test/plan.mjs --base <sha> --head <sha> --out plan.json
//   node .eas/agents/pr-test/plan.mjs --paths a.tsx,b.md   (dry run, no git)
//
// status in the result:
//   DEVICE     selected scenarios need a device test
//   NO_DEVICE  every changed path matched a skip rule: no device test needed
//   NEEDS_HUMAN a changed path matched no rule, or the diff is empty
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, arg, i, all) => {
    if (arg.startsWith('--')) acc.push([arg.slice(2), all[i + 1]]);
    return acc;
  }, []),
);

const policy = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'policy.json'), 'utf8'),
);

// Glob to RegExp: ** crosses directories, * does not. Other characters are literal.
function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      i++;
      if (glob[i + 1] === '/') {
        i++;
        re += '(?:.*/)?';
      } else {
        re += '.*';
      }
    } else if (c === '*') {
      re += '[^/]*';
    } else {
      re += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

const rules = policy.rules.map((rule) => ({ ...rule, regexps: rule.match.map(globToRegExp) }));

function classify(path) {
  const rule = rules.find((r) => r.regexps.some((re) => re.test(path)));
  if (!rule) return { path, kind: 'unsupported' };
  if (rule.skip) return { path, kind: 'skip', reason: rule.skip };
  return { path, kind: 'device', scenarios: rule.scenarios };
}

let paths;
let diffSha256 = '';
if (args.paths !== undefined) {
  paths = args.paths.split(',').filter(Boolean);
} else {
  const { base, head } = args;
  if (!/^[0-9a-f]{40}$/.test(base ?? '') || !/^[0-9a-f]{40}$/.test(head ?? '')) {
    console.error('Pass --base and --head as full 40-character commit SHAs.');
    process.exit(1);
  }
  const diff = execFileSync('git', ['diff', '--no-color', '--no-ext-diff', base, head], {
    maxBuffer: 512 * 1024 * 1024,
  });
  diffSha256 = createHash('sha256').update(diff).digest('hex');
  // Renames count as a delete of the old path and an add of the new path.
  paths = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, head], {
    maxBuffer: 64 * 1024 * 1024,
  })
    .toString('utf8')
    .split('\0')
    .filter(Boolean);
}

const classified = paths.map(classify);
const unsupported = classified.filter((c) => c.kind === 'unsupported').map((c) => c.path);

// Scenarios in policy order, so the cap keeps the same ones on every run.
const wanted = new Set(classified.flatMap((c) => c.scenarios ?? []));
const ordered = Object.keys(policy.scenarios).filter((id) => wanted.has(id));
const selected = ordered.slice(0, policy.maxScenarios);
const overBudget = ordered.slice(policy.maxScenarios);
const excluded = Object.keys(policy.scenarios)
  .filter((id) => !wanted.has(id))
  .map((id) => ({ id, reason: 'no changed path maps to it' }))
  .concat(overBudget.map((id) => ({ id, reason: `over the limit of ${policy.maxScenarios} scenarios` })));

let status;
if (paths.length === 0) status = 'NEEDS_HUMAN';
else if (unsupported.length > 0) status = 'NEEDS_HUMAN';
else if (selected.length === 0) status = 'NO_DEVICE';
else status = 'DEVICE';

const plan = {
  base: args.base ?? null,
  head: args.head ?? null,
  diffSha256,
  changedPaths: paths,
  unsupportedPaths: unsupported,
  status,
  selected: selected.map((id) => ({ id, ...policy.scenarios[id] })),
  excluded,
};

const json = JSON.stringify(plan, null, 2);
if (args.out) writeFileSync(args.out, json + '\n');
console.log(json);
