import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { buildState, decide } from './agent-attempt.mjs';

const candidate = {
  attempt: 1,
  baseSha: 'a'.repeat(40),
  sha: 'b'.repeat(40),
  files: [['page.md', 'text']],
  result: { summary: 'Changed', risk: 'Low', rollback: 'Revert' },
  formatted: ['page.md'],
};

test('a state is green only without a failure and an infrastructure failure stops the loop', () => {
  assert.equal(buildState(candidate, null).outcome, 'success');
  assert.equal(
    buildState(candidate, { kind: 'check', tasks: ['test'], excerpt: 'x', infra: false }).outcome,
    'check_failed',
  );
  assert.equal(
    buildState(candidate, { kind: 'check', tasks: [], excerpt: 'refused', infra: true }).outcome,
    'infra',
  );
});

test('decide publishes the last green attempt', () => {
  const result = decide(
    [
      { attempt: 1, outcome: 'check_failed', state: 's1', sha: '1' },
      { attempt: 2, outcome: 'success', state: 's2', sha: '2' },
      { attempt: 3, outcome: '', state: '', sha: '' },
    ],
    { gate: 'success', budget: '' },
  );
  assert.deepEqual(result, {
    status: 'success',
    state: 's2',
    sha: '2',
    attempt: 2,
    ran: 2,
  });
});

test('decide reports the last failure or the failed model attempt', () => {
  assert.equal(
    decide(
      [
        { attempt: 1, outcome: 'check_failed', state: 's1', sha: '1' },
        { attempt: 2, outcome: 'check_failed', state: 's2', sha: '2' },
      ],
      { gate: 'success', budget: '' },
    ).status,
    'check_failed',
  );
  assert.deepEqual(
    decide([{ attempt: 1, outcome: 'timeout', state: '', sha: '' }], {
      gate: 'success',
      budget: '',
    }),
    { status: 'timeout', state: '', sha: '', attempt: 1, ran: 1 },
  );
});

test('decide preserves gate and budget stops', () => {
  assert.equal(decide([], { gate: 'failure', budget: '' }).status, 'infra');
  assert.equal(decide([], { gate: 'success', budget: 'false' }).status, 'limit_exhausted');
});

test('the result mode separates an unprepared attempt from a provider failure', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'agent-attempt-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = resolve('.github/scripts/agent-attempt.mjs');
  const output = join(root, 'output');
  const run = (env) =>
    execFileSync(process.execPath, [script, 'result'], {
      env: { ...process.env, GITHUB_OUTPUT: output, ATTEMPT: '2', ...env },
    });
  writeFileSync(output, '');
  run({ PREPARE: 'failure', MODEL: 'skipped' });
  assert.match(readFileSync(output, 'utf8'), /outcome=infra/);
  writeFileSync(output, '');
  run({ PREPARE: 'success', MODEL: 'failure', MODEL_REASON: 'timeout' });
  assert.match(readFileSync(output, 'utf8'), /outcome=timeout/);
  writeFileSync(output, '');
  run({ PREPARE: 'success', MODEL: 'success', VERIFY: 'success', STATE: 's2', OUTCOME: 'success' });
  const text = readFileSync(output, 'utf8');
  assert.match(text, /outcome=success/);
  assert.match(text, /state=s2/);
});

test('decide publishes a decision key, not a reserved status key', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'agent-attempt-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = resolve('.github/scripts/agent-attempt.mjs');
  const output = join(root, 'output');
  writeFileSync(output, '');
  execFileSync(process.execPath, [script, 'decide'], {
    env: {
      ...process.env,
      GITHUB_OUTPUT: output,
      GATE: 'success',
      A1_OUTCOME: 'success',
      A1_STATE: 's1',
      A1_SHA: '1',
    },
  });
  const text = readFileSync(output, 'utf8');
  // GitHub silently drops a job output named "status", so the workflow reads "decision".
  assert.match(text, /decision=success/);
  assert.doesNotMatch(text, /^status=/m);
  assert.match(text, /state=s1/);
  assert.match(text, /sha=1/);
  assert.match(text, /ran=1/);
});
