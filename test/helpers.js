import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** A private directory that disappears with the test. */
export function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-bridge-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

let counter = 0;

/** One transcript line shaped like the ones Claude Code writes. */
export function record(type, content, overrides = {}) {
  counter += 1;
  return {
    type,
    uuid: `uuid-${counter}`,
    sessionId: 'session-1',
    cwd: '/work/my-app',
    gitBranch: 'main',
    timestamp: new Date(Date.now() - 60_000 + counter).toISOString(),
    isSidechain: false,
    message: { role: type, content },
    ...overrides,
  };
}

export const jsonl = (...records) => records.map((entry) => `${JSON.stringify(entry)}\n`).join('');
