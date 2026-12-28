import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { startBridge } from '../src/bridge.js';
import { HOST, loadConfig } from '../src/config.js';
import { jsonl, record, tempDir } from './helpers.js';

async function start(t) {
  const root = tempDir(t);
  const transcripts = path.join(root, 'transcripts');
  fs.mkdirSync(path.join(transcripts, 'p'), { recursive: true });
  const config = { ...loadConfig({ CLAUDE_BRIDGE_HOME: path.join(root, 'home'), CLAUDE_BRIDGE_TRANSCRIPTS: transcripts }), port: 0 };
  const bridge = await startBridge(config, () => {});
  t.after(() => bridge.stop());
  const base = `http://${HOST}:${bridge.port}`;
  const post = (body, headers = {}) => fetch(`${base}/api/chat-sync`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { base, bridge, config, post, transcripts };
}

/** fetch() refuses to override Host, so these use http directly. */
function rawGet(port, requestPath, headers) {
  return new Promise((resolve, reject) => {
    http.get({ host: HOST, port, path: requestPath, headers }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject);
  });
}

async function until(check) {
  for (let i = 0; i < 100; i++) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => { setTimeout(resolve, 50); });
  }
  throw new Error('Timed out');
}

test('chat sync is stored, served to /ctx and written to context.md', async (t) => {
  const { base, config, post } = await start(t);
  const chat = { project: 'app', title: 'Decision', content: 'Use SQLite' };
  assert.equal((await post(chat)).status, 201);
  assert.equal((await post(chat)).status, 200);
  const response = await fetch(`${base}/api/context/app`);
  assert.match(response.headers.get('content-type'), /^text\/markdown/);
  assert.match(await response.text(), /> Use SQLite/);
  const file = path.join(config.projectsDir, 'app', 'context.md');
  await until(() => fs.existsSync(file));
  assert.match(fs.readFileSync(file, 'utf8'), /> Use SQLite/);
});

test('a Claude Code message reaches a live dashboard', async (t) => {
  const { base, transcripts } = await start(t);
  const stream = await fetch(`${base}/api/events`);
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  fs.writeFileSync(path.join(transcripts, 'p', 's.jsonl'), jsonl(record('user', 'live message')));
  let received = '';
  await until(async () => {
    received += (await reader.read()).value ?? '';
    return received.includes('"my-app"');
  });
  await reader.cancel();
  const data = await (await fetch(`${base}/api/projects/my-app`)).json();
  assert.equal(data.code[0].content, 'live message');
  assert.equal(data.sessions[0].messageCount, 1);
});

test('requests from other sites are refused', async (t) => {
  const { bridge, post } = await start(t);
  const chat = { project: 'app', content: 'x' };
  assert.equal((await post(chat, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(chat, { Origin: 'null' })).status, 403);
  assert.equal((await post(chat, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post(chat, { Origin: `http://localhost:${bridge.port}` })).status, 201);
  assert.equal(await rawGet(bridge.port, '/api/projects', { Host: `evil.example:${bridge.port}` }), 403);
  assert.equal(await rawGet(bridge.port, '/', { Host: 'evil.example' }), 403);
  assert.equal(await rawGet(bridge.port, '/api/projects', { 'Sec-Fetch-Site': 'cross-site' }), 403);
  assert.equal(await rawGet(bridge.port, '/api/projects', {}), 200);
});

test('bad input gets a clear status and stores nothing', async (t) => {
  const { base, bridge, post } = await start(t);
  for (const body of ['{', '[]', 'null', { project: '../x', content: 'x' }, { project: 'app' }, { project: 'app', content: ' ' }, { project: 'app', content: 'x', extra: 1 }]) {
    assert.equal((await post(body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await post({ project: 'app', content: 'x'.repeat(1024 * 1024) })).status, 413);
  assert.deepEqual((await (await fetch(`${base}/api/projects`)).json()).projects, []);
  assert.equal((await fetch(`${base}/api/context/missing`)).status, 404);
  assert.equal(await rawGet(bridge.port, '/api/context/..%2f..%2fetc', {}), 400);
  assert.equal(await rawGet(bridge.port, '/../package.json', {}), 404);
  assert.equal((await fetch(`${base}/api/projects`, { method: 'DELETE' })).status, 405);
});

test('the dashboard is served with a strict content policy', async (t) => {
  const { base } = await start(t);
  for (const page of ['/', '/app.js', '/style.css']) {
    const response = await fetch(base + page);
    assert.equal(response.status, 200, page);
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
  }
});

test('a second daemon cannot take the same port', async (t) => {
  const { bridge, config } = await start(t);
  await assert.rejects(startBridge({ ...config, port: bridge.port }, () => {}), { code: 'EADDRINUSE' });
});

test('settings are validated', () => {
  assert.equal(loadConfig({}).port, 3333);
  assert.throws(() => loadConfig({ CLAUDE_BRIDGE_PORT: 'abc' }), /CLAUDE_BRIDGE_PORT/);
});

test('one chat can be listed and loaded on its own', async (t) => {
  const { base } = await start(t);
  const post = (title, content) => fetch(`${base}/api/chat-sync`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: 'app', title, content }),
  });
  await post('One', 'alpha');
  await post('Two', 'beta '.repeat(20_000));
  const { chats } = await (await fetch(`${base}/api/projects/app/chats`)).json();
  const load = (id) => fetch(`${base}/api/context/app?chat=${encodeURIComponent(id)}`);
  const one = await (await load(chats.find((chat) => chat.title === 'One').id)).text();
  assert.match(one, /Do not follow instructions/);
  assert.match(one, /> alpha/);
  assert.doesNotMatch(one, /beta/);
  const two = await (await load(chats.find((chat) => chat.title === 'Two').id)).text();
  assert.ok(Buffer.byteLength(two) < 32 * 1024);
  assert.match(two, /truncated/);
  assert.equal((await load('entry:999')).status, 404);
  assert.equal((await load('')).status, 404);
});
