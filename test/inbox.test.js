import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { loadConfig } from '../src/config.js';
import { Inbox, MAX_FILE_BYTES } from '../src/inbox.js';
import { Store } from '../src/store.js';
import { tempDir } from './helpers.js';

function setup(t) {
  const home = tempDir(t);
  const config = loadConfig({ CLAUDE_BRIDGE_HOME: home });
  for (const dir of [config.inboxDir, config.processedDir, config.failedDir]) fs.mkdirSync(dir);
  const store = new Store(config.database);
  t.after(() => store.close());
  const changes = [];
  const inbox = new Inbox({ config, store, onChange: (slugs) => changes.push(...slugs), log: () => {} });
  const put = (name, content) => {
    const file = path.join(config.inboxDir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return file;
  };
  const twice = async () => { await inbox.scan(); await inbox.scan(); };
  return { config, store, changes, inbox, put, twice, home };
}

test('files are imported after they stop changing, then moved', async (t) => {
  const { config, store, changes, inbox, put } = setup(t);
  const file = put('My App/Design notes.md', 'half');
  await inbox.scan();
  fs.appendFileSync(file, ' and the rest');
  await inbox.scan();
  assert.equal(store.projects().length, 0, 'still changing');
  await inbox.scan();
  const [message] = store.messages('my-app', { source: 'chat' });
  assert.equal(message.content, 'half and the rest');
  assert.equal(message.title, 'Design notes');
  assert.deepEqual(changes, ['my-app']);
  assert.equal(fs.readdirSync(config.processedDir).length, 1);
  assert.equal(fs.existsSync(file), false);
});

test('JSON files can name their project', async (t) => {
  const { store, put, twice } = setup(t);
  put('note.json', JSON.stringify({ project: 'app', title: 'T', content: 'hello' }));
  await twice();
  assert.equal(store.messages('app', { source: 'chat' })[0].content, 'hello');
});

test('unusable files go to failed and nothing is stored', async (t) => {
  const { config, store, put, twice, home } = setup(t);
  put('app/bad.json', '{');
  put('app/photo.png', 'x');
  put('app/empty.md', '  ');
  put('app/big.md', Buffer.alloc(MAX_FILE_BYTES + 1, 'x'));
  put('loose.md', 'no project');
  const secret = path.join(home, 'secret.txt');
  fs.writeFileSync(secret, 'private');
  fs.symlinkSync(secret, path.join(config.inboxDir, 'app', 'link.txt'));
  await twice();
  assert.equal(fs.readdirSync(config.failedDir).length, 6);
  assert.equal(store.projects().length, 0);
  assert.equal(fs.readFileSync(secret, 'utf8'), 'private', 'the link target is untouched');
});
