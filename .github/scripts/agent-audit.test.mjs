import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, decision, measurements, publish, verifySource } from './agent-audit.mjs';

const url = 'https://calendar.example/booking';
const target = 'largest-contentful-paint';
const report = {
  requestedUrl: url,
  finalDisplayedUrl: url,
  audits: {
    [target]: { score: 0.44, numericValue: 4300 },
    'cumulative-layout-shift': { score: 1, numericValue: 0 },
    'total-blocking-time': { score: 1, numericValue: 25 },
    'network-requests': {
      details: { items: [{ resourceType: 'Document', url, statusCode: 200 }] },
    },
  },
};
const audit = measurements(report);
const answer = {
  target,
  summary: 'Высокий LCP',
  action: 'Проверить задержку ответа',
  duplicate: null,
};
function tracker() {
  const items = [];
  function save(fields) {
    const id = items.length + 1;
    const issue = {
      number: id,
      user: { login: 'github-actions[bot]' },
      html_url: `https://example.org/${id}`,
      ...fields,
    };
    items.push(issue);
    return issue;
  }
  return { items, save };
}

test('a new finding is actionable and replay does not change issues, even after closure', () => {
  const { items, save } = tracker();
  const result = publish(audit, decision(JSON.stringify(answer), audit), items, 'run-1', save);
  assert.match(result, /Создана задача/);
  assert.ok(result.includes(answer.action));
  const [issue] = items;
  assert.deepEqual(issue.labels, ['needs-triage']);
  for (const text of [url, '4300 мс', answer.summary, answer.action, 'run-1']) {
    assert.ok(issue.body.includes(text));
  }
  const original = issue.body;
  for (const state of ['open', 'closed']) {
    issue.state = state;
    const replay = publish(measurements(report), answer, items, 'run-2', save);
    assert.equal(items.length, 1);
    assert.equal(issue.body, original);
    assert.match(replay, /уже существует/);
    assert.match(replay, /run-2/);
  }
});

test('semantic duplicate must exist and a training issue cannot suppress a live one', () => {
  const { items, save } = tracker();
  const demo = measurements({ ...report, training: true });
  publish(demo, answer, items, 'demo', save);
  assert.match(items[0].title, /^\[Учебная\]/);
  assert.match(items[0].body, /Дефект приложения не подтверждён/);
  assert.throws(() => publish(audit, { ...answer, duplicate: 1 }, items, 'run', save));
  const existing = save({ title: 'Проблема LCP', body: url });
  const result = publish(audit, { ...answer, duplicate: existing.number }, items, 'run', save);
  assert.equal(items.length, 2);
  assert.match(result, /#2/);
});

test('healthy metrics produce no issue unless a material opportunity exists', () => {
  const clean = structuredClone(report);
  clean.audits[target] = { score: 1, numericValue: 1300 };
  const healthy = measurements(clean);
  const { items, save } = tracker();
  const response = JSON.stringify({
    target: null,
    action: null,
    duplicate: null,
    summary: 'Находок нет',
  });
  const result = publish(healthy, decision(response, healthy), items, 'run', save);
  assert.equal(items.length, 0);
  assert.match(result, /Находок нет/);
  clean.audits['unused-javascript'] = {
    id: 'unused-javascript',
    score: 0,
    metricSavings: { LCP: 300 },
  };
  assert.equal(measurements(clean).target, 'unused-javascript');
});

test('failed measurements or invalid model output cannot yield a successful audit', () => {
  assert.throws(() => measurements({ ...report, runtimeError: { message: 'timeout' } }));
  assert.throws(() => measurements({ ...report, finalDisplayedUrl: url + '/error' }));
  assert.throws(() => measurements({ ...report, audits: {} }));
  assert.throws(() => decision('invalid', audit));
  assert.throws(() => decision(JSON.stringify({ ...answer, target: 'invented' }), audit));
  assert.throws(() => decision(JSON.stringify({ ...answer, action: '' }), audit));
  assert.throws(() => decision(JSON.stringify(answer) + '\n{"type":"error"}', audit));
});

test('replay accepts only completed successful main audits', () => {
  const run = {
    path: '.github/workflows/agent-audit.yml',
    head_branch: 'main',
    event: 'schedule',
    conclusion: 'success',
  };
  verifySource(run);
  verifySource({ ...run, event: 'workflow_dispatch' });
  for (const change of [
    { path: 'ci.yml' },
    { head_branch: 'feature' },
    { event: 'pull_request' },
    { conclusion: 'failure' },
  ]) {
    assert.throws(() => verifySource({ ...run, ...change }));
  }
});

test('DeepSeek must return a decision for the measured target', async () => {
  const result = await analyze(audit, [], async (messages, json) => {
    assert.equal(json, true);
    assert.ok(messages.at(-1).content.includes(target));
    return JSON.stringify(answer);
  });
  assert.deepEqual(result, answer);
  await assert.rejects(
    analyze(audit, [], async () => {
      throw new Error('provider failed');
    }),
  );
  await assert.rejects(analyze(audit, [], async () => '{}'));
});
