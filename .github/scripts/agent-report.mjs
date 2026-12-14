import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { json, repoPath } from './github-api.mjs';

const {
  STATUS,
  RAN,
  MAX_ATTEMPTS,
  TARGET,
  BUDGET,
  USED,
  LIMIT,
  PUBLISH,
  GITHUB_SERVER_URL,
  GITHUB_REPOSITORY,
  GITHUB_RUN_ID,
  GITHUB_RUN_ATTEMPT,
  GITHUB_STEP_SUMMARY,
  RUNNER_TEMP,
} = process.env;

const status = PUBLISH === 'failure' ? 'infra' : STATUS || 'infra';
const reason = BUDGET === 'false' && !STATUS ? 'limit_exhausted' : status;
const statePath = join(RUNNER_TEMP, 'artifact/state.json');
let state = null;
try {
  if (existsSync(statePath)) state = JSON.parse(readFileSync(statePath, 'utf8'));
} catch {
  console.error('Previous attempt state is unavailable.');
}
const run = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}`;

let sha = process.env.HEAD_SHA || state?.sha || 'недоступен';
if (TARGET) {
  try {
    sha = json(`${repoPath()}/pulls/${Number(TARGET)}`).head.sha;
  } catch {
    console.error('Current head SHA is unavailable; reporting the last checked SHA.');
  }
}

const tasks = state?.failure?.tasks ?? [];
const attempts = Number(RAN) > 0 ? RAN : state ? String(state.attempt) : '';
const message = [
  '## Нужен человек',
  '',
  `- Причина — \`${reason}\``,
  `- Агент — ${process.env.ROLE === 'review' ? 'независимое ревью' : 'интерактивный'}`,
  ...(attempts ? [`- Попытки — ${attempts} из ${MAX_ATTEMPTS || '3'}`] : []),
  ...(tasks.length ? [`- Последний отказ — \`${tasks.join(', ')}\``] : []),
  ...(LIMIT ? [`- Предыдущие попытки — ${USED} из ${LIMIT}`] : []),
  `- Head SHA — \`${sha}\``,
  `- [Логи запуска](${run})`,
  ...(reason === 'limit_exhausted' ? ['', 'Модель не вызывалась.'] : []),
  ...(reason === 'check_failed' && state?.failure?.excerpt
    ? [
        '',
        '<details><summary>Последний отчёт проверки</summary>',
        '',
        '```',
        state.failure.excerpt.slice(0, 6000),
        '```',
        '',
        '</details>',
      ]
    : []),
].join('\n');
appendFileSync(GITHUB_STEP_SUMMARY, `${message}\n`);
if (TARGET) {
  execFileSync(
    'gh',
    ['api', '--method', 'POST', `${repoPath()}/issues/${Number(TARGET)}/comments`, '--input', '-'],
    { input: JSON.stringify({ body: message }), stdio: ['pipe', 'inherit', 'inherit'] },
  );
}
process.exitCode = 1;
