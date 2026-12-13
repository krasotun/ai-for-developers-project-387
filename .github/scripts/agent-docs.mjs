import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function projectDocs() {
  const paths = [
    'AGENTS.md',
    'docs/agents/issue-tracker.md',
    'docs/agents/triage-labels.md',
    'docs/agents/domain.md',
    'GLOSSARY.md',
  ];
  if (existsSync('docs/adr')) {
    for (const file of readdirSync('docs/adr')) {
      if (file.endsWith('.md')) paths.push(join('docs/adr', file));
    }
  }
  return paths.map((path) => readFileSync(path, 'utf8')).join('\n');
}
