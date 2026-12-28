import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Store } from '../src/store.js';
import { TranscriptWatcher } from '../src/watcher.js';
import { jsonl, record, tempDir } from './helpers.js';

function setup(t) {
  const root = tempDir(t);
  const dir = path.join(root, 'transcripts');
  fs.mkdirSync(path.join(dir, '-work-my-app'), { recursive: true });
  const store = new Store(path.join(root, 'bridge.db'));
  t.after(() => store.close());
  const changes = [];
  const create = () => new TranscriptWatcher({
    store, dir, backfillDays: 7, onChange: (slugs) => changes.push(...slugs), log: () => {},
  });
  const contents = () => store.messages('my-app', { source: 'code' }).map((m) => m.content).reverse();
  return { dir, file: path.join(dir, '-work-my-app', 'session-1.jsonl'), store, changes, create, contents };
}

test('new lines are picked up once, including across restarts', async (t) => {
  const { file, changes, create, contents } = setup(t);
  fs.writeFileSync(file, jsonl(record('user', 'one')));
  const watcher = create();
  await watcher.scan();
  await watcher.scan();
  assert.deepEqual(changes, ['my-app']);
  fs.appendFileSync(file, jsonl(record('assistant', [{ type: 'text', text: 'two' }])));
  await create().scan();
  assert.deepEqual(contents(), ['one', 'two']);
});

test('a half-written line is read once it is complete', async (t) => {
  const { file, create, contents } = setup(t);
  const line = jsonl(record('user', 'complete é'));
  const bytes = Buffer.from(line);
  const watcher = create();
  fs.writeFileSync(file, bytes.subarray(0, bytes.length - 10));
  await watcher.scan();
  assert.deepEqual(contents(), []);
  fs.appendFileSync(file, bytes.subarray(bytes.length - 10));
  await watcher.scan();
  assert.deepEqual(contents(), ['complete é']);
});

test('a shortened file is read again without duplicates', async (t) => {
  const { file, create, contents } = setup(t);
  const first = record('user', 'first');
  fs.writeFileSync(file, jsonl(first, record('user', 'second message')));
  const watcher = create();
  await watcher.scan();
  fs.writeFileSync(file, jsonl(first, record('user', '3rd')));
  await watcher.scan();
  assert.deepEqual(contents(), ['first', 'second message', '3rd']);
});

test('old messages, old files and subagents are left out', async (t) => {
  const { dir, file, create, contents } = setup(t);
  const old = new Date(Date.now() - 8 * 86_400_000);
  fs.writeFileSync(file, jsonl(record('user', 'old', { timestamp: old.toISOString() }), record('user', 'recent')));
  const stale = path.join(dir, '-work-my-app', 'stale.jsonl');
  fs.writeFileSync(stale, jsonl(record('user', 'in an old file')));
  fs.utimesSync(stale, old, old);
  const nested = path.join(dir, '-work-my-app', 'session-1', 'subagents');
  fs.mkdirSync(nested, { recursive: true });
  fs.writeFileSync(path.join(nested, 'agent.jsonl'), jsonl(record('user', 'from a subagent')));
  await create().scan();
  assert.deepEqual(contents(), ['recent']);
});

test('one unreadable file does not stop the others', async (t) => {
  const { dir, file, create, contents } = setup(t);
  fs.writeFileSync(path.join(dir, '-work-my-app', 'broken.jsonl'), 'not json\n\u0000\n');
  fs.writeFileSync(file, `garbage\n${jsonl(record('user', 'fine'))}`);
  await create().scan();
  assert.deepEqual(contents(), ['fine']);
});

test('a missing transcripts folder is not an error', async (t) => {
  const { dir, create } = setup(t);
  fs.rmSync(dir, { recursive: true });
  await create().scan();
});
