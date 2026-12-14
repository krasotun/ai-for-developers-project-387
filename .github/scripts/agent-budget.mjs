import { pathToFileURL } from 'node:url';
import { json, output, pages, repoPath } from './github-api.mjs';

const limits = { command: 3, review: 5 };

export async function budget({ role, number, runId, runAttempt }, history) {
  const limit = limits[role];
  if (
    !limit ||
    !Number.isSafeInteger(number) ||
    number <= 0 ||
    !Number.isSafeInteger(runId) ||
    runId <= 0 ||
    !Number.isSafeInteger(runAttempt) ||
    runAttempt <= 0
  ) {
    throw new Error('Invalid budget identity');
  }

  let used = 0;
  const expectedName = `Agent ${role} PR-${number}`;
  const current = await history.current(runId);
  if (current.display_title !== expectedName || current.run_attempt !== runAttempt) {
    throw new Error('Current run does not match the budget identity');
  }
  const runs = await history.runs();
  if (runAttempt > 1 && !runs.some((run) => run.id === runId && run.run_attempt === runAttempt)) {
    throw new Error('Current run attempt is missing from Actions history');
  }

  for (const run of runs) {
    if (run.display_title !== expectedName) continue;
    const previousAttempts = run.id === runId ? runAttempt - 1 : run.run_attempt;
    for (let attempt = previousAttempts; attempt >= 1; attempt--) {
      const jobs = await history.jobs(run.id, attempt);
      const admitted = jobs.find(
        (job) => job.name.split(' / ').at(-1) === expectedName && job.conclusion !== 'skipped',
      );
      if (!admitted) continue;
      if (admitted.status !== 'completed') {
        // GitHub serializes jobs. Fail closed if its history still reports a running reservation.
        if (
          admitted.status === 'queued' ||
          admitted.status === 'waiting' ||
          admitted.status === 'pending'
        ) {
          continue;
        }
        throw new Error('Another admitted attempt is still active');
      }
      used++;
      if (used === limit) return { allowed: false, used, limit };
    }
  }
  return { allowed: true, used, limit };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [role, pr] = process.argv.slice(2);
  const repo = repoPath();
  const workflow = role === 'command' ? 'agent.yml' : 'agent-review.yml';
  const result = await budget(
    {
      role,
      number: Number(pr),
      runId: Number(process.env.GITHUB_RUN_ID),
      runAttempt: Number(process.env.GITHUB_RUN_ATTEMPT),
    },
    {
      current: (id) => json(`${repo}/actions/runs/${id}`),
      runs: () =>
        pages(`${repo}/actions/workflows/${workflow}/runs?per_page=100`).flatMap(
          (page) => page.workflow_runs,
        ),
      jobs: (id, attempt) =>
        pages(`${repo}/actions/runs/${id}/attempts/${attempt}/jobs?per_page=100`).flatMap(
          (page) => page.jobs,
        ),
    },
  );
  output(result);
}
