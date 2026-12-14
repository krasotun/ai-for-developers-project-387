import { pathToFileURL } from 'node:url';
import { output } from './github-api.mjs';

export const MAX_ATTEMPTS = 3;

export function buildState(candidate, failure) {
  const outcome = !failure ? 'success' : failure.infra ? 'infra' : 'check_failed';
  return {
    attempt: candidate.attempt,
    baseSha: candidate.baseSha,
    sha: candidate.sha,
    files: candidate.files,
    result: candidate.result,
    formatted: candidate.formatted ?? [],
    failure: failure
      ? {
          kind: failure.kind,
          tasks: failure.tasks ?? [],
          excerpt: String(failure.excerpt ?? '').slice(0, 8000),
          infra: Boolean(failure.infra),
        }
      : null,
    outcome,
  };
}

export function decide(attempts, { gate, budget }) {
  if (gate !== 'success') return { status: 'infra', state: '', sha: '', attempt: 0, ran: 0 };
  if (budget === 'false')
    return { status: 'limit_exhausted', state: '', sha: '', attempt: 0, ran: 0 };

  const ran = attempts.filter((item) => item.outcome).length;
  const green = [...attempts].reverse().find((item) => item.outcome === 'success' && item.state);
  if (green)
    return {
      status: 'success',
      state: green.state,
      sha: green.sha,
      attempt: green.attempt,
      ran,
    };

  const failed = [...attempts].reverse().find((item) => item.state);
  if (failed)
    return {
      status: failed.outcome || 'check_failed',
      state: failed.state,
      sha: failed.sha,
      attempt: failed.attempt,
      ran,
    };

  const last = [...attempts].reverse().find((item) => item.outcome);
  return {
    status: last?.outcome || 'infra',
    state: '',
    sha: last?.sha || '',
    attempt: last?.attempt || 0,
    ran,
  };
}

function result() {
  const env = process.env;
  let outcome;
  if (env.BUDGET === 'false') outcome = 'limit_exhausted';
  else if (env.MODEL !== 'success')
    outcome = env.PREPARE === 'success' ? env.MODEL_REASON || 'agent_failed' : 'infra';
  else if (env.VERIFY !== 'success' || !env.STATE) outcome = 'infra';
  else outcome = env.OUTCOME || 'infra';
  output({
    outcome,
    state: env.STATE || '',
    sha: env.SHA || '',
    attempt: env.ATTEMPT || '',
    budget: env.BUDGET || '',
    used: env.USED || '',
    limit: env.LIMIT || '',
  });
}

function decideFromEnv() {
  const attempts = [1, 2, 3].map((attempt) => ({
    attempt,
    outcome: process.env[`A${attempt}_OUTCOME`] || '',
    state: process.env[`A${attempt}_STATE`] || '',
    sha: process.env[`A${attempt}_SHA`] || '',
  }));
  const result = decide(attempts, { gate: process.env.GATE, budget: process.env.BUDGET });
  // GitHub does not propagate a job output literally named "status".
  output({
    decision: result.status,
    state: result.state,
    sha: result.sha,
    ran: result.ran,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (mode === 'result') result();
  else if (mode === 'decide') decideFromEnv();
  else throw new Error('Unexpected mode');
}
