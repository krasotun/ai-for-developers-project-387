import { projectDocs } from './agent-docs.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { admit } from './agent-context.mjs';
import { getIssueData } from './agent-issues.mjs';
import { applyChanges, readFileList, worktreeChanges, writeTree } from './agent-changes.mjs';
import { git } from './agent-source.mjs';
import { event, output } from './github-api.mjs';

const env = process.env;
const temp = (name) => join(env.RUNNER_TEMP, name);
const read = (path) => readFileSync(path, 'utf8');

async function target() {
  const payload = event();
  const current = await admit(
    'command',
    env.GITHUB_EVENT_NAME,
    payload,
    getIssueData,
    env.GITHUB_RUN_ATTEMPT === '1' ? '' : env.RERUN_ACTOR,
  );
  if (
    !current ||
    String(current.number) !== env.TARGET ||
    (current.branch ?? '') !== env.BRANCH ||
    current.sha !== env.HEAD_SHA ||
    (current.approval ?? '') !== env.APPROVAL ||
    (current.tickets ?? '') !== env.TICKETS
  )
    throw new Error('Command is no longer current');
  if (current.sha) {
    const path = env.GITHUB_EVENT_NAME === 'issue_comment' ? 'issues' : 'pulls';
    const comment = getIssueData(path + '/comments/' + payload.comment.id);
    if (comment.body !== payload.comment.body || comment.user.id !== payload.comment.user.id)
      throw new Error('Stale comment');
  } else if (getIssueData('commits/main').sha !== env.BASE_SHA) throw new Error('Stale main');
  return current;
}

async function collect() {
  const current = await target();
  const issue = getIssueData('issues/' + current.number);
  const tickets = current.sha
    ? []
    : current.tickets.split(', ').map((ref) => {
        const path = 'issues/' + ref.slice(1);
        const { number, title, body } = getIssueData(path);
        const blockedBy = getIssueData(path + '/dependencies/blocked_by?per_page=100').map(
          (i) => i.number,
        );
        return { number, title, body, blockedBy };
      });
  const { id, body, path, line, diff_hunk } = event().comment;
  const skills = ['implement-spec', 'tdd', 'code-review']
    .map((name) => read(temp('agent-config/skills/' + name + '/SKILL.md')))
    .join('\n');
  const data = {
    sha: env.BASE_SHA,
    instructions: projectDocs(),
    discussion: current.sha
      ? getIssueData('issues/' + current.number + '/comments?per_page=100')
          .filter((item) => item.id !== id)
          .slice(-10)
          .map((item) => ({ author: item.user.login, body: item.body.slice(0, 2500) }))
      : [],
    approval: current.approval,
    title: issue.title,
    description: issue.body,
    tickets,
    comment: { body, path, line, diff_hunk },
    skills,
  };
  writeFileSync(temp('task.json'), JSON.stringify(data));
}

export function prBody(template, target, result, sha, run) {
  const ref = '#' + target.number;
  const closes = target.tickets
    .split(', ')
    .map((ticket) => 'Closes ' + ticket)
    .join('\n');
  return template
    .replace('Исходное обращение —', 'Исходное обращение — ' + ref)
    .replace('Спецификация —', 'Спецификация — ' + ref)
    .replace('Согласование человеком —', 'Согласование человеком — ' + target.approval)
    .replace('Связанные тикеты —', 'Связанные тикеты — ' + target.tickets)
    .replace(/<!-- Добавьте Closes .*?-->/, closes)
    .replace('## Что изменилось', () => '## Что изменилось\n\n' + result.summary)
    .replace(
      '### Отказ и успешный прогон',
      '| Проект | `mise run check` | Успех | ' +
        sha +
        ' | [Прогон](' +
        run +
        ') |\n\n### Отказ и успешный прогон\n\n[Журнал проверки](' +
        run +
        ')',
    )
    .replace('Head SHA —', 'Head SHA — ' + sha)
    .replace('Артефакт —', 'Артефакт — ожидается проверка человеком после CI')
    .replace(/Опишите возможный сбой[^]*?достаточно\./, () => result.risk)
    .replace(/Укажите способ отмены[^\n]+/, () => result.rollback);
}

function commit(tree) {
  const title = env.HEAD_SHA
    ? 'fix(pr): address feedback on #' + env.TARGET
    : 'feat(agent): implement approved specification #' + env.TARGET;
  const message = [
    title,
    ...env.TICKETS.split(', ')
      .filter(Boolean)
      .map((n) => 'Closes ' + n),
  ].join('\n\n');
  // Identical inputs produce the same commit on both runners.
  const date = env.COMMAND_DATE;
  const identity = { ...env };
  for (const role of ['AUTHOR', 'COMMITTER']) {
    identity['GIT_' + role + '_NAME'] = 'github-actions[bot]';
    identity['GIT_' + role + '_EMAIL'] = '41898282+github-actions[bot]@users.noreply.github.com';
    identity['GIT_' + role + '_DATE'] = date;
  }
  const sha = execFileSync('git', ['commit-tree', tree, '-p', env.BASE_SHA, '-m', message], {
    env: identity,
    encoding: 'utf8',
  }).trim();
  return { sha, title };
}

async function publish(result, sha, title) {
  if (sha !== env.VERIFIED_SHA) throw new Error('Unverified change');
  const current = await target();
  const repo = env.GITHUB_REPOSITORY;
  const branch = current.sha
    ? current.branch
    : 'agent/issue-' + current.number + '-' + env.GITHUB_RUN_ID;
  if (!branch || branch === 'main' || branch === env.GITHUB_DEFAULT_BRANCH)
    throw new Error('Invalid destination');
  git('check-ref-format', 'refs/heads/' + branch);
  const ref = 'refs/heads/' + branch;
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
  gh('auth', 'setup-git', '--hostname', 'github.com');
  git('push', '--force-with-lease=' + ref + ':' + current.sha, 'origin', sha + ':' + ref);
  if (current.sha) return;
  const run = env.GITHUB_SERVER_URL + '/' + repo + '/actions/runs/' + env.GITHUB_RUN_ID;
  writeFileSync(
    temp('pr.md'),
    prBody(read('.github/pull_request_template.md'), current, result, sha, run),
  );
  const url = gh(
    'pr',
    'create',
    '--repo',
    repo,
    '--base',
    'main',
    '--head',
    branch,
    '--title',
    title,
    '--body-file',
    temp('pr.md'),
  );
  gh('issue', 'comment', String(current.number), '--repo', repo, '--body', 'Реализация — ' + url);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (mode === 'collect') await collect();
  else if (mode === 'apply') {
    // Only the model response may differ from the base commit: the snapshot below captures all of it.
    if (git('status', '--porcelain', '--untracked-files=no').trim())
      throw new Error('Base checkout changed');
    applyChanges(env.BASE_SHA, JSON.parse(read(temp('artifact/changes.json'))));
  } else if (mode === 'verify') {
    // Formatting tools rewrote the checkout: commit and verify exactly that normalized tree.
    const changes = worktreeChanges(env.BASE_SHA);
    writeFileSync(temp('artifact/files.json'), JSON.stringify([...changes]));
    const { sha } = commit(writeTree(env.BASE_SHA, changes));
    git('checkout', '--force', '--detach', sha);
    output({ sha });
  } else if (mode === 'publish') {
    const result = JSON.parse(read(temp('artifact/changes.json')));
    const changes = readFileList(JSON.parse(read(temp('artifact/files.json'))));
    const { sha, title } = commit(writeTree(env.BASE_SHA, changes));
    await publish(result, sha, title);
  } else throw new Error('Unexpected mode');
}
