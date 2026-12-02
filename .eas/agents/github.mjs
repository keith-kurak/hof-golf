import { readFile } from 'node:fs/promises';

const repository = process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN;

if (!repository || !token) {
  console.error(
    'GITHUB_REPOSITORY or GITHUB_TOKEN is not set. Add both to the preview environment of the Expo Services project.'
  );
  process.exit(1);
}

async function request(method, path, body) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'x-github-api-version': '2022-11-28',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    throw new Error(
      `GitHub returned ${response.status} for ${method} ${path}: ${await response.text()}\nCheck that GITHUB_TOKEN can read and write contents, issues, and pull requests in ${repository}.`
    );
  }
  return response.json();
}

const repo = `/repos/${repository}`;
const [command, ...args] = process.argv.slice(2);

switch (command) {
  case 'issue': {
    const issue = await request('GET', `${repo}/issues/${args[0]}`);
    const comments = await request('GET', `${repo}/issues/${args[0]}/comments?per_page=50`);
    console.log(
      JSON.stringify(
        {
          title: issue.title,
          body: issue.body,
          comments: comments
            .filter(comment =>
              ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(comment.author_association)
            )
            .map(comment => comment.body),
        },
        null,
        2
      )
    );
    break;
  }
  case 'comment': {
    await request('POST', `${repo}/issues/${args[0]}/comments`, {
      body: await readFile(args[1], 'utf8'),
    });
    break;
  }
  case 'open-pull-request': {
    const [branch, title, bodyFile] = args;
    const owner = repository.split('/')[0];
    const open = await request('GET', `${repo}/pulls?state=open&head=${owner}:${branch}`);
    if (open.length > 0) {
      console.log(open[0].html_url);
      break;
    }
    const { default_branch: base } = await request('GET', repo);
    const pullRequest = await request('POST', `${repo}/pulls`, {
      head: branch,
      base,
      title,
      body: await readFile(bodyFile, 'utf8'),
    });
    console.log(pullRequest.html_url);
    break;
  }
  case 'author-email': {
    const user = await request('GET', '/user');
    console.log(`${user.id}+${user.login}@users.noreply.github.com`);
    break;
  }
  case 'observe-error-issue': {
    // Opens an issue for a new Expo Observe error group. The values come from
    // the observe.event context (see .eas/workflows/observe-error-to-issue.yml).
    const e = name => process.env[name] || '';
    const fingerprint = e('OBSERVE_FINGERPRINT');
    const label = 'observe-error';
    // The same fingerprint can start a run in each environment. Comment on the
    // open issue for it instead of opening a second one.
    const marker = `<!-- observe-fingerprint: ${fingerprint} -->`;
    const open = await request(
      'GET',
      `${repo}/issues?state=open&labels=${label}&per_page=100`
    );
    const existing = open.find(issue => issue.body?.includes(marker));
    const details = [
      `- Severity: ${e('OBSERVE_SEVERITY') || 'unknown'}`,
      `- Environment: ${e('OBSERVE_ENVIRONMENT') || 'unknown'}`,
      `- Platform: ${e('OBSERVE_PLATFORM') || 'unknown'}${e('OBSERVE_DEVICE_OS') ? ` (${e('OBSERVE_DEVICE_OS')})` : ''}`,
      `- First occurrence: ${e('OBSERVE_OCCURRED_AT')} (ID \`${e('OBSERVE_ERROR_ID')}\`)`,
      `- Fingerprint: \`${fingerprint}\``,
    ].join('\n');
    const links = [
      `[Expo Observe errors](${e('OBSERVE_DASHBOARD_URL')}) (stack trace and occurrences)`,
      e('WORKFLOW_URL') && `[Workflow run](${e('WORKFLOW_URL')})`,
    ]
      .filter(Boolean)
      .join(' · ');
    if (existing) {
      await request('POST', `${repo}/issues/${existing.number}/comments`, {
        body: `The same error is new in another environment.\n\n${details}\n\n${links}`,
      });
      console.log(existing.html_url);
      break;
    }
    const type = e('OBSERVE_EXCEPTION_TYPE') || 'Error';
    const message = e('OBSERVE_EXCEPTION_MESSAGE');
    const summary = message ? `${type}: ${message}` : type;
    const title = summary.length > 200 ? `${summary.slice(0, 199)}…` : summary;
    const body = [
      marker,
      'Expo Observe found a new error group.',
      '',
      '```',
      summary,
      '```',
      '',
      details,
      '',
      links,
    ].join('\n');
    const issue = await request('POST', `${repo}/issues`, {
      title,
      body,
      labels: [label],
    });
    console.log(issue.html_url);
    break;
  }
  default:
    console.error(
      `Unknown command "${command}". Use issue, comment, open-pull-request, author-email, or observe-error-issue.`
    );
    process.exit(1);
}
