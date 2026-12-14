import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { classify } from './agent-triage.mjs';
import { implement } from './agent-changes.mjs';

export async function complete(messages, json, request = fetch) {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('Missing DeepSeek API key');
  const response = await request('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'deepseek-flash',
      messages,
      thinking: { type: 'disabled' },
      max_tokens: 32768,
      ...(json && { response_format: { type: 'json_object' } }),
    }),
  });
  if (!response.ok) {
    console.error('DeepSeek HTTP %d', response.status);
    throw new Error('Provider failed');
  }
  const { choices, usage } = await response.json();
  const choice = choices?.[0];
  const content = choice?.message?.content;
  if (choice?.finish_reason !== 'stop' || typeof content !== 'string' || !content.trim())
    throw new Error('Invalid or incomplete response');
  if (Number.isSafeInteger(usage?.total_tokens)) console.log('Tokens: %d', usage.total_tokens);
  return content.trim();
}

async function main(mode) {
  const temp = process.env.RUNNER_TEMP;
  const read = (file) => readFileSync(join(temp, file), 'utf8');
  if (mode === 'digest') {
    const content = read('digest-prompt.txt');
    const summary = await complete([{ role: 'user', content }], false);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
    return;
  }
  if (mode === 'implement') {
    const result = await implement(JSON.parse(read('task.json')), complete);
    writeFileSync(join(temp, 'changes.json'), JSON.stringify(result));
    return;
  }
  if (mode === 'triage') {
    const data = JSON.parse(read('triage-context.json'));
    const skill = data.action === 'spec' ? 'to-spec' : 'to-tickets';
    console.log('Skill: %s', skill);
    const result = await classify(data, read(`triage-config/skills/${skill}/SKILL.md`), complete);
    writeFileSync(join(temp, 'triage-result.json'), JSON.stringify(result));
    return;
  }
  if (mode !== 'review') throw new Error('Invalid mode');
  const content = read('agent-review-prompt.txt');
  const result = await complete([{ role: 'user', content }], false);
  writeFileSync(join(temp, 'review.md'), result);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv[2]);
  } catch {
    // Provider errors and JSON parser exceptions may contain private prompt fragments.
    console.error('DeepSeek request or output validation failed.');
    process.exitCode = 1;
  }
}
