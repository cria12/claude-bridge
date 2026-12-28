import { EventEmitter, once } from 'node:events';
import fs from 'node:fs/promises';
import { HOST } from './config.js';
import { ContextFiles } from './context.js';
import { Inbox } from './inbox.js';
import { createServer } from './server.js';
import { Store } from './store.js';
import { TranscriptWatcher } from './watcher.js';

const SCAN_MS = 1000;
const WRITE_DELAY_MS = 400;

/** Wires the parts together. Returns the listening port and a function that shuts everything down. */
export async function startBridge(config, log) {
  for (const dir of [config.home, config.projectsDir, config.inboxDir, config.processedDir, config.failedDir]) {
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  }
  await fs.chmod(config.home, 0o700);

  const store = new Store(config.database);
  const contexts = new ContextFiles(store, config.projectsDir);
  const changes = new EventEmitter();
  const dirty = new Set();
  let writeTimer = null;
  let writing = Promise.resolve();

  const flush = () => {
    writeTimer = null;
    const slugs = [...dirty];
    dirty.clear();
    writing = writing.then(async () => {
      for (const slug of slugs) {
        await contexts.write(slug).catch((error) => log('context.failed', { project: slug, error: error.message }));
      }
    });
  };
  const onChange = (slugs) => {
    for (const slug of slugs) dirty.add(slug);
    // Not reset by later changes, so a busy session cannot postpone the write forever.
    writeTimer ??= setTimeout(flush, WRITE_DELAY_MS);
    changes.emit('change', slugs);
  };

  const server = createServer({ home: config.home, store, contexts, changes, onChange, log });
  try {
    // Taking the port first guarantees a single daemon before any scanning starts.
    server.listen(config.port, HOST);
    await once(server, 'listening');
  } catch (error) {
    server.emit('close');
    store.close();
    throw error;
  }

  const watcher = new TranscriptWatcher({
    store, dir: config.transcriptsDir, backfillDays: config.backfillDays, onChange, log,
  });
  const inbox = new Inbox({ config, store, onChange, log });

  let stopped = false;
  const repeat = async (name, scan) => {
    let lastError = null;
    while (!stopped) {
      try {
        await scan();
        lastError = null;
      } catch (error) {
        // The same failure every second would flood the log.
        if (error.message !== lastError) log(`${name}.failed`, { error: error.message });
        lastError = error.message;
      }
      await new Promise((resolve) => { setTimeout(resolve, SCAN_MS); });
    }
  };
  const loops = [repeat('watcher', () => watcher.scan()), repeat('inbox', () => inbox.scan())];

  return {
    port: server.address().port,
    async stop() {
      if (stopped) return;
      stopped = true;
      watcher.stop();
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await Promise.all([closed, ...loops]);
      clearTimeout(writeTimer);
      flush();
      await writing;
      store.close();
    },
  };
}
