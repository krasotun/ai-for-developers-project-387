import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { event, json, pages, repoPath } from './github-api.mjs';

const associations = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);
const prefix = /^\/agent(?:\s+|$)/i;
const bot = (item) => item.user?.type === 'Bot' && item.user.login === 'github-actions[bot]';
const trusted = (item) => item?.user?.type === 'User' && associations.has(item.author_association);
const has = (issue, label) => issue.labels.some(({ name }) => name === label);
const digest = (data) =>
  createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);

export function getIssueData(path) {
  const endpoint = `${repoPath()}/${path}`;
  return path.endsWith('per_page=100') ? pages(endpoint).flat() : json(endpoint);
}

export function writeIssueData(path, data, method = 'POST') {
  const args = ['api', `${repoPath()}/${path}`, '--method', method];
  if (data != null) args.push('--input', '-');
  const result = execFileSync('gh', args, { input: JSON.stringify(data), encoding: 'utf8' });
  return result.trim() ? JSON.parse(result) : null;
}

export async function mayWrite(login, get) {
  if (!login || login.endsWith('[bot]')) return false;
  return ['write', 'admin'].includes(
    (await get(`collaborators/${encodeURIComponent(login)}/permission`)).permission,
  );
}

function routeFor(issue, action, comment) {
  if (issue.pull_request || issue.state !== 'open' || !trusted(issue) || has(issue, 'wontfix'))
    return null;
  const human = has(issue, 'ready-for-human');
  const waiting = has(issue, 'needs-info') || human;
  if (human && has(issue, 'needs-info')) return null;
  const ready = has(issue, 'ready-for-agent');
  if (action === 'opened') return waiting || ready ? null : { action: 'triage' };
  if (action !== 'created' || !trusted(comment) || (waiting && ready)) return null;
  const body = comment.body.trimEnd();
  if (!prefix.test(body)) return null;
  const command = body.replace(prefix, '');
  if (/^to-spec\b/i.test(command))
    return ready || (waiting && issue.user.id === comment.user.id) ? { action: 'spec' } : null;
  if (/^(approve|implement-spec)\b/i.test(command)) {
    if (!ready) return null;
    if (/^implement-spec$/i.test(command)) return { action: 'implement' };
    const match = /^approve\s+([a-f0-9]{16})$/i.exec(command);
    return match ? { action: 'approve', id: match[1].toLowerCase() } : null;
  }
  if (waiting && issue.user.id && issue.user.id === comment.user.id) return { action: 'retriage' };
  return ready ? { action: 'tickets' } : null;
}

export async function issueRoute(payload, get, rerunActor) {
  const { issue, action, comment } = payload;
  const requested = routeFor(issue, action, comment);
  if (!requested || (rerunActor && !(await mayWrite(rerunActor, get)))) return null;
  const current = await get(`issues/${issue.number}`);
  if (
    routeFor(current, action, comment)?.action !== requested.action ||
    has(issue, 'ready-for-human') !== has(current, 'ready-for-human') ||
    !(await mayWrite(current.user.login, get)) ||
    (comment && comment.user.id !== current.user.id && !(await mayWrite(comment.user.login, get)))
  )
    return null;
  if (
    ['spec', 'tickets', 'retriage'].includes(requested.action) &&
    current.sub_issues_summary?.total
  )
    return null;
  if (requested.action === 'tickets') {
    const comments = await get(`issues/${issue.number}/comments?per_page=100`);
    const spec = latestSpec(current, comments);
    if (spec) {
      if (comment.id <= spec.id || comment.body.trimEnd() !== spec.command) return null;
      return { ...requested, issue: current, spec };
    }
    if (/^\/agent to-tickets [a-f0-9]{16}$/i.test(comment.body.trimEnd())) return null;
  }
  return { ...requested, issue: current };
}

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function line(value, max) {
  check(
    typeof value === 'string' &&
      value.trim() &&
      value.length <= max &&
      !/[\p{Cc}\u2028\u2029]|<!--/u.test(value),
    'Invalid ticket text',
  );
  return value.trim();
}

// Escape user-controlled Markdown in the human-readable proposal and ticket bodies.
const escapeText = (value) => value.replace(/[\\`*_{}[\]()<>#+!|~@]/g, '\\$&');

function validate(tickets) {
  check(
    Array.isArray(tickets) && tickets.length > 0 && tickets.length <= 10,
    'Invalid ticket count',
  );
  return tickets.map(({ title, description, criteria, blockedBy }, index) => {
    check(
      Array.isArray(criteria) && criteria.length > 0 && criteria.length <= 10,
      'Invalid criteria',
    );
    check(
      Array.isArray(blockedBy) &&
        new Set(blockedBy).size === blockedBy.length &&
        blockedBy.every((n) => Number.isInteger(n) && n > 0 && n <= index),
      'Invalid blocking edges',
    );
    return {
      title: line(title, 150),
      description: line(description, 2000),
      criteria: criteria.map((text) => line(text, 300)),
      blockedBy,
    };
  });
}

function details(ticket) {
  return [
    escapeText(ticket.description),
    '',
    'Критерии приёмки',
    '',
    ...ticket.criteria.map((text) => `- [ ] ${escapeText(text)}`),
  ].join('\n');
}

const specPrefix = '## Спецификация · to-spec';
function specCommand(issue, text) {
  return '/agent to-tickets ' + digest([issue.number, issue.title, issue.body, text]);
}

export function specBody(issue, result) {
  const sections = [
    ['Проблема', result.problem],
    ['Решение', result.solution],
    ['Истории пользователей', result.stories],
    ['Решения по реализации', result.implementation],
    ['Проверки', result.tests],
    ['Когда тест должен упасть', result.failure],
    ['Что сохранить', result.preserve],
    ['Вне задачи', result.exclusions],
  ];
  const text = [
    specPrefix,
    ...sections.map(([title, value]) => '### ' + title + '\n' + escapeText(line(value, 1200))),
  ].join('\n\n');
  return (
    text +
    '\n\nДля согласования спецификации и разбивки отправьте `' +
    specCommand(issue, text) +
    '`.'
  );
}

export function latestSpec(issue, comments) {
  const item = comments.findLast((c) => bot(c) && c.body.startsWith(specPrefix));
  if (!item) return null;
  const text = item.body.slice(0, item.body.lastIndexOf('\n\n'));
  const command = specCommand(issue, text);
  check(
    item.body.endsWith('`' + command + '`.'),
    'Specification or issue changed. Repeat to-spec.',
  );
  return { id: item.id, text, command };
}

const proposalPrefix = '<!-- agent-proposal ';
export function proposalBody(issue, tickets, reason, spec) {
  const plan = {
    ...(spec && { specification: spec.id }),
    source: digest([issue.number, issue.title, issue.body]),
    reason: line(reason, 1200),
    tickets: validate(tickets),
  };
  const id = digest(plan);
  const encoded = Buffer.from(JSON.stringify(plan)).toString('base64');
  const body = [
    `${proposalPrefix}${encoded} -->`,
    '## Проект тикетов · ready-for-agent',
    '',
    escapeText(plan.reason),
    '',
    ...plan.tickets.flatMap((ticket, i) => [
      `### ${i + 1}. ${escapeText(ticket.title)}`,
      '',
      details(ticket),
      '',
      `Зависимости — ${ticket.blockedBy.join(', ') || 'нет'}`,
      '',
    ]),
    'Проверьте размер задач, критерии и зависимости. Для уточнений напишите `/agent` и ваши замечания.',
    '',
    `Чтобы согласовать объём и создать тикеты, отправьте отдельный комментарий \`/agent approve ${id}\`.`,
    'Разработка потребует отдельной команды.',
  ].join('\n');
  check(body.length <= 65000, 'Proposal exceeds GitHub comment limit');
  return body;
}

function latestPlan(issue, comments) {
  const proposal = comments.findLast((item) => bot(item) && item.body.startsWith(proposalPrefix));
  check(proposal, 'No ticket proposal found');
  const encoded = proposal.body.slice(proposalPrefix.length).split(' ')[0];
  const plan = JSON.parse(Buffer.from(encoded, 'base64').toString());
  check(
    proposalBody(issue, plan.tickets, plan.reason, latestSpec(issue, comments)) === proposal.body,
    'Issue or proposal has changed. Request a fresh proposal.',
  );
  return { ...plan, id: digest(plan), proposal };
}

function approvalId(comment) {
  const text = comment.body.trim();
  return (
    prefix.test(text) &&
    /^approve\s+([a-f0-9]{16})$/i.exec(text.replace(prefix, ''))?.[1].toLowerCase()
  );
}

function ticketData(parent, plan, i) {
  const ticket = plan.tickets[i];
  const marker = `<!-- agent-ticket ${parent.number}/${plan.id}/${i + 1} -->`;
  return {
    title: ticket.title,
    body: [marker, '', `Родительская задача — #${parent.number}`, '', details(ticket)].join('\n'),
    labels: ['ready-for-agent'],
  };
}

function receipt(plan, approval, children) {
  return [
    `<!-- agent-published ${plan.id} ${approval.id} -->`,
    `[Согласование](${approval.html_url}) · [Проект](${plan.proposal.html_url})`,
    '',
    `Тикеты — ${children.map(({ number }) => '#' + number).join(', ')}`,
    '',
    'Для запуска реализации отправьте отдельный комментарий `/agent implement-spec`.',
  ].join('\n');
}

async function reconcile(issue, plan, get, write) {
  const parent = `issues/${issue.number}`;
  const linked = await get(`${parent}/sub_issues?per_page=100`);
  // Also recover a created issue if the run stopped before attaching it to the parent.
  const candidates = write
    ? await get(
        `issues?state=all&since=${encodeURIComponent(plan.proposal.created_at)}&per_page=100`,
      )
    : linked;
  const markers = plan.tickets.map((_, i) => ticketData(issue, plan, i));
  const children = markers.map(({ title, body }) => {
    const marker = body.split('\n')[0];
    const matches = candidates.filter(
      (child) => bot(child) && !child.pull_request && child.body?.startsWith(marker),
    );
    check(matches.length <= 1, 'Duplicate ticket');
    const child = matches[0];
    if (!child) return null;
    check(
      child.state === 'open' &&
        child.title === title &&
        child.body === body &&
        has(child, 'ready-for-agent') &&
        !['needs-info', 'needs-triage', 'ready-for-human', 'wontfix'].some((name) =>
          has(child, name),
        ),
      'Published ticket changed or is no longer ready',
    );
    return child;
  });
  check(
    linked.every((item) => children.some((child) => child?.id === item.id)),
    'Unexpected sub-issue',
  );
  for (const [i, ticket] of plan.tickets.entries()) {
    if (!children[i]) {
      check(write, 'Missing approved ticket');
      children[i] = await write('issues', markers[i]);
    }
    const child = children[i];
    if (!linked.some((item) => item.id === child.id)) {
      check(write, 'Missing sub-issue link');
      await write(`${parent}/sub_issues`, { sub_issue_id: child.id });
    }
    const path = `issues/${child.number}/dependencies/blocked_by`;
    const blockers = await get(`${path}?per_page=100`);
    const expected = ticket.blockedBy.map((n) => children[n - 1].id);
    check(
      blockers.every((item) => expected.includes(item.id)),
      'Unexpected blocker',
    );
    for (const id of expected) {
      if (blockers.some((item) => item.id === id)) continue;
      check(write, 'Missing blocker');
      await write(path, { issue_id: id });
    }
  }
  return children;
}

export async function approvedTickets(route, eventComment, get, write) {
  const { issue, action } = route;
  const path = `issues/${issue.number}/comments`;
  const comments = await get(`${path}?per_page=100`);
  const plan = latestPlan(issue, comments);
  const command = comments.find(({ id }) => id === eventComment.id);
  check(
    command &&
      command.user.id === eventComment.user.id &&
      command.body === eventComment.body &&
      command.id > plan.proposal.id,
    'Stale command',
  );
  const published = comments.findLast(
    (item) => bot(item) && item.body.startsWith(`<!-- agent-published ${plan.id} `),
  );
  if (action === 'approve') {
    check(
      route.id === plan.id && approvalId(command) === plan.id,
      'Approval does not match latest proposal',
    );
    if (published) return;
    const children = await reconcile(issue, plan, get, write);
    await write(path, { body: receipt(plan, command, children) });
    return;
  }
  check(
    action === 'implement' && published && published.id < command.id,
    'Approve and publish tickets before implementation',
  );
  const approval = comments.find((item) =>
    published.body.startsWith(`<!-- agent-published ${plan.id} ${item.id} -->`),
  );
  check(
    approval &&
      approval.id > plan.proposal.id &&
      approval.id < published.id &&
      trusted(approval) &&
      approvalId(approval) === plan.id &&
      (await mayWrite(approval.user.login, get)),
    'Approval is missing or invalid',
  );
  const children = await reconcile(issue, plan, get);
  check(published.body === receipt(plan, approval, children), 'Published ticket list changed');
  return {
    approval: approval.html_url,
    tickets: children.map(({ number }) => '#' + number).join(', '),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const payload = event();
  const route = await issueRoute(
    payload,
    getIssueData,
    process.env.GITHUB_RUN_ATTEMPT === '1' ? '' : process.env.RERUN_ACTOR,
  );
  if (process.argv[2] === 'approve' && route?.action === 'approve') {
    await approvedTickets(route, payload.comment, getIssueData, writeIssueData);
  }
}
