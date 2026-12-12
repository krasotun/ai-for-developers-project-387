import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

export function api(endpoint, paginate = false, accept = 'application/vnd.github+json') {
  const args = ['api', '-H', `Accept: ${accept}`, endpoint];
  if (paginate) args.push('--paginate', '--slurp');
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

export function json(endpoint) {
  return JSON.parse(api(endpoint));
}

export function pages(endpoint) {
  return JSON.parse(api(endpoint, true));
}

export function output(fields) {
  for (const [name, value] of Object.entries(fields)) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  }
}

export function event() {
  return JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
}

export function repoPath() {
  return `repos/${process.env.GITHUB_REPOSITORY}`;
}
