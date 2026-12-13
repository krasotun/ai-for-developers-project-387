import { execFileSync } from 'node:child_process';

export function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
}

export function inventory(sha) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid base commit');
  const files = new Map();
  for (const entry of git('ls-tree', '-rz', sha).split('\0')) {
    const match = /^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/.exec(entry);
    if (match) files.set(match[3], { mode: match[1], oid: match[2] });
  }
  return files;
}

export function read(files, path) {
  const file = files.get(path);
  if (!file || Number(git('cat-file', '-s', file.oid)) > 300000)
    throw new Error('Unavailable file');
  const text = git('cat-file', 'blob', file.oid);
  if (/[\0\uFFFD]/.test(text)) throw new Error('Expected UTF-8 text');
  return text;
}

export function isSource(path) {
  return /(?:\.(?:[cm]?[jt]sx?|html|s?css|cs|csproj|sql|tsp|sh|json|ya?ml|toml|pkl)|Dockerfile)$/i.test(
    path,
  );
}

export async function withSources(
  files,
  messages,
  complete,
  { rounds, remaining, requireRead, validate },
) {
  let checked = !requireRead;
  for (let round = 0; round <= rounds; round++) {
    const content = await complete(messages, true);
    const result = JSON.parse(content);
    if (!Object.hasOwn(result, 'read')) {
      if (!checked) throw new Error('Source check required');
      const problem = validate?.(result);
      if (!problem) return result;
      if (round === rounds) throw new Error(problem);
      messages.push({ role: 'assistant', content }, { role: 'user', content: problem });
      continue;
    }
    if (
      round === rounds ||
      Object.keys(result).length !== 1 ||
      !Array.isArray(result.read) ||
      !result.read.length ||
      result.read.length > 25
    )
      break;
    const data = result.read.map((path) => {
      const text = read(files, path);
      remaining -= text.length;
      if (remaining < 0) throw new Error('Read limit exceeded');
      return { path, text };
    });
    if (!checked) checked = data.some(({ path, text }) => text.trim() && requireRead(path));
    messages.push({ role: 'assistant', content }, { role: 'user', content: JSON.stringify(data) });
  }
  throw new Error('Read limit exceeded');
}
