import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { redact } from '../src/redact.js';
import { isValidSlug, projectRoot, slugify } from '../src/slug.js';
import { Store } from '../src/store.js';
import { tempDir } from './helpers.js';

const event = (id, overrides = {}) => ({
  kind: 'message', id, sessionId: 's1', cwd: '/work/app', branch: 'main', role: 'user', text: `text ${id}`, at: 1000, ...overrides,
});
const at = (position) => ({ path: '/t.jsonl', inode: 1, position });

function openStore(t) {
  const file = path.join(tempDir(t), 'bridge.db');
  const store = new Store(file);
  t.after(() => store.close());
  return { store, file };
}

test('slugs reject anything that could leave the projects folder', () => {
  for (const bad of ['', '.', '..', '../x', 'a/b', 'a.b', 'A', '-a', 'a b', 'a\n', 'x'.repeat(65), null, 5]) {
    assert.equal(isValidSlug(bad), false, JSON.stringify(bad));
  }
  assert.equal(slugify('  Meu Projeto Ágil! '), 'meu-projeto-agil');
  assert.equal(slugify('../..'), '');
  assert.ok(isValidSlug(slugify('Ünï'.repeat(60))));
  assert.equal(projectRoot('/work/app/.claude/worktrees/fix/src'), '/work/app');
});

test('redaction removes common credentials and leaves prose alone', () => {
  const fake = 'a1B2'.repeat(10);
  const samples = [
    `sk-ant-api03-${fake}`, `ghp_${fake}`, `AKIA${'ABCD1234'.repeat(2)}`, `Authorization: Bearer ${fake}`,
    `DB_PASSWORD="${fake}"`, `{"api_key": "${fake}"}`, `postgres://me:${fake}@host/db`,
    `-----BEGIN RSA PRIVATE KEY-----\n${fake}\n`,
  ];
  for (const sample of samples) assert.ok(!redact(sample).includes(fake.slice(0, 16)), sample.slice(0, 20));
  const prose = 'A basic characterization of tokens and http://localhost:3000/path';
  assert.equal(redact(prose), prose);
});

test('redaction stays fast on hostile input', () => {
  const started = performance.now();
  for (const piece of ['a-', '-----BEGIN PRIVATE KEY-----', '://a:', 'token', 'eyJaaaaaaaaa.']) {
    redact(piece.repeat(Math.ceil(200_000 / piece.length)));
  }
  assert.ok(performance.now() - started < 3000);
});

test('chat entries are stored once and redacted', (t) => {
  const { store } = openStore(t);
  const chat = { project: 'app', title: 'Plan', content: `key ghp_${'a1B2'.repeat(10)}` };
  assert.equal(store.addChat(chat).created, true);
  assert.equal(store.addChat(chat).created, false);
  const [message, ...rest] = store.messages('app', { source: 'chat' });
  assert.equal(rest.length, 0);
  assert.equal(message.content, 'key [REDACTED]');
  assert.throws(() => store.addChat({ project: '../x', content: 'x' }), TypeError);
});

test('events and the file position are saved together or not at all', (t) => {
  const { store } = openStore(t);
  assert.deepEqual(store.ingest([event('a')], at(10)), ['app']);
  assert.throws(() => store.ingest([event('b'), event('c', { role: 'invalid' })], at(20)));
  assert.equal(store.filePosition('/t.jsonl').position, 10);
  assert.deepEqual(store.messages('app', { source: 'code' }).map((m) => m.content), ['text a']);
  assert.deepEqual(store.ingest([event('a')], at(30)), [], 'a repeated message is not a change');
});

test('folders map to projects without mixing same-named folders', (t) => {
  const { store } = openStore(t);
  store.addChat({ project: 'app', content: 'from chat' });
  store.ingest([
    event('a'),
    event('b', { sessionId: 's2', cwd: '/other/app' }),
    event('c', { cwd: '/elsewhere' }), // a session stays in its first project after cd
  ], at(1));
  const slugs = store.projects().map((p) => p.slug);
  assert.equal(slugs.length, 2);
  assert.ok(slugs.includes('app'), 'the chat project was adopted by the first folder');
  assert.equal(store.messages('app', { source: 'code' }).length, 2);
});

test('session titles fall back to the first request', (t) => {
  const { store } = openStore(t);
  store.ingest([event('a', { text: 'Fix the\nlogin' })], at(1));
  assert.equal(store.sessions('app')[0].title, 'Fix the login');
  store.ingest([{ kind: 'title', sessionId: 's1', title: 'Login fix' }], at(2));
  assert.equal(store.sessions('app')[0].title, 'Login fix');
});

test('data survives reopening and files are private', (t) => {
  const file = path.join(tempDir(t), 'bridge.db');
  let store = new Store(file);
  store.addChat({ project: 'app', content: 'kept' });
  assert.equal(fs.statSync(file).mode & 0o077, 0);
  store.close();
  store = new Store(file);
  assert.equal(store.messages('app', { source: 'chat' }).length, 1);
  store.close();
});

test('the project list carries what a picker needs', (t) => {
  const { store } = openStore(t);
  store.addChat({ project: 'app', title: 'Old title', content: 'one', at: 1 });
  store.addChat({ project: 'app', title: 'New title', content: 'two', at: 2 });
  store.addChat({ project: 'app', content: 'untitled', at: 3 });
  store.ingest([event('a')], at(1));
  const [project] = store.projects();
  assert.deepEqual({ ...project }, {
    slug: 'app', rootPath: '/work/app', updatedAt: 1000, title: 'New title', chatCount: 3, codeCount: 1,
  });
});

test('chats lists sessions and entries, and one can be read without the others', (t) => {
  const { store } = openStore(t);
  store.ingest([event('a', { text: 'first question', at: 1000 }), event('b', { sessionId: 's2', text: 'other session', at: 3000 })], at(1));
  store.addChat({ project: 'app', title: 'Plan', content: 'the plan', at: 2000 });
  store.addChat({ project: 'else', title: 'Secret', content: 'not yours', at: 4000 });
  const chats = store.chats('app');
  assert.deepEqual(chats.map((chat) => [chat.source, chat.title]), [
    ['code', 'other session'], ['chat', 'Plan'], ['code', 'first question'],
  ]);
  const read = (slug, id) => store.chatMessages(slug, id, { maxChars: 100 }).map((message) => message.content);
  assert.deepEqual(read('app', chats[0].id), ['other session']);
  assert.deepEqual(read('app', chats[1].id), ['the plan']);
  assert.deepEqual(read('app', store.chats('else')[0].id), []);
  assert.deepEqual(read('app', `${chats[1].id} OR 1=1`), []);
  assert.deepEqual(read('app', 'nonsense'), []);
});
