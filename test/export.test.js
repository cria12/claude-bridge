import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { crc32 } from 'node:zlib';
import { startBridge } from '../src/bridge.js';
import { loadConfig } from '../src/config.js';
import { parseConversation, splitObjects } from '../src/export.js';
import { tempDir } from './helpers.js';

const conversation = (id, name, ...texts) => ({
  uuid: id, name, created_at: '2026-01-02T10:00:00Z', updated_at: '2026-01-02T11:00:00Z', account: { uuid: 'me' },
  chat_messages: texts.map((text, index) => ({
    uuid: `${id}-${index}`, sender: index % 2 ? 'assistant' : 'human', created_at: `2026-01-02T10:0${index}:00Z`,
    text, content: [{ type: 'thinking', thinking: 'private' }, { type: 'text', text }],
  })),
});

/** A minimal uncompressed .zip with one file. */
function zip(name, text) {
  const data = Buffer.from(text);
  const title = Buffer.from(name);
  const common = Buffer.alloc(26);
  common.writeUInt16LE(20, 0);
  common.writeUInt32LE(crc32(data), 10);
  common.writeUInt32LE(data.length, 14);
  common.writeUInt32LE(data.length, 18);
  common.writeUInt16LE(title.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04'), common, title, data]);
  const central = Buffer.concat([Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), common, Buffer.alloc(14), title]);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(1, 4);
  end.writeUInt16LE(1, 6);
  end.writeUInt32LE(central.length, 8);
  end.writeUInt32LE(local.length, 12);
  return Buffer.concat([local, central, Buffer.from('PK\x05\x06'), end]);
}

async function start(t) {
  const home = tempDir(t);
  const config = { ...loadConfig({ CLAUDE_BRIDGE_HOME: home, CLAUDE_BRIDGE_TRANSCRIPTS: path.join(home, 'none') }), port: 0 };
  const bridge = await startBridge(config, () => {});
  t.after(() => bridge.stop());
  const base = `http://127.0.0.1:${bridge.port}`;
  const send = (url, type, body) => fetch(base + url, { method: 'POST', headers: { 'content-type': type }, body });
  return {
    home,
    upload: (body) => send('/api/import', 'application/zip', body),
    move: (body) => send('/api/move-conversation', 'application/json', JSON.stringify(body)),
    get: async (url) => (await fetch(base + url)).json(),
  };
}

test('objects are found wherever the chunks are cut', async () => {
  const objects = [{ a: 'chaves } { "aspas" \\', b: { c: [{}] } }, { d: 'ação 🙂' }];
  const bytes = Buffer.from(JSON.stringify(objects, null, 1));
  for (const size of [1, 2, 3, 7, 1000]) {
    const chunks = Array.from({ length: Math.ceil(bytes.length / size) }, (_, i) => bytes.subarray(i * size, (i + 1) * size));
    const found = [];
    for await (const text of splitObjects(chunks)) found.push(JSON.parse(text));
    assert.deepEqual(found, objects);
  }
  const sizes = [];
  for await (const text of splitObjects([Buffer.from(`[{"x":"${'y'.repeat(50)}"},{"z":1}]`)], 20)) sizes.push(text);
  assert.deepEqual(sizes, [null, '{"z":1}']);
  await assert.rejects(async () => { for await (const _ of splitObjects([Buffer.from('[{"a":')])); }, /incomplete/);
});

test('only what was said is kept', () => {
  const parsed = parseConversation(conversation('c', '', 'Olá mundo', 'Oi'));
  assert.equal(parsed.title, 'Olá mundo');
  assert.deepEqual(parsed.messages.map((message) => [message.role, message.text]), [['user', 'Olá mundo'], ['assistant', 'Oi']]);
  for (const bad of [null, 5, {}, { uuid: 'x' }, { uuid: 'x', chat_messages: [null, { sender: 'human' }] }]) {
    assert.equal(parseConversation(bad), null);
  }
});

test('an export is imported once, shown per conversation and can be sorted into projects', async (t) => {
  const { upload, move, get, home } = await start(t);
  const file = zip('conversations.json', JSON.stringify([conversation('c1', 'Paris', 'ida', 'volta'), conversation('c2', 'Linux', 'iso')]));
  const first = await upload(file);
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { conversations: 2, messages: 3, project: 'claude-chat' });
  assert.equal((await (await upload(file)).json()).messages, 0);

  const all = await get('/api/projects/claude-chat');
  assert.deepEqual(all.conversations.map((one) => [one.title, one.messageCount]).sort(), [['Linux', 1], ['Paris', 2]]);
  assert.deepEqual(all.sessions, []);
  const one = await get('/api/projects/claude-chat?conversation=c1');
  assert.deepEqual(one.chat.map((message) => message.content), ['volta', 'ida']);

  assert.equal((await move({ conversation: 'c1', project: 'viagem' })).status, 200);
  assert.equal((await get('/api/projects/viagem')).chat.length, 2);
  assert.equal((await get('/api/projects/claude-chat')).chat.length, 1);
  // A newer export adds to the conversation where the person put it.
  await upload(zip('conversations.json', JSON.stringify([conversation('c1', 'Paris', 'ida', 'volta', 'mais')])));
  assert.equal((await get('/api/projects/viagem')).chat.length, 3);
  const { chats } = await get('/api/projects/viagem/chats');
  assert.deepEqual(chats.map((chat) => [chat.id, chat.source, chat.messageCount]), [['conversation:c1', 'chat', 3]]);

  assert.equal((await move({ conversation: 'nope', project: 'viagem' })).status, 404);
  assert.equal((await move({ conversation: 'c1', project: '../x' })).status, 400);
  assert.deepEqual(fs.readdirSync(home).filter((name) => name.endsWith('.zip')), []);
});

test('other files are refused with a reason', async (t) => {
  const { upload } = await start(t);
  for (const body of [Buffer.from('not a zip'), zip('other.json', '[]')]) {
    const response = await upload(body);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /not a claude.ai export/);
  }
});
