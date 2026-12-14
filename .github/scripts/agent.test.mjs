import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { budget } from './agent-budget.mjs';
import { admit, currentReview } from './agent-context.mjs';

const sha = 'a'.repeat(40);
const pr = {
  number: 42,
  state: 'open',
  draft: false,
  base: { repo: { id: 17 }, ref: 'main' },
  head: { repo: { id: 17 }, ref: 'feat/calendar', sha },
  user: { type: 'User', login: 'owner' },
};
const comment = {
  user: { type: 'User', login: 'owner' },
  author_association: 'OWNER',
  body: '/agent fix this',
};
const issuePayload = { repository: { id: 17 }, issue: { number: 42 }, comment };
const prPayload = { repository: { id: 17 }, pull_request: pr };
const get = async (path) =>
  path === 'pulls/42' ? pr : { permission: path.includes('/owner/') ? 'write' : 'read' };

test('a generic issue command cannot start implementation', async () => {
  assert.equal(await admit('command', 'issue_comment', issuePayload, get), null);
});

test('ordinary and inline commands resolve to the same PR budget and keep the inline event intact', async () => {
  const discussion = { ...issuePayload, issue: { number: 42, pull_request: {} } };
  const reviewComment = {
    ...comment,
    body: '/agent fix this',
    path: 'README.md',
    line: 20,
    diff_hunk: '@@',
  };
  const inline = { ...prPayload, comment: reviewComment };
  assert.deepEqual(await admit('command', 'issue_comment', discussion, get), {
    number: 42,
    sha,
    branch: pr.head.ref,
  });
  assert.deepEqual(await admit('command', 'pull_request_review_comment', inline, get), {
    number: 42,
    sha,
    branch: pr.head.ref,
  });
  assert.deepEqual(inline.comment, reviewComment);
});

test('text fragments, bot comments, read-only contributors and read-only rerun actors are rejected', async () => {
  const invalid = [
    { ...comment, body: 'The path /agent/config exists' },
    { ...comment, body: '/agent-example' },
    { ...comment, user: { ...comment.user, type: 'Bot' } },
    { ...comment, user: { ...comment.user, login: 'guest' } },
  ];
  for (const value of invalid) {
    assert.equal(
      await admit('command', 'issue_comment', { ...issuePayload, comment: value }, get),
      null,
    );
  }
  assert.equal(await admit('command', 'issue_comment', issuePayload, get, 'guest'), null);
});

test('review accepts trusted humans and rejects a bot or a fork', async () => {
  assert.deepEqual(await admit('review', 'pull_request', prPayload, get), { number: 42, sha });
  const human = { ...pr, user: { type: 'User', login: 'owner' } };
  const bot = { ...pr, user: { ...pr.user, type: 'Bot' } };
  const fork = { ...pr, head: { ...pr.head, repo: { id: 999 } } };
  assert.deepEqual(
    await admit('review', 'pull_request', prPayload, async (path) =>
      path === 'pulls/42' ? human : get(path),
    ),
    { number: 42, sha },
  );
  assert.equal(await admit('review', 'pull_request', prPayload, async () => bot), null);
  assert.equal(
    await admit('review', 'pull_request', { ...prPayload, pull_request: fork }, get),
    null,
  );
  assert.equal(
    await admit(
      'command',
      'pull_request_review_comment',
      { ...prPayload, comment },
      async (path) => (path === 'pulls/42' ? fork : get(path)),
    ),
    null,
  );
});

test('a draft, closed PR or stale SHA cannot receive a review', () => {
  assert.equal(currentReview(pr, pr, 17), true);
  assert.equal(currentReview({ ...pr, draft: true }, pr, 17), false);
  assert.equal(currentReview({ ...pr, state: 'closed' }, pr, 17), false);
  assert.equal(currentReview({ ...pr, head: { ...pr.head, sha: 'b'.repeat(40) } }, pr, 17), false);
});

function checkBudget(request, prior) {
  return budget(request, {
    current: async () => ({
      display_title: `Agent ${request.role} PR-${request.number}`,
      run_attempt: request.runAttempt,
    }),
    ...prior,
  });
}

function history(role, attempts, number = 42) {
  const name = `Agent ${role} PR-${number}`;
  return {
    runs: async () =>
      attempts.map((jobs, i) => ({ id: i + 1, run_attempt: jobs.length, display_title: name })),
    jobs: async (id, attempt) => [
      { name, status: 'completed', conclusion: attempts[id - 1][attempt - 1] },
    ],
  };
}

test('command limit allows three calls and stops the fourth; another PR starts fresh', async () => {
  const role = 'command';
  const prior = history(
    role,
    Array.from({ length: 3 }, () => ['success']),
  );
  for (let used = 0; used < 3; used++) {
    const limited = history(
      role,
      Array.from({ length: used }, () => ['success']),
    );
    assert.deepEqual(
      await checkBudget({ role, number: 42, runId: used + 1, runAttempt: 1 }, limited),
      {
        allowed: true,
        used,
        limit: 3,
      },
    );
  }
  assert.deepEqual(await checkBudget({ role, number: 42, runId: 4, runAttempt: 1 }, prior), {
    allowed: false,
    used: 3,
    limit: 3,
  });
  assert.deepEqual(await checkBudget({ role, number: 43, runId: 4, runAttempt: 1 }, prior), {
    allowed: true,
    used: 0,
    limit: 3,
  });
});

test('the sixth review for the same PR is denied across pushes, cancellation and retries', async () => {
  const role = 'review';
  const attempts = history(role, [
    ['cancelled'],
    ['timed_out', 'failure'],
    ['skipped'],
    ['success'],
    ['success', 'success'],
  ]);
  assert.deepEqual(await checkBudget({ role, number: 42, runId: 5, runAttempt: 2 }, attempts), {
    allowed: false,
    used: 5,
    limit: 5,
  });
});

test('an unfinished reservation fails closed; a queued job does not spend a slot yet', async () => {
  const request = { role: 'command', number: 42, runId: 2, runAttempt: 1 };
  let status = 'queued';
  const historySource = {
    runs: async () => [{ display_title: 'Agent command PR-42', id: 1, run_attempt: 1 }],
    jobs: async () => [{ status, name: 'Agent command PR-42' }],
  };
  assert.deepEqual(await checkBudget(request, historySource), { allowed: true, used: 0, limit: 3 });
  status = 'in_progress';
  await assert.rejects(checkBudget(request, historySource), /still active/);
  await assert.rejects(
    checkBudget(request, {
      runs: async () => {
        throw new Error('history unavailable');
      },
    }),
    /history unavailable/,
  );
});

test('a missing PR number in the Actions title fails closed before counting attempts', async () => {
  const request = { role: 'review', number: 42, runId: 1, runAttempt: 1 };
  await assert.rejects(
    checkBudget(request, {
      current: async () => ({ display_title: 'Agent review', run_attempt: 1 }),
    }),
    /does not match the budget identity/,
  );
});

test('a missing API key stops before executing the agent command and reports infra', () => {
  const directory = mkdtempSync(join(tmpdir(), 'agent-test-'));
  try {
    const output = join(directory, 'output');
    const result = spawnSync(
      'bash',
      ['.github/scripts/agent-invoke.sh', '10s', 'echo', 'started'],
      {
        env: { PATH: process.env.PATH, GITHUB_OUTPUT: output },
        encoding: 'utf8',
      },
    );
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(readFileSync(output, 'utf8'), 'reason=infra\n');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the browser check rejects a different SHA and always records the checked-out SHA', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'browser-head-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

  for (const [expected, status] of [
    [head, 0],
    ['0'.repeat(40), 1],
  ]) {
    const output = join(directory, `output-${status}`);
    const result = spawnSync('bash', ['.github/scripts/check-pr-head.sh'], {
      env: { ...process.env, EXPECTED_SHA: expected, GITHUB_OUTPUT: output },
      encoding: 'utf8',
    });
    assert.equal(result.status, status);
    assert.equal(readFileSync(output, 'utf8'), `sha=${head}\n`);
  }
});

test('the invocation reports timeout, tool preparation failure and agent failure', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'agent-timeout-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(join(directory, 'timeout'), '#!/bin/bash\nexit "$TEST_EXIT_CODE"\n', {
    mode: 0o700,
  });

  for (const [code, reason] of [
    [124, 'timeout'],
    [127, 'infra'],
    [1, 'agent_failed'],
  ]) {
    const output = join(directory, `output-${code}`);
    const result = spawnSync('bash', ['.github/scripts/agent-invoke.sh', '10s', 'agent'], {
      env: {
        PATH: `${directory}:${process.env.PATH}`,
        GITHUB_OUTPUT: output,
        DEEPSEEK_API_KEY: 'fixture',
        TEST_EXIT_CODE: String(code),
      },
      encoding: 'utf8',
    });
    assert.equal(result.status, code);
    assert.equal(readFileSync(output, 'utf8'), `reason=${reason}\n`);
  }
});

test('digest includes project rules and task metadata but no PRs, bodies or comments', async () => {
  const { digestPrompt } = await import('./agent-digest.mjs');
  const task = {
    number: 25,
    title: 'Button',
    labels: [{ name: 'needs-info' }],
    body: 'hidden body',
    comments: 'hidden comments',
    issue_dependencies_summary: { blocked_by: 1 },
  };
  const prompt = digestPrompt(
    [task, { ...task, number: 26, pull_request: {} }],
    'Focus on blockers',
  );
  assert.match(prompt, /Focus on blockers/);
  assert.match(prompt, /krasotun\/ai-for-developers-project-387/);
  assert.match(prompt, /\/agent implement-spec/);
  assert.match(prompt, /Domain Docs/);
  assert.doesNotMatch(prompt, /hidden body|hidden comments/);
  assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)), [
    { number: 25, title: 'Button', labels: ['needs-info'], blockers: 1 },
  ]);
});

test('PR commands require the exact mention, a trusted writer and a local branch', async () => {
  const discussion = { ...issuePayload, issue: { number: 42, pull_request: {} } };
  for (const change of [
    { body: '/agent-other' },
    { body: 'example /agent' },
    { author_association: 'NONE' },
    { user: { type: 'Bot', login: 'owner' } },
    { user: { type: 'User', login: 'guest' } },
  ]) {
    assert.equal(
      await admit(
        'command',
        'issue_comment',
        { ...discussion, comment: { ...comment, ...change } },
        get,
      ),
      null,
    );
  }
  assert.equal(
    await admit('command', 'issue_comment', discussion, async (path) =>
      path === 'pulls/42' ? { ...pr, head: { ...pr.head, repo: { id: 55 } } } : get(path),
    ),
    null,
  );
  assert.equal(await admit('command', 'issue_comment', discussion, get, 'guest'), null);
});

test('the fourth command stops even when GitHub prefixes reusable workflow jobs', async () => {
  const prior = history('command', [['success'], ['success'], ['success']]);
  prior.jobs = async () => [
    {
      name: 'Реализация · попытка 1 / Agent command PR-42',
      status: 'completed',
      conclusion: 'success',
    },
  ];
  const request = { role: 'command', number: 42, runId: 4, runAttempt: 1 };
  assert.deepEqual(await checkBudget(request, prior), { allowed: false, used: 3, limit: 3 });
});
