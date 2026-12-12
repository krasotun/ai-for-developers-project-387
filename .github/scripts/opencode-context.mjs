import { pathToFileURL } from 'node:url';
import { event, output } from './github-api.mjs';
import { approvedTickets, getIssueData, issueRoute, mayWrite } from './opencode-issues.mjs';
export { mayWrite };

const appId = 219766164;
const associations = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

export function commandTarget(eventName, payload) {
  const { comment } = payload;
  if (!comment || comment.user.type !== 'User' || !associations.has(comment.author_association)) {
    return null;
  }
  if (!/(?:^|\s)\/(?:opencode|oc)(?=\s|$)/i.test(comment.body)) return null;
  if (eventName === 'issue_comment') {
    return { number: payload.issue.number, isPr: Boolean(payload.issue.pull_request) };
  }
  if (eventName === 'pull_request_review_comment') {
    return { number: payload.pull_request.number, isPr: true };
  }
  return null;
}

export function eligibleBranch(pr, repoId) {
  return (
    pr.state === 'open' &&
    pr.head.repo?.id === repoId &&
    pr.base.repo?.id === repoId &&
    pr.base.ref === 'main' &&
    pr.head.ref !== 'main'
  );
}

export function currentReview(pr, eventPr, repoId) {
  return eligibleBranch(pr, repoId) && !pr.draft && pr.head.sha === eventPr.head.sha;
}

export async function admit(role, eventName, payload, get, rerunActor) {
  if (role === 'command' && eventName === 'issue_comment' && !payload.issue.pull_request) {
    const route = await issueRoute(payload, get, rerunActor);
    if (!route) return null;
    if (route.action !== 'implement') return { triage: route.action };
    const approved = await approvedTickets(route, payload.comment, get);
    return { number: route.issue.number, sha: '', ...approved };
  }
  if (rerunActor && !(await mayWrite(rerunActor, get))) return null;
  if (role === 'command') {
    const target = commandTarget(eventName, payload);
    if (!target || !(await mayWrite(payload.comment.user.login, get))) return null;
    const pr = await get(`pulls/${target.number}`);
    return eligibleBranch(pr, payload.repository.id)
      ? { number: pr.number, sha: pr.head.sha }
      : null;
  }
  const incoming = payload.pull_request;
  if (
    eventName !== 'pull_request' ||
    !incoming ||
    incoming.draft ||
    !eligibleBranch(incoming, payload.repository.id)
  )
    return null;

  const pr = await get(`pulls/${incoming.number}`);
  if (!currentReview(pr, incoming, payload.repository.id)) return null;
  const author = pr.user;
  const trusted =
    (author.type === 'Bot' && author.id === appId) ||
    (author.type === 'User' && (await mayWrite(author.login, get)));
  return trusted ? { number: pr.number, sha: pr.head.sha } : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const payload = event();
  const target = await admit(
    process.argv[2],
    process.env.GITHUB_EVENT_NAME,
    payload,
    getIssueData,
    process.env.GITHUB_RUN_ATTEMPT === '1' ? '' : process.env.RERUN_ACTOR,
  );
  output({ allowed: Boolean(target && !target.triage), ...target });
}
