import assert from 'node:assert/strict';
import { test } from 'node:test';
import { context, decision, failureMessage, classify, publish } from './agent-triage.mjs';
import { issueRoute } from './agent-issues.mjs';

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
  body: '/agent\nСделать голубой кнопку «Создать тип встречи» на /admin. $(touch file)\n"\u0060',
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
  return JSON.stringify(answer);
}

test('the issue context includes the latest reply once and earlier questions', () => {
  const input = context(route, reply, [
    { ...reply, id: 9, body: '<!-- hidden -->Какой цвет?' },
    reply,
    { ...reply, id: 11, body: 'Later reply' },
  ]);
  assert.doesNotMatch(JSON.stringify(input), /hidden|Later reply/);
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
  assert.match(writes[0][1].body, /Какой цвет\?.*`\/agent`/s);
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
  assert.match(writes[1][1].body, /\/agent approve [0-9a-f]{16}/);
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

test('failure feedback distinguishes model deadline, model error and workflow failure', () => {
  const run = 'https://github.com/example/repo/actions/runs/5/attempts/2';
  assert.match(failureMessage('failure', 'timeout', run), /за 5 минут/);
  assert.match(
    failureMessage('failure', 'agent_failed', run),
    /Агент завершил обработку с ошибкой/,
  );
  const preparation = failureMessage('skipped', '', run);
  assert.match(preparation, /ошибка подготовки или публикации/);
  assert.ok(preparation.includes(run));
});

test('triage checks the admin route, translated label and button in the checked-out commit', async () => {
  const current = { ...issue, labels: [{ name: 'ready-for-human' }] };
  const data = context({ ...route, issue: current }, reply, [
    { ...reply, id: 9, body: 'В приложении нет админки' },
  ]);
  const files = [
    'frontend/src/app/app.routes.ts',
    'frontend/public/i18n/ru.json',
    'frontend/src/app/pages/admin/meeting-type-form/meeting-type-form.html',
  ];
  let calls = 0;
  const result = await classify(data, 'to-tickets instructions', async (messages, json) => {
    assert.ok(json);
    calls++;
    if (calls === 1) {
      assert.match(messages[0].content, /to-tickets instructions/);
      assert.doesNotMatch(messages[0].content, /В приложении нет админки/);
      const input = JSON.parse(messages[1].content);
      assert.match(input.readme, /админка владельца/);
      assert.ok(files.every((file) => input.files.includes(file)));
      assert.equal(input.reply.body, reply.body);
      return JSON.stringify({ read: files });
    }
    const sources = JSON.parse(messages.at(-1).content);
    assert.match(sources[0].text, /path: 'admin'/);
    assert.match(sources[1].text, /Создать тип встречи/);
    assert.match(sources[2].text, /admin.create/);
    return output(ready);
  });
  assert.equal(calls, 2);
  const writes = [];
  publish(data, { ...route, issue: current }, JSON.stringify(result), (...args) =>
    writes.push(args),
  );
  assert.deepEqual(writes[0][1].labels, ['ready-for-agent']);
  assert.match(writes[1][1].body, /\/agent approve/);
  assert.match(
    decision(output({ label: 'ready-for-human', reason: 'Нужен человек', tickets: [] }), issue)
      .body,
    /\/agent/,
  );
});

test('triage refuses decisions without reading, invalid paths and excessive requests', async () => {
  const data = context(route, reply, []);
  for (const answer of [
    ready,
    { read: [] },
    { read: ['../private'] },
    { read: ['.git/config'] },
    { ...ready, read: ['README.md'] },
    { read: Array(26).fill('README.md') },
  ]) {
    await assert.rejects(classify(data, 'rules', async () => output(answer)));
  }
  await assert.rejects(
    classify(data, 'rules', async (messages) =>
      output(messages.length === 2 ? { read: ['README.md', 'AGENTS.md'] } : ready),
    ),
    /Source check required/,
  );
  let calls = 0;
  await assert.rejects(
    classify(data, 'rules', async () => {
      calls++;
      return output({ read: ['frontend/src/app/app.routes.ts'] });
    }),
    /Read limit/,
  );
  assert.equal(calls, 4);
});
