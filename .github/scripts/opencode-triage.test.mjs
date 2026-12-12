import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cliLogMessage,
  context,
  decision,
  failureMessage,
  modelDiagnostics,
  prompt,
  publish,
} from './opencode-triage.mjs';
import { issueRoute } from './opencode-issues.mjs';

const user = { id: 7, type: 'User', login: 'author' };
const issue = {
  number: 25,
  title: 'Цвет кнопки',
  body: 'Поменять цвет',
  user,
  state: 'open',
  author_association: 'OWNER',
  labels: [{ name: 'needs-info' }, { name: 'frontend' }],
};
const reply = {
  id: 10,
  author_association: 'OWNER',
  user,
  body: '/oc\nСделать голубой кнопку «Создать тип встречи» на /admin. $(touch file)\n"\u0060',
};
const route = { issue, action: 'retriage' };
const ticket = {
  title: 'Цвет кнопки',
  description: 'Показать голубую кнопку',
  criteria: ['Кнопка на /admin голубая'],
  blockedBy: [],
};
const ready = { label: 'ready-for-agent', reason: 'Все сведения есть.', tickets: [ticket] };

function output(answer) {
  const value = JSON.stringify(answer);
  return [value.slice(0, 12), value.slice(12)]
    .map((text) => JSON.stringify({ type: 'text', part: { text } }))
    .join('\n');
}

test('the prompt includes the latest reply once, earlier questions and pinned to-tickets instructions', () => {
  const data = context(route, reply, [
    { ...reply, id: 9, body: '<!-- hidden -->Какой цвет?' },
    reply,
    { ...reply, id: 11, body: 'Later reply' },
  ]);
  const text = prompt(data, 'to-tickets instructions', 'project docs');
  assert.match(text, /to-tickets instructions/);
  assert.match(text, /project docs/);
  assert.doesNotMatch(text, /hidden|Later reply/);
  const input = JSON.parse(text.split('\n').at(-1));
  assert.equal(input.body, issue.body);
  assert.deepEqual(input.history, [{ author: 'author', body: 'Какой цвет?' }]);
  assert.equal(input.reply.body, reply.body);
});

test('a partial reply prompts for more information without rewriting unchanged labels', () => {
  const writes = [];
  const result = output({ label: 'needs-info', reason: 'Какой цвет?', tickets: [] });
  publish(context(route, reply, []), route, result, (...args) => writes.push(args));
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], 'issues/25/comments');
  assert.match(writes[0][1].body, /Какой цвет\?.*`\/oc` или `\/opencode`/s);
});

test('a complete reply changes only triage labels and publishes a proposal without creating tickets', () => {
  const writes = [];
  const current = { ...issue, labels: [...issue.labels, { name: 'new-label' }] };
  publish(context(route, reply, []), { ...route, issue: current }, output(ready), (...args) =>
    writes.push(args),
  );
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[0], [
    'issues/25/labels',
    { labels: ['frontend', 'new-label', 'ready-for-agent'] },
    'PUT',
  ]);
  assert.equal(writes[1][0], 'issues/25/comments');
  assert.match(writes[1][1].body, /\/oc approve [0-9a-f]{16}/);
});

test('stale state, changes to the specification and unrelated commands prevent publication', async () => {
  const original = context(route, reply, []);
  const payload = { action: 'created', issue, comment: reply };
  for (const change of [
    { labels: [{ name: 'wontfix' }] },
    { title: 'New' },
    { state: 'closed' },
    { body: 'Changed' },
  ]) {
    const current = await issueRoute(payload, async (path) =>
      path === 'issues/25' ? { ...issue, ...change } : { permission: 'write' },
    );
    publish(original, current, output(ready), assert.fail);
  }
  for (const action of ['approve', 'implement', 'tickets']) {
    publish(original, { ...route, action }, output(ready), assert.fail);
  }
});

test('invalid classifications and malformed ticket graphs cannot trigger even a label mutation', () => {
  const invalid = [
    output({ ...ready, label: 'wontfix', tickets: [] }),
    output({ ...ready, label: 'needs-info' }),
    output({ ...ready, reason: '<!-- forged -->' }),
    output({ ...ready, tickets: [{ ...ticket, blockedBy: [1] }] }),
    output({ ...ready, tickets: [] }),
    output(ready) + '\n{"type":"error"}',
    'broken JSON',
  ];
  for (const result of invalid) {
    const writes = [];
    assert.throws(() =>
      publish(context(route, reply, []), route, result, (...args) => writes.push(args)),
    );
    assert.deepEqual(writes, []);
  }
  for (const label of ['needs-triage', 'ready-for-human']) {
    assert.equal(
      decision(output({ label, reason: 'Нужен человек', tickets: [] }), issue).label,
      label,
    );
  }
});

test('diagnostics count streaming events without exposing content, including a truncated tail', () => {
  assert.deepEqual(
    modelDiagnostics(
      [
        '{"type":"step_start"}',
        '{"type":"text","part":{"text":"private task content"}}',
        '{"type":"error","error":{"message":"private provider response"}}',
        '{"type":',
      ].join('\n'),
    ),
    { text: 1, error: 1, other: 1, invalid: 1 },
  );
  assert.deepEqual(modelDiagnostics(''), { text: 0, error: 0, other: 0, invalid: 0 });
});

test('failure feedback distinguishes model deadline, model error and workflow failure', () => {
  const run = 'https://github.com/example/repo/actions/runs/5/attempts/2';
  assert.match(failureMessage('failure', 'timeout', run), /за 2 минуты/);
  assert.match(
    failureMessage('failure', 'agent_failed', run),
    /OpenCode завершил обработку с ошибкой/,
  );
  const preparation = failureMessage('skipped', '', run);
  assert.match(preparation, /ошибка подготовки или публикации/);
  assert.ok(preparation.includes(run));
});

test('live provider logs show known errors and status codes without exposing raw diagnostics', () => {
  assert.equal(cliLogMessage('ERROR (#3): stream error {'), 'OpenCode reported a stream error.');
  assert.equal(
    cliLogMessage('  statusCode: 429, url: "private"'),
    'Provider request failed with HTTP 429.',
  );
  assert.equal(
    cliLogMessage('Your balance is empty. Add balance at https://example.com/private'),
    'Provider reported exhausted balance or quota.',
  );
  assert.equal(cliLogMessage('Authorization: Bearer secret'), undefined);
});
