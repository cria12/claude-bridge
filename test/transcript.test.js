import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { LIMITS, MAX_TEXT_CHARS, StringElider, parseLine, readLines } from '../src/transcript.js';
import { jsonl, record, tempDir } from './helpers.js';

async function read(t, content, limits, position = 0) {
  const file = path.join(tempDir(t), 'a.jsonl');
  await fs.writeFile(file, content);
  const handle = await fs.open(file);
  const lines = [];
  try {
    for await (const line of readLines(handle, position, (await handle.stat()).size, limits)) lines.push(line);
  } finally {
    await handle.close();
  }
  return lines;
}

const text = (value) => parseLine(JSON.stringify(record('user', value)))?.text ?? null;

test('lines are split correctly at every chunk size, with byte offsets', async (t) => {
  const content = '{"a":"é"}\n\n{"b":"日本"}\nunfinished';
  for (let chunk = 1; chunk <= 12; chunk++) {
    const lines = await read(t, content, { ...LIMITS, chunk });
    assert.deepEqual(lines.map((line) => line.text), ['{"a":"é"}', '', '{"b":"日本"}']);
    assert.equal(lines.at(-1).end, Buffer.byteLength(content) - 'unfinished'.length);
  }
});

test('text after several megabytes of images is kept', async (t) => {
  const image = { type: 'image', source: { type: 'base64', data: 'A'.repeat(420_000) } };
  const entry = record('user', [...Array(14).fill(image), { type: 'text', text: 'the actual question' }]);
  const line = jsonl(entry);
  assert.ok(line.length > 5_700_000);
  const [result] = await read(t, line);
  assert.ok(result.text.length < LIMITS.compact);
  assert.equal(parseLine(result.text).text, 'the actual question');
  assert.equal(result.end, line.length);
});

test('cutting a string always leaves valid JSON', () => {
  const value = 'ab\\"\\\\\n\u0001é日😀"}{'.repeat(20);
  const inputs = [JSON.stringify({ k: value, z: 'end' }), JSON.stringify({ k: value, z: 'end' }).replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)];
  for (const input of inputs) {
    const bytes = Buffer.from(input);
    for (let limit = 4; limit < 80; limit++) {
      const elider = new StringElider(limit, 10_000);
      for (let i = 0; i < bytes.length; i += 7) elider.push(bytes.subarray(i, i + 7));
      const parsed = JSON.parse(elider.toString());
      assert.ok(value.startsWith(parsed.k) && parsed.k.length > 0);
      assert.equal(parsed.z, 'end');
    }
  }
});

test('a line that cannot be reduced is skipped and the next one is read', async (t) => {
  const huge = JSON.stringify(Array(5000).fill(12345));
  const lines = await read(t, `${huge}\n{"ok":1}\n`, { chunk: 512, direct: 1024, string: 100, compact: 2048 });
  assert.deepEqual(lines.map((line) => line.text), [null, '{"ok":1}']);
});

test('only the conversation is kept', () => {
  assert.equal(text('hello'), 'hello');
  assert.equal(text([{ type: 'tool_result', content: 'secret output' }]), null);
  assert.equal(text([{ type: 'text', text: '<system-reminder>x</system-reminder>hi' }]), 'hi');
  assert.equal(text('<system-reminder>cut off'), null);
  assert.equal(text('<command-name>/clear</command-name>'), null);
  assert.equal(text('<bash-input>env</bash-input>'), null);
  const assistant = record('assistant', [{ type: 'thinking', thinking: 'private' }, { type: 'text', text: 'done' }]);
  assert.equal(parseLine(JSON.stringify(assistant)).text, 'done');
  for (const flag of ['isSidechain', 'isMeta', 'isCompactSummary']) {
    assert.equal(parseLine(JSON.stringify(record('user', 'x', { [flag]: true }))), null, flag);
  }
  assert.equal(parseLine(JSON.stringify(record('user', 'x', { origin: { kind: 'task-notification' } }))), null);
});

test('long text is cut and marked', () => {
  const result = text('x'.repeat(MAX_TEXT_CHARS + 1));
  assert.match(result, /\[truncated\]$/);
});

test('titles are read and unexpected input is ignored', () => {
  assert.deepEqual(parseLine('{"type":"ai-title","aiTitle":" T ","sessionId":"s"}'), { kind: 'title', sessionId: 's', title: 'T' });
  for (const bad of ['', '{', 'null', '[]', '5', '{"type":"user"}', '{"type":"user","sessionId":"s","uuid":"u","cwd":"/","timestamp":"no","message":null}']) {
    assert.equal(parseLine(bad), null, bad);
  }
});
