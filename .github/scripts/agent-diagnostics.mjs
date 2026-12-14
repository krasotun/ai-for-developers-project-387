const MAX_LINES = 80;
const MAX_CHARS = 8000;

const ansi = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const timestamp = /^\d{4}-\d\d-\d\dT[0-9:.]+Z\s+/;

const errorMarkers = [
  /ERROR/,
  /::error/,
  /AssertionError/,
  /\bExpected\b/,
  /\bReceived\b/,
  /\bFAIL\b/,
  /[×✖✘✗]/,
  /\berror (?:CS|TS|NU|MSB)\d+/,
  /\bfailed\b/i,
  /Prettier/,
  /Code style issues/,
  /^[-+]{3} /,
  /^@@ /,
];

const infraMarkers = [
  /Failed to connect/i,
  /Connection refused/i,
  /ECONNREFUSED/,
  /ETIMEDOUT/,
  /npm ERR! network/,
  /getaddrinfo/i,
  /Could not resolve host/i,
  /server disconnected/i,
  /No space left on device/i,
  /out of memory/i,
  /\bKilled\b/,
  /SIGKILL/,
  /Failed to install/i,
  /curl: \(\d+\)/,
  /502 Bad Gateway/,
];

const codeMarkers = [/error (?:CS|TS|NU|MSB)\d+/, /AssertionError/, /::error file=/];

function cleanLine(line) {
  return line.replace(ansi, '').replace(timestamp, '').trimEnd();
}

function isErrorLine(line) {
  return errorMarkers.some((marker) => marker.test(line));
}

export function diagnose(log) {
  const lines = String(log ?? '')
    .slice(-2_000_000)
    .replace(/\r/g, '')
    .split('\n')
    .map(cleanLine);

  const tasks = [];
  const selected = new Set();
  const tailStart = Math.max(0, lines.length - 30);
  let currentTask = '';

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const label = /^\[([^\]]+)\]\s*(.*)$/.exec(line);
    if (label) currentTask = label[1];
    if (/ERROR task failed/.test(line) && currentTask && !tasks.includes(currentTask))
      tasks.push(currentTask);
    if (isErrorLine(line)) {
      if (currentTask && /::error|ERROR task failed/.test(line) && !tasks.includes(currentTask))
        tasks.push(currentTask);
      for (let offset = -2; offset <= 2; offset++) {
        const position = index + offset;
        if (position >= 0 && position < lines.length) selected.add(position);
      }
    }
  }
  for (let index = tailStart; index < lines.length; index++) selected.add(index);

  const picked = [...selected].sort((left, right) => left - right);
  const excerpt = [];
  let previous = -2;
  let size = 0;
  for (const index of picked) {
    const line = lines[index];
    if (!line.trim()) continue;
    if (index !== previous + 1 && excerpt.length) excerpt.push('...');
    if (excerpt.length >= MAX_LINES || size + line.length + 1 > MAX_CHARS) break;
    excerpt.push(line);
    size += line.length + 1;
    previous = index;
  }
  if (picked.length && excerpt.length >= MAX_LINES) excerpt.push('... вывод усечён');

  const text = excerpt.join('\n');
  const hasCodeError = codeMarkers.some((marker) => marker.test(text));
  const infra = !hasCodeError && infraMarkers.some((marker) => marker.test(text));

  return {
    tasks: tasks.slice(0, 10),
    excerpt: text.slice(0, MAX_CHARS),
    infra,
  };
}
