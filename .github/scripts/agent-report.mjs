import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { json, repoPath } from './github-api.mjs';

const {
  TARGET,
  ROLE,
  GATE,
  BUDGET,
  USED,
  LIMIT,
  PREPARE,
  INVOKE,
  AGENT_REASON,
  PUBLISH,
  GITHUB_SERVER_URL,
  GITHUB_REPOSITORY,
  GITHUB_RUN_ID,
  GITHUB_RUN_ATTEMPT,
  GITHUB_STEP_SUMMARY,
} = process.env;

const reason =
  GATE === 'success'
    ? BUDGET === 'false'
      ? 'limit_exhausted'
      : AGENT_REASON ||
        (PREPARE !== 'success' || INVOKE === 'skipped' || PUBLISH === 'failure'
          ? 'infra'
          : 'agent_failed')
    : 'infra';
const run = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/attempts/${GITHUB_RUN_ATTEMPT}`;

let sha = process.env.HEAD_SHA || 'недоступен';
if (TARGET) {
  try {
    sha = json(`${repoPath()}/pulls/${Number(TARGET)}`).head.sha;
  } catch {
    console.error('Current head SHA is unavailable; reporting the last checked SHA.');
  }
}

const message = [
  '## Нужен человек',
  '',
  `- Причина — \`${reason}\``,
  `- Агент — ${ROLE === 'review' ? 'независимое ревью' : 'интерактивный'}`,
  ...(LIMIT ? [`- Предыдущие попытки — ${USED} из ${LIMIT}`] : []),
  `- Head SHA — \`${sha}\``,
  `- [Логи запуска](${run})`,
  ...(reason === 'limit_exhausted' ? ['', 'Модель не вызывалась.'] : []),
].join('\n');
appendFileSync(GITHUB_STEP_SUMMARY, `${message}\n`);
if (TARGET) {
  execFileSync('gh', ['pr', 'comment', TARGET, '--repo', GITHUB_REPOSITORY, '--body-file', '-'], {
    input: message,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}
