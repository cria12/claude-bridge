import fs from 'node:fs';
import path from 'node:path';
import { startBridge } from './bridge.js';
import { HOST, loadConfig } from './config.js';

process.umask(0o077);

// Messages never go to the log, only operation names and error descriptions.
const log = (event, details = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), event, ...details }));

try {
  const config = loadConfig();
  const bridge = await startBridge(config, log);
  const pidFile = path.join(config.home, 'bridge.pid');
  fs.writeFileSync(pidFile, `${process.pid}\n`);
  log('started', { url: `http://${HOST}:${bridge.port}`, pid: process.pid });

  const stop = async (signal) => {
    log('stopping', { signal });
    await bridge.stop();
    fs.rmSync(pidFile, { force: true });
  };
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      stop(signal).catch((error) => {
        log('stop.failed', { error: error.message });
        process.exit(1);
      });
    });
  }
} catch (error) {
  log('start.failed', {
    error: error.code === 'EADDRINUSE' ? `Port ${error.port} is already in use` : error.message,
  });
  process.exitCode = 1;
}
