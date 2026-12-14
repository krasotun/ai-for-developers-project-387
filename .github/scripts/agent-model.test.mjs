import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { complete } from './agent-model.mjs';
import {
  applyChanges,
  implement,
  readFileList,
  worktreeChanges,
  writeTree,
} from './agent-changes.mjs';
import { prBody } from './agent-publish.mjs';

const result = {
  summary: 'Updated text',
  risk: 'Low',
  rollback: 'Revert',
  edits: [
    { path: 'page.md', before: 'hello', after: '$& literal' },
    { path: 'new/file.md', before: null, after: 'new file' },
    { path: 'old.md', before: 'old', after: null },
  ],
};

test('requests use the direct endpoint, JSON only when needed, and reject partial output', async (t) => {
  const previous = process.env.DEEPSEEK_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = previous;
  });
  process.env.DEEPSEEK_API_KEY = 'fixture';
  for (const json of [true, false]) {
    const content = await complete([], json, async (url, options) => {
      assert.equal(url, 'https://api.deepseek.com/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer fixture');
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'deepseek-flash');
      assert.equal(body.response_format?.type, json ? 'json_object' : undefined);
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: '{}' } }] });
    });
    assert.equal(content, '{}');
  }
  for (const response of [
    new Response('private', { status: 429 }),
    Response.json({ choices: [] }),
    Response.json({ choices: [{ finish_reason: 'length', message: { content: 'partial' } }] }),
    Response.json({ choices: [{ finish_reason: 'stop', message: { content: ' ' } }] }),
  ])
    await assert.rejects(
      complete([], true, async () => response),
      /Provider failed|incomplete/,
    );
});

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), 'agent-git-'));
  const previous = process.cwd();
  const env = { ...process.env };
  t.after(() => {
    process.chdir(previous);
    process.env = env;
    rmSync(root, { recursive: true, force: true });
  });
  const cwd = join(root, 'repo');
  mkdirSync(cwd);
  process.chdir(cwd);
  for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];
  process.env.RUNNER_TEMP = root;
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  git('init', '-q');
  writeFileSync('AGENTS.md', 'project rules');
  writeFileSync('page.md', 'hello world');
  writeFileSync('old.md', 'old');
  git('add', '.');
  git(
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@example.org',
    '-c',
    'core.hooksPath=/dev/null',
    'commit',
    '-qm',
    'fixture',
  );
  return { root, git, sha: git('rev-parse', 'HEAD') };
}

test('only committed files are readable and model replacements use literal text', async (t) => {
  const { git, sha } = repository(t);
  writeFileSync('page.md', 'private');
  const changes = await implement({ sha, skills: 'rules' }, async (messages) => {
    if (messages.length === 2) return JSON.stringify({ read: ['page.md'] });
    assert.equal(JSON.parse(messages.at(-1).content)[0].text, 'hello world');
    return JSON.stringify(result);
  });
  applyChanges(sha, changes);
  const tree = writeTree(sha, worktreeChanges(sha));
  assert.equal(git('show', tree + ':page.md'), '$& literal world');
  assert.equal(git('show', tree + ':new/file.md'), 'new file');
  assert.equal(git('ls-tree', tree, 'old.md'), '');
  assert.equal(git('write-tree'), git('rev-parse', 'HEAD^{tree}'));
  await assert.rejects(implement({ sha }, async () => JSON.stringify({ read: ['../private'] })));
  await assert.rejects(
    implement({ sha }, async () => JSON.stringify({ read: ['page.md'] })),
    /limit/,
  );
});

test('implementation requires reading sources before returning edits', async (t) => {
  const { sha } = repository(t);
  await assert.rejects(
    implement({ sha }, async () => JSON.stringify(result)),
    /Source check required/,
  );
});

test('a mismatched fragment is retried with the actual file text', async (t) => {
  const { git, sha } = repository(t);
  let calls = 0;
  const changes = await implement({ sha }, async (messages) => {
    calls++;
    if (calls === 1) return JSON.stringify({ read: ['page.md'] });
    if (calls === 2)
      return JSON.stringify({
        ...result,
        edits: [{ path: 'page.md', before: 'absent', after: 'x' }],
      });
    const problem = messages.at(-1).content;
    assert.match(problem, /Invalid edit \(page\.md\): before is not found/);
    assert.match(problem, /hello world/);
    return JSON.stringify({
      ...result,
      edits: [{ path: 'page.md', before: 'hello', after: 'hi' }],
    });
  });
  assert.equal(calls, 3);
  applyChanges(sha, changes);
  const tree = writeTree(sha, worktreeChanges(sha));
  assert.equal(git('show', tree + ':page.md'), 'hi world');
});

test('invalid and protected paths, ambiguous edits and unintended closing references fail closed', (t) => {
  const { sha } = repository(t);
  for (const path of [
    '../x',
    '/tmp/file',
    '.github/workflows/ci.yml',
    '.git/config',
    'mise.toml',
    'mise.lock',
    'page.md',
  ])
    assert.throws(
      () => applyChanges(sha, { ...result, edits: [{ path, before: null, after: 'new' }] }),
      /Invalid edit/,
    );
  assert.throws(
    () =>
      applyChanges(sha, { ...result, edits: [{ path: 'mise.toml', before: null, after: 'x' }] }),
    /path is protected/,
  );
  assert.throws(
    () => applyChanges(sha, { ...result, edits: [{ path: 'page.md', before: 'l', after: 'x' }] }),
    /Invalid edit \(page\.md\): before is ambiguous/,
  );
  assert.throws(
    () =>
      applyChanges(sha, { ...result, edits: [{ path: 'page.md', before: 'absent', after: 'x' }] }),
    /Invalid edit \(page\.md\): before is not found/,
  );
  assert.throws(() => applyChanges(sha, { ...result, summary: 'Closes #123' }));
  assert.throws(
    () =>
      readFileList([
        ['.github/workflows/ci.yml', 'replaced'],
        ['page.md', null, 'extra'],
      ]),
    /Invalid file list/,
  );
});

test('verification commits the normalized checkout and publication refuses a different SHA before network access', (t) => {
  const script = resolve('.github/scripts/agent-publish.mjs');
  const { root, git, sha } = repository(t);
  mkdirSync(join(root, 'artifact'));
  writeFileSync(join(root, 'artifact/changes.json'), JSON.stringify(result));
  const env = {
    ...process.env,
    BASE_SHA: sha,
    COMMAND_DATE: '2026-12-13T12:00:00Z',
    TARGET: '25',
    TICKETS: '#26, #27',
    HEAD_SHA: '',
    GITHUB_OUTPUT: join(root, 'output'),
    VERIFIED_SHA: '0'.repeat(40),
  };
  const run = (mode, extra = {}) =>
    execFileSync(process.execPath, [script, mode], { env: { ...env, ...extra } });
  run('apply');
  // The pipeline normalizes formatting between the model response and the commit.
  writeFileSync('page.md', '$& literal world\n');
  run('snapshot');
  const candidate = git('rev-parse', 'HEAD');
  assert.match(readFileSync(env.GITHUB_OUTPUT, 'utf8'), new RegExp('sha=' + candidate + '\\n'));
  assert.equal(git('show', candidate + ':page.md'), '$& literal world');
  assert.match(git('log', '-1', '--format=%B'), /Closes #26\n\nCloses #27/);
  assert.equal(git('status', '--porcelain'), '');
  run('state', { FIX_OUTCOME: 'success', CHECK_OUTCOME: 'success' });
  const state = JSON.parse(readFileSync(join(root, 'state.json'), 'utf8'));
  writeFileSync(join(root, 'artifact/state.json'), JSON.stringify(state));
  assert.equal(state.outcome, 'success');
  assert.equal(state.attempt, 1);
  assert.deepEqual(state.formatted, ['page.md']);
  assert.equal(state.result.summary, result.summary);
  assert.deepEqual(
    state.files.find(([path]) => path === 'page.md'),
    ['page.md', '$& literal world\n'],
  );
  assert.equal(git('status', '--porcelain'), '');
  run('snapshot');
  assert.equal(git('rev-parse', 'HEAD'), candidate);
  const rejected = spawnSync(process.execPath, [script, 'publish'], { env, encoding: 'utf8' });
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /Unverified change/);
  writeFileSync(
    join(root, 'artifact/state.json'),
    JSON.stringify({ ...state, files: [['.github/workflows/ci.yml', 'x']] }),
  );
  env.VERIFIED_SHA = state.sha;
  const tampered = spawnSync(process.execPath, [script, 'publish'], { env, encoding: 'utf8' });
  assert.notEqual(tampered.status, 0);
  assert.match(tampered.stderr, /Invalid file list/);
});

test('a repair attempt resumes the previous snapshot and commits on the original base', (t) => {
  const script = resolve('.github/scripts/agent-publish.mjs');
  const { root, git, sha } = repository(t);
  mkdirSync(join(root, 'artifact'));
  writeFileSync(join(root, 'artifact/changes.json'), JSON.stringify(result));
  const env = {
    ...process.env,
    BASE_SHA: sha,
    COMMAND_DATE: '2026-12-13T12:00:00Z',
    TARGET: '25',
    TICKETS: '#26, #27',
    HEAD_SHA: '',
    GITHUB_OUTPUT: join(root, 'output'),
  };
  const run = (mode, extra = {}) =>
    execFileSync(process.execPath, [script, mode], { env: { ...env, ...extra } });
  run('apply');
  writeFileSync('page.md', '$& literal world\n');
  run('snapshot');
  const first = git('rev-parse', 'HEAD');
  run('state', { FIX_OUTCOME: 'success', CHECK_OUTCOME: 'failure', CHECK_LOG: '' });
  const failure = JSON.parse(readFileSync(join(root, 'state.json'), 'utf8'));
  assert.equal(failure.outcome, 'check_failed');
  writeFileSync(join(root, 'artifact/state.json'), JSON.stringify(failure));
  writeFileSync(
    join(root, 'artifact/changes.json'),
    JSON.stringify({
      summary: 'Fixed the test',
      risk: 'Low',
      rollback: 'Revert',
      edits: [{ path: 'page.md', before: '$& literal world\n', after: 'fixed\n' }],
    }),
  );
  run('resume', { CANDIDATE_SHA: first, ATTEMPT: '2' });
  run('snapshot', { ATTEMPT: '2' });
  const second = git('rev-parse', 'HEAD');
  assert.equal(git('rev-parse', second + '^'), sha);
  assert.equal(git('show', second + ':page.md'), 'fixed');
  run('state', { ATTEMPT: '2', FIX_OUTCOME: 'success', CHECK_OUTCOME: 'success' });
  const state = JSON.parse(readFileSync(join(root, 'state.json'), 'utf8'));
  assert.equal(state.outcome, 'success');
  assert.equal(state.attempt, 2);
  assert.equal(state.sha, second);
});

test('a formatter change outside the model edits still fails before the commit', (t) => {
  const script = resolve('.github/scripts/agent-publish.mjs');
  const { root, git, sha } = repository(t);
  mkdirSync(join(root, 'artifact'));
  writeFileSync(join(root, 'artifact/changes.json'), JSON.stringify(result));
  const env = {
    ...process.env,
    BASE_SHA: sha,
    GITHUB_OUTPUT: join(root, 'output'),
  };
  execFileSync(process.execPath, [script, 'apply'], { env });
  mkdirSync('.github', { recursive: true });
  writeFileSync('.github/leak.yml', 'changed');
  const failed = spawnSync(process.execPath, [script, 'snapshot'], { env, encoding: 'utf8' });
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /Invalid file list/);
  assert.equal(git('log', '-1', '--format=%s'), 'fixture');
});

test('PR carries the specification, human approval, ticket closures, attempt and checked SHA', () => {
  const text = prBody(
    readFileSync('.github/pull_request_template.md', 'utf8'),
    { number: 25, approval: 'https://example.org/approval', tickets: '#26, #27' },
    result,
    'abc123',
    'run',
    { attempt: 2, formatted: ['page.md', 'new/file.md'] },
  );
  for (const field of [
    'Спецификация — #25',
    'Согласование человеком — https://example.org/approval',
    'Связанные тикеты — #26, #27',
    'Closes #26\nCloses #27',
    'abc123',
    'Попытка 2 из 3',
    'Форматтер изменил файлов: 2',
    result.summary,
    result.risk,
    result.rollback,
  ])
    assert.ok(text.includes(field), field);
});

test('PR publication updates only the admitted branch and rejects a concurrent push', (t) => {
  const script = resolve('.github/scripts/agent-publish.mjs');
  const { root, git, sha } = repository(t);
  const remote = join(root, 'remote.git');
  git('init', '--bare', '-q', remote);
  git('remote', 'add', 'origin', remote);
  git('push', '-q', 'origin', sha + ':refs/heads/feature');
  const comment = {
    id: 10,
    body: '/agent fix',
    user: { id: 1, type: 'User', login: 'owner' },
    author_association: 'OWNER',
  };
  const payload = { repository: { id: 1 }, issue: { number: 25, pull_request: {} }, comment };
  const pr = {
    number: 25,
    state: 'open',
    base: { repo: { id: 1 }, ref: 'main' },
    head: { repo: { id: 1 }, sha, ref: 'feature' },
  };
  writeFileSync(join(root, 'event.json'), JSON.stringify(payload));
  writeFileSync(
    join(root, 'gh'),
    [
      '#!/bin/sh',
      'case "$*" in',
      'auth*) exit 0;;',
      '*collaborators*) echo \'{"permission":"write"}\';;',
      "*pulls/25) echo '" + JSON.stringify(pr) + "';;",
      "*issues/comments/10) echo '" + JSON.stringify(comment) + "';;",
      '*) exit 2;;',
      'esac',
    ].join('\n'),
    { mode: 0o700 },
  );
  mkdirSync(join(root, 'artifact'));
  writeFileSync(join(root, 'artifact/changes.json'), JSON.stringify(result));
  const env = {
    ...process.env,
    PATH: root + ':' + process.env.PATH,
    BASE_SHA: sha,
    HEAD_SHA: sha,
    TARGET: '25',
    COMMAND_DATE: '2026-12-13T12:00:00Z',
    TICKETS: '',
    BRANCH: 'feature',
    APPROVAL: '',
    GITHUB_EVENT_PATH: join(root, 'event.json'),
    GITHUB_EVENT_NAME: 'issue_comment',
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_RUN_ATTEMPT: '1',
    GITHUB_OUTPUT: join(root, 'output'),
  };
  const run = (mode, extra = {}) =>
    execFileSync(process.execPath, [script, mode], { env: { ...env, ...extra } });
  run('apply');
  run('snapshot');
  run('state', { FIX_OUTCOME: 'success', CHECK_OUTCOME: 'success' });
  writeFileSync(join(root, 'artifact/state.json'), readFileSync(join(root, 'state.json'), 'utf8'));
  env.VERIFIED_SHA = git('rev-parse', 'HEAD');
  run('publish');
  assert.equal(git('--git-dir=' + remote, 'rev-parse', 'feature'), env.VERIFIED_SHA);
  git('push', '-q', 'origin', env.VERIFIED_SHA + ':refs/heads/another');
  const newer = git(
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@example.org',
    'commit-tree',
    'HEAD^{tree}',
    '-p',
    'HEAD',
    '-m',
    'later',
  );
  git('push', '-q', 'origin', newer + ':refs/heads/feature');
  const stale = spawnSync(process.execPath, [script, 'publish'], { env, encoding: 'utf8' });
  assert.notEqual(stale.status, 0);
  assert.equal(git('--git-dir=' + remote, 'rev-parse', 'feature'), newer);
});
