import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { createMcp, daemonClient } from '../src/mcp.js';

const PAGES = {
  '/api/projects': JSON.stringify({ projects: [
    { slug: 'app', rootPath: '/work/app', updatedAt: 3, title: 'private chat title', chatCount: 1, codeCount: 5 },
    { slug: 'scratch', rootPath: '/tmp/x', updatedAt: 2, title: null, chatCount: 0, codeCount: 1 },
    { slug: 'only-chat', rootPath: null, updatedAt: 1, title: 'x', chatCount: 1, codeCount: 0 },
  ] }),
  '/api/projects/app/chats': JSON.stringify({ chats: [
    { id: 'session:a b', source: 'code', title: 'Fix', updatedAt: 3, messageCount: 5 },
    { id: 'entry:1', source: 'chat', title: 'Not Code', updatedAt: 1, messageCount: 1 },
  ] }),
  '/api/context/app?chat=session%3Aa%20b': 'the session text',
};
const get = async (path) => {
  if (!Object.hasOwn(PAGES, path)) throw new Error(`unexpected ${path}`);
  return PAGES[path];
};
const client = () => {
  const handle = createMcp({ get });
  return async (method, params) => (await handle({ jsonrpc: '2.0', id: 1, method, params }));
};
const call = async (name, input) => (await client()('tools/call', { name, arguments: input })).result;

test('the show tool points at a widget that can be read', async () => {
  const send = client();
  const { result: { tools } } = await send('tools/list');
  const { resourceUri } = tools.find((tool) => tool.name === 'show_code_chats')._meta.ui;
  const { result: { contents: [page] } } = await send('resources/read', { uri: resourceUri });
  assert.equal(page.mimeType, 'text/html;profile=mcp-app');
  assert.match(page.text, /^<!doctype html>/);
  assert.doesNotMatch(page.text, /innerHTML|https?:\/\//);
  assert.equal((await send('resources/read', { uri: 'file:///etc/passwd' })).error.code, -32002);
});

test('only Claude Code projects and sessions are offered', async () => {
  const { structuredContent, content } = await call('show_code_chats');
  assert.deepEqual(structuredContent.projects.map((project) => [project.slug, project.temporary]), [['app', false], ['scratch', true]]);
  assert.doesNotMatch(JSON.stringify([structuredContent, content]), /private chat title/);
  assert.deepEqual((await call('list_code_chats', { project: 'app' })).structuredContent.chats.map((chat) => chat.id), ['session:a b']);
  assert.equal((await call('read_code_chat', { project: 'app', chat: 'session:a b' })).content[0].text, 'the session text');
  assert.equal((await call('read_code_chat', { project: 'app', chat: 'entry:1' })).isError, true);
});

test('bad input is refused before it reaches a URL', async () => {
  for (const project of ['../x', 'a/b', undefined, 5]) {
    const result = await call('list_code_chats', { project });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /^Invalid/);
  }
  const send = client();
  assert.equal((await send('tools/call', { name: 'constructor' })).error.code, -32602);
  assert.equal((await send('nope')).error.code, -32601);
  assert.equal(await createMcp({ get })({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('a missing chat carries a code the widget can translate', async () => {
  const server = http.createServer((request, response) => response.writeHead(404).end());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const handle = createMcp({ get: daemonClient({ port: server.address().port }) });
  const { result } = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_code_chats', arguments: { project: 'gone' } } });
  server.close();
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, { error: 'missing' });
});

for (const file of ['widget/chat/index.html', 'widget/bridge-projects/hooks/strings.ts']) {
  test(`every language has all the text: ${file}`, () => {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const strings = Function(`return ${source.match(/const STRINGS = (\{\n[^]*?\n\})/)[1]}`)();
    const shape = (texts) => Object.entries(texts).map(([key, text]) => [key, text.match(/\{\w+\}/g)?.sort() ?? []]);
    assert.deepEqual(Object.keys(strings), ['en', 'pt', 'es', 'fr', 'de', 'it', 'ja', 'zh']);
    for (const texts of Object.values(strings)) assert.deepEqual(shape(texts), shape(strings.en));
  });
}

test('a stopped daemon is started once, and a failure is explained', async (t) => {
  const server = http.createServer((request, response) => response.end('up'));
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  let starts = 0;
  const read = daemonClient({ port }, async () => {
    starts += 1;
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
  });
  assert.deepEqual(await Promise.all([read('/a'), read('/b')]), ['up', 'up']);
  assert.equal(starts, 1);
  const broken = daemonClient({ port: 1 }, async () => { throw new Error('no'); });
  await assert.rejects(broken('/a'), { code: 'stopped', message: /could not be started/ });
});

test('it speaks line-delimited JSON over stdio and ends with its input', async () => {
  const child = spawn(process.execPath, [new URL('../src/mcp.js', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  child.stdin.write('not json\n');
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'initialize', params: { protocolVersion: '2025-06-18' } })}\n`);
  const answer = JSON.parse((await lines.next()).value);
  assert.equal(answer.id, 7);
  assert.equal(answer.result.protocolVersion, '2025-06-18');
  child.stdin.end();
  const [code] = await once(child, 'exit');
  assert.equal(code, 0);
});
