import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagnose } from './agent-diagnostics.mjs';

test('extracts the failing task and the assertion context from a test log', () => {
  const log = [
    '\u001b[36m[frontend:test]\u001b[0m ❯ src/app/pages/admin/admin.spec.ts (8 tests | 1 failed)',
    '\u001b[36m[frontend:test]\u001b[0m × disables the create button while the create request is in flight',
    '\u001b[36m[frontend:test]\u001b[0m FAIL src/app/pages/admin/admin.spec.ts > Admin page > disables the create button',
    '\u001b[36m[frontend:test]\u001b[0m AssertionError: expected false to be true // Object.is equality',
    '\u001b[36m[frontend:test]\u001b[0m - Expected',
    '\u001b[36m[frontend:test]\u001b[0m + Received',
    '\u001b[36m[frontend:test]\u001b[0m ERROR task failed',
  ].join('\n');
  const result = diagnose(log);
  assert.deepEqual(result.tasks, ['frontend:test']);
  assert.match(result.excerpt, /AssertionError/);
  assert.match(result.excerpt, /admin\.spec\.ts:?/);
  assert.doesNotMatch(result.excerpt, /\u001b/);
  assert.equal(result.infra, false);
});

test('strips runner timestamps and recognizes an infrastructure failure', () => {
  const log = [
    '2026-12-14T06:24:16.211Z [backend:test] Npgsql.NpgsqlException: Failed to connect to 127.0.0.1:15432',
    '2026-12-14T06:24:16.212Z [backend:test] Connection refused',
    '2026-12-14T06:24:16.213Z [backend:test] ERROR task failed',
  ].join('\n');
  const result = diagnose(log);
  assert.equal(result.infra, true);
  assert.match(result.excerpt, /Failed to connect/);
  assert.doesNotMatch(result.excerpt, /2026-12-14T/);
});

test('a compiler or assertion error wins over an infrastructure-looking message', () => {
  const log = [
    '[frontend:build] error TS2322: Type string is not assignable to type number',
    '[frontend:build] Connection refused',
    '[frontend:build] ERROR task failed',
  ].join('\n');
  const result = diagnose(log);
  assert.equal(result.infra, false);
  assert.match(result.excerpt, /error TS2322/);
});

test('caps a long failure log and keeps the tail', () => {
  const lines = [];
  for (let index = 0; index < 1000; index++) lines.push(`[task] error line ${index}`);
  lines.push('[task] final marker');
  const result = diagnose(lines.join('\n'));
  assert.ok(result.excerpt.length <= 8000);
  assert.ok(result.excerpt.split('\n').length <= 82);
});

test('an empty log produces an empty diagnosis', () => {
  assert.deepEqual(diagnose(''), { tasks: [], excerpt: '', infra: false });
});
