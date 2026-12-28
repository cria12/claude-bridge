import os from 'node:os';
import path from 'node:path';

// Not configurable on purpose: there is no login, so the server must never leave loopback.
export const HOST = '127.0.0.1';

function integer(env, name, fallback, min, max) {
  if (env[name] === undefined || env[name] === '') return fallback;
  const value = Number(env[name]);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export function loadConfig(env = process.env) {
  const home = path.resolve(env.CLAUDE_BRIDGE_HOME || path.join(os.homedir(), '.claude-bridge'));
  return {
    home,
    database: path.join(home, 'bridge.db'),
    projectsDir: path.join(home, 'projects'),
    inboxDir: path.join(home, 'inbox'),
    processedDir: path.join(home, 'processed'),
    failedDir: path.join(home, 'failed'),
    transcriptsDir: path.resolve(
      env.CLAUDE_BRIDGE_TRANSCRIPTS || path.join(os.homedir(), '.claude', 'projects'),
    ),
    port: integer(env, 'CLAUDE_BRIDGE_PORT', 3333, 1, 65535),
    backfillDays: integer(env, 'CLAUDE_BRIDGE_BACKFILL_DAYS', 7, 0, 3650),
  };
}
