import assert from 'node:assert/strict';
import { test } from 'node:test';
import { admit } from './agent-context.mjs';
import { approvedTickets, issueRoute, proposalBody, specBody } from './agent-issues.mjs';

const owner = { type: 'User', login: 'owner', id: 1 };
const reviewer = { type: 'User', login: 'reviewer', id: 2 };
const bot = { type: 'Bot', login: 'github-actions[bot]', id: 3 };
const tickets = [
  { title: 'Кнопка', description: 'Новая кнопка', criteria: ['Видна на странице'], blockedBy: [] },
  { title: 'Цвет', description: 'Синий цвет', criteria: ['Контрастный текст'], blockedBy: [1] },
];

function fixture(label = 'ready-for-agent') {
  const issue = {
    number: 25,
    title: 'Кнопка в админке',
    body: 'Нужна синяя',
    state: 'open',
    user: owner,
    author_association: 'OWNER',
    labels: [{ name: label }],
  };
  const comments = [];
  const created = [];
  const linked = [];
  const edges = [];
  const permissions = { owner: 'admin', reviewer: 'write' };
  function add(body, user = owner) {
    const id = comments.length + 100;
    const comment = {
      id,
      user,
      body,
      author_association: 'MEMBER',
      created_at: '2026-12-12T10:00:00Z',
      html_url: `https://github.com/a/b/issues/25#issuecomment-${id}`,
    };
    comments.push(comment);
    return comment;
  }
  function get(path) {
    if (path.startsWith('collaborators/')) return { permission: permissions[path.split('/')[1]] };
    if (path === 'issues/25') return issue;
    if (path === 'issues/25/comments?per_page=100') return comments;
    if (path === 'issues/25/sub_issues?per_page=100') return linked;
    if (path.startsWith('issues?state=all&since=')) return created;
    if (path === 'issues/26/dependencies/blocked_by?per_page=100') return [];
    if (path === 'issues/27/dependencies/blocked_by?per_page=100') return edges;
    assert.fail(path);
  }
  function write(path, data) {
    if (path === 'issues') {
      const child = {
        ...data,
        labels: data.labels.map((name) => ({ name })),
        user: bot,
        state: 'open',
        number: 26 + created.length,
        id: 200 + created.length,
      };
      created.push(child);
      return child;
    }
    if (path === 'issues/25/sub_issues')
      return linked.push(created.find((c) => c.id === data.sub_issue_id));
    if (path === 'issues/27/dependencies/blocked_by')
      return edges.push(created.find((c) => c.id === data.issue_id));
    if (path === 'issues/25/comments') return add(data.body, bot);
    assert.fail(path);
  }
  const payload = (comment) => ({
    action: 'created',
    issue: structuredClone(issue),
    comment: structuredClone(comment),
  });
  const run = (comment) => admit('command', 'issue_comment', payload(comment), get);
  const proposal = add(proposalBody(issue, tickets, 'Готово'), bot);
  const approval = add(proposal.body.match(/\/agent approve [a-f0-9]+/)[0], reviewer);
  async function publish(save = write) {
    const route = await issueRoute(payload(approval), get);
    await approvedTickets(route, approval, get, save);
  }
  return {
    issue,
    comments,
    created,
    linked,
    edges,
    permissions,
    add,
    get,
    write,
    payload,
    run,
    proposal,
    approval,
    publish,
  };
}

test('opening an issue preserves initial opt-outs, trust and rerun checks', async () => {
  const f = fixture('needs-triage');
  const open = () => ({ action: 'opened', issue: f.issue });
  assert.equal((await issueRoute(open(), f.get)).action, 'triage');
  assert.equal(await issueRoute(open(), f.get, 'guest'), null);
  for (const name of ['needs-info', 'ready-for-agent', 'ready-for-human', 'wontfix']) {
    f.issue.labels = [{ name }];
    assert.equal(await issueRoute(open(), f.get), null);
  }
  f.issue.labels = [];
  f.issue.author_association = 'NONE';
  assert.equal(await issueRoute(open(), f.get), null);
});

test('issue #25 requires an explicit author command for every clarification', async () => {
  const f = fixture('needs-info');
  for (const body of [
    'На странице /admin',
    'Пример /agent текст',
    '    /agent пример кода',
    '/agent/config',
    '/agent-test',
    '> /agent уточнение',
  ]) {
    assert.equal(await f.run(f.add(body)), null);
  }
  for (const body of ['/agent', '/AGENT', '/agent\nСиняя кнопка', '/agent подробнее']) {
    assert.deepEqual(await f.run(f.add(body)), { triage: 'retriage' });
  }
  assert.equal(await f.run(f.add('/agent answer', reviewer)), null);
  assert.equal(await f.run(f.add('/agent answer', bot)), null);
  assert.equal(await f.run(f.add('/agent implement-spec')), null);
  const old = f.payload(f.add('/agent answer'));
  for (const name of ['ready-for-agent', 'needs-triage', 'ready-for-human', 'wontfix']) {
    f.issue.labels = [{ name }];
    assert.equal(await issueRoute(old, f.get), null);
  }
  f.issue.labels = [{ name: 'needs-info' }];
  f.issue.state = 'closed';
  assert.equal(await issueRoute(old, f.get), null);
});

test('generic commands request only a draft, reserved commands must be explicit', async () => {
  const f = fixture();
  for (const text of ['/agent to-tickets', '/agent revise', '/agent']) {
    assert.deepEqual(await f.run(f.add(text)), { triage: 'tickets' });
  }
  for (const text of [
    'comment',
    '/agent/config',
    '/agent approve xxx',
    '/agent implement-spec extra',
  ]) {
    assert.equal(await f.run(f.add(text)), null);
  }
  assert.deepEqual(await f.run(f.approval), { triage: 'approve' });
  await assert.rejects(f.run(f.add('/agent implement-spec')), /Approve and publish/);
  assert.deepEqual(f.created, []);
  f.permissions.reviewer = 'read';
  assert.equal(await f.run(f.approval), null);
});

test('reject empty plans, self-dependencies, invalid criteria and hidden proposal text', () => {
  const f = fixture();
  for (const list of [
    [],
    [{ ...tickets[0], blockedBy: [1] }],
    [{ ...tickets[0], criteria: [] }],
    [{ ...tickets[0], description: '<!-- hidden -->' }],
    [{ ...tickets[0], title: 'one\ntwo' }],
  ]) {
    assert.throws(() => proposalBody(f.issue, list, 'ok'));
  }
});

test('publication recovers unlinked issues, adds native dependencies once and admits a later command', async () => {
  const f = fixture();
  await assert.rejects(
    f.publish((path, data) => {
      if (path.endsWith('/sub_issues')) throw new Error('interrupted');
      return f.write(path, data);
    }),
    /interrupted/,
  );
  assert.equal(f.created.length, 1);
  await f.publish();
  await f.publish();
  assert.equal(f.created.length, 2);
  assert.deepEqual(f.linked, f.created);
  assert.deepEqual(f.edges, [f.created[0]]);
  assert.equal(f.comments.length, 3);
  assert.deepEqual(await f.run(f.add('/agent implement-spec')), {
    number: 25,
    sha: '',
    approval: f.approval.html_url,
    tickets: '#26, #27',
  });
});

test('forged, superseded and edited proposals cannot publish tickets', async () => {
  for (const change of [
    (f) => {
      f.proposal.user = reviewer;
    },
    (f) => {
      f.proposal.body += 'changed';
    },
    (f) => {
      f.issue.body += 'changed';
    },
    (f) => {
      f.add(proposalBody(f.issue, [tickets[0]], 'Новый проект'), bot);
    },
    (f) => {
      f.approval.body = '/agent approve 0123456789abcdef';
    },
  ]) {
    const f = fixture();
    change(f);
    await assert.rejects(f.publish());
    assert.deepEqual(f.created, []);
  }
});

test('implementation rechecks human approval, issue, receipt, ticket contents and all blockers', async () => {
  for (const change of [
    (f) => {
      f.permissions.reviewer = 'read';
    },
    (f) => {
      f.approval.body = 'отзываю';
    },
    (f) => {
      f.comments.splice(1, 1);
    },
    (f) => {
      f.issue.title += 'changed';
    },
    (f) => {
      f.comments.at(-1).body += 'changed';
    },
    (f) => {
      f.linked.pop();
    },
    (f) => {
      f.linked[0].body += 'changed';
    },
    (f) => {
      f.linked[0].labels.push({ name: 'wontfix' });
    },
    (f) => {
      f.edges.pop();
    },
    (f) => {
      f.edges.push({ id: 999 });
    },
  ]) {
    const f = fixture();
    await f.publish();
    change(f);
    await assert.rejects(f.run(f.add('/agent implement-spec')));
  }
});

test('only the issue author can reopen triage from ready-for-human', async () => {
  const f = fixture('ready-for-human');
  const reply = f.add('/agent Проверь /admin по исходникам');
  assert.deepEqual(await f.run(reply), { triage: 'retriage' });
  for (const command of [
    f.add('Ответ'),
    f.add('/agent', reviewer),
    f.add('/agent', bot),
    f.add('/agent implement-spec'),
    f.approval,
  ]) {
    assert.equal(await f.run(command), null);
  }
  f.permissions.owner = 'read';
  assert.equal(await f.run(reply), null);
  f.permissions.owner = 'admin';
  const request = f.payload(reply);
  f.issue.labels = [{ name: 'needs-info' }];
  assert.equal(await issueRoute(request, f.get), null);
  f.issue.labels = [{ name: 'ready-for-human' }, { name: 'ready-for-agent' }];
  assert.equal(await f.run(reply), null);
  f.issue.labels = [{ name: 'ready-for-human' }];
  f.issue.sub_issues_summary = { total: 1 };
  assert.equal(await f.run(reply), null);
});

test('to-spec invalidates earlier proposals and requires the matching specification before tickets', async () => {
  const f = fixture();
  const request = f.add('/agent to-spec');
  assert.deepEqual(await f.run(request), { triage: 'spec' });
  const fields = {
    problem: 'Нет ссылки',
    solution: 'Ссылка',
    stories: 'Переход',
    implementation: 'Router',
    tests: 'Адрес',
    failure: 'Нет перехода',
    preserve: 'Запись',
    exclusions: 'API',
  };
  assert.throws(() => specBody(f.issue, { ...fields, failure: '' }));
  const draft = f.add(specBody(f.issue, fields), bot);
  await assert.rejects(f.publish(), /proposal has changed/);
  assert.equal(await f.run(f.add('/agent to-tickets')), null);
  const approval = f.add(draft.body.match(/\/agent to-tickets [a-f0-9]+/)[0]);
  const route = await issueRoute(f.payload(approval), f.get);
  assert.equal(route.spec.id, draft.id);
  const proposal = f.add(proposalBody(f.issue, tickets, 'Готово', route.spec), bot);
  const confirm = f.add(proposal.body.match(/\/agent approve [a-f0-9]+/)[0]);
  await approvedTickets(await issueRoute(f.payload(confirm), f.get), confirm, f.get, f.write);
  assert.equal(f.created.length, 2);
  f.issue.body += '!';
  await assert.rejects(f.run(approval), /Specification or issue changed/);
});
