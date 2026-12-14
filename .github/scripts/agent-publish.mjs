import { projectDocs } from './agent-docs.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { admit } from './agent-context.mjs';
import { getIssueData, latestSpec } from './agent-issues.mjs';
import { MAX_ATTEMPTS, buildState } from './agent-attempt.mjs';
import {
  applyChanges,
  changedPaths,
  commitTitle,
  commitTree,
  readFileList,
  stripResult,
  worktreeChanges,
} from './agent-changes.mjs';
import { diagnose } from './agent-diagnostics.mjs';
import { git } from './agent-source.mjs';
import { event, output } from './github-api.mjs';

const env = process.env;
const temp = (name) => join(env.RUNNER_TEMP, name);
const read = (path) => readFileSync(path, 'utf8');
const readJson = (path) => JSON.parse(read(path));
const commitOptions = () => ({
  date: env.COMMAND_DATE,
  target: env.TARGET,
  tickets: env.TICKETS,
  headSha: env.HEAD_SHA,
});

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
  const attempt = Number(env.ATTEMPT || 1);
  const state =
    env.FAILURE_PATH && existsSync(env.FAILURE_PATH) ? readJson(env.FAILURE_PATH) : null;
  if (attempt > 1 && !state) throw new Error('Missing previous attempt state');
  const failure = state?.failure
    ? {
        kind: state.failure.kind,
        tasks: Array.isArray(state.failure.tasks) ? state.failure.tasks.slice(0, 10) : [],
        excerpt: String(state.failure.excerpt ?? '').slice(0, 8000),
      }
    : null;
  const data = {
    sha: env.CANDIDATE_SHA || env.BASE_SHA,
    attempt,
    failure,
    previous: state?.result?.summary ?? '',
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
    specification: current.sha
      ? undefined
      : latestSpec(issue, getIssueData('issues/' + current.number + '/comments?per_page=100'))
          ?.text,
    tickets,
    comment: { body, path, line, diff_hunk },
    skills,
  };
  writeFileSync(temp('task.json'), JSON.stringify(data));
}

export function prBody(template, target, result, sha, run, state = {}, maxAttempts = MAX_ATTEMPTS) {
  const ref = '#' + target.number;
  const closes = target.tickets
    .split(', ')
    .filter(Boolean)
    .map((ticket) => 'Closes ' + ticket)
    .join('\n');
  const attempt = state.attempt ?? 1;
  const formatted = state.formatted?.length
    ? 'Форматтер изменил файлов: ' +
      state.formatted.length +
      ' — ' +
      state.formatted
        .slice(0, 10)
        .map((path) => '`' + path + '`')
        .join(', ') +
      (state.formatted.length > 10 ? ', …' : '')
    : 'Форматтер не менял файлы.';
  return template
    .replace('Исходное обращение —', 'Исходное обращение — ' + ref)
    .replace('Спецификация —', 'Спецификация — ' + ref)
    .replace('Согласование человеком —', 'Согласование человеком — ' + target.approval)
    .replace('Связанные тикеты —', 'Связанные тикеты — ' + target.tickets)
    .replace(/<!-- Добавьте Closes .*?-->/, closes)
    .replace('## Что изменилось', () => '## Что изменилось\n\n' + result.summary)
    .replace(
      '| -------- | ------- | --------- | --- | ------ |',
      '| -------- | ------- | --------- | --- | ------ |\n| Попытка ' +
        attempt +
        ' из ' +
        maxAttempts +
        ' | `mise run check` | Успех | ' +
        sha +
        ' | [Прогон](' +
        run +
        ') |',
    )
    .replace(
      '### Отказ и успешный прогон',
      '### Отказ и успешный прогон\n\n' +
        formatted +
        '. Попытки 1–' +
        attempt +
        ' — в [журнале запуска](' +
        run +
        ').',
    )
    .replace('Head SHA —', 'Head SHA — ' + sha)
    .replace('Артефакт —', 'Артефакт — ожидается проверка человеком после CI')
    .replace(/Опишите возможный сбой[^]*?достаточно\./, () => result.risk)
    .replace(/Укажите способ отмены[^\n]+/, () => result.rollback);
}

function baseline() {
  writeFileSync(temp('before.json'), JSON.stringify([...worktreeChanges(env.BASE_SHA)]));
}

function materialize() {
  const state = readJson(temp('artifact/state.json'));
  if (state.baseSha !== env.BASE_SHA) throw new Error('Candidate base mismatch');
  const sha = commitTree(env.BASE_SHA, readFileList(state.files), commitOptions());
  if (sha !== env.CANDIDATE_SHA) throw new Error('Candidate SHA mismatch');
  return sha;
}

function apply() {
  // Only the model response may differ from the base commit: the snapshot below captures all of it.
  if (git('status', '--porcelain', '--untracked-files=no').trim())
    throw new Error('Base checkout changed');
  // The trusted checkout may be main while a PR command edits the PR head: verify exactly the base.
  git('checkout', '--force', '--detach', env.BASE_SHA);
  applyChanges(env.BASE_SHA, readJson(temp('artifact/changes.json')));
  baseline();
}

function resume() {
  const sha = materialize();
  git('checkout', '--force', '--detach', sha);
  applyChanges(sha, readJson(temp('artifact/changes.json')));
  baseline();
}

function snapshot() {
  const before = readFileList(readJson(temp('before.json')));
  const after = worktreeChanges(env.BASE_SHA);
  const formatted = changedPaths(before, after);
  const sha = commitTree(env.BASE_SHA, after, commitOptions());
  // Keep the verified tree in the worktree so the check runs on exactly the snapshot.
  git('checkout', '--force', '--detach', sha);
  const candidate = {
    attempt: Number(env.ATTEMPT || 1),
    baseSha: env.BASE_SHA,
    sha,
    files: [...after],
    result: stripResult(readJson(temp('artifact/changes.json'))),
    formatted,
  };
  writeFileSync(temp('candidate.json'), JSON.stringify(candidate));
  output({ sha });
}

function logText(path) {
  try {
    return path && existsSync(path) ? readFileSync(path, 'utf8') : '';
  } catch {
    return '';
  }
}

function failure() {
  const fixFailed = env.FIX_OUTCOME !== 'success';
  const checkFailed = env.CHECK_OUTCOME !== 'success';
  if (!fixFailed && !checkFailed) return null;
  const kind = fixFailed ? 'fix' : 'check';
  return { kind, exitCode: 1, ...diagnose(logText(fixFailed ? env.FIX_LOG : env.CHECK_LOG)) };
}

function state() {
  const candidate = readJson(temp('candidate.json'));
  const value = buildState(candidate, failure());
  writeFileSync(temp('state.json'), JSON.stringify(value));
  output({ outcome: value.outcome });
}

async function publish(result, sha, title, value) {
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
    prBody(
      read('.github/pull_request_template.md'),
      current,
      result,
      sha,
      run,
      value,
      Number(env.MAX_ATTEMPTS || MAX_ATTEMPTS),
    ),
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
  else if (mode === 'apply') apply();
  else if (mode === 'materialize') materialize();
  else if (mode === 'resume') resume();
  else if (mode === 'snapshot') snapshot();
  else if (mode === 'state') state();
  else if (mode === 'publish') {
    const value = readJson(temp('artifact/state.json'));
    if (value.sha !== env.VERIFIED_SHA) throw new Error('Unverified change');
    const sha = commitTree(env.BASE_SHA, readFileList(value.files), commitOptions());
    await publish(value.result, sha, commitTitle(commitOptions()), value);
  } else throw new Error('Unexpected mode');
}
