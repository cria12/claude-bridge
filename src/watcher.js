import fs from 'node:fs/promises';
import path from 'node:path';
import { parseLine, readLines } from './transcript.js';

const DAY = 86_400_000;
const BATCH_EVENTS = 200;
const BATCH_BYTES = 8 * 1024 * 1024;

/**
 * Follows Claude Code transcripts by polling file sizes. Polling a few hundred files is
 * cheap and, unlike recursive fs.watch, behaves the same on every platform.
 */
export class TranscriptWatcher {
  #store;
  #dir;
  #backfillDays;
  #onChange;
  #log;
  #stopped = false;
  #seen = new Map();

  constructor({ store, dir, backfillDays, onChange, log }) {
    this.#store = store;
    this.#dir = dir;
    this.#backfillDays = backfillDays;
    this.#onChange = onChange;
    this.#log = log;
  }

  stop() {
    this.#stopped = true;
  }

  /** Transcripts live at <dir>/<encoded folder>/<session>.jsonl; subagents are nested deeper. */
  async #files() {
    const files = [];
    const folders = await fs.readdir(this.#dir, { withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT') return []; // Claude Code has not run yet
      throw error;
    });
    for (const folder of folders.filter((entry) => entry.isDirectory())) {
      const parent = path.join(this.#dir, folder.name);
      const entries = await fs.readdir(parent, { withFileTypes: true }).catch((error) => {
        if (error.code === 'ENOENT') return []; // removed since the listing
        throw error;
      });
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith('.jsonl')) files.push(path.join(parent, entry.name));
      }
    }
    return files;
  }

  /** One pass over all files. A problem with one file does not affect the others. */
  async scan() {
    const cutoff = Date.now() - this.#backfillDays * DAY;
    const files = await this.#files();
    for (const file of files) {
      if (this.#stopped) return;
      try {
        await this.#readNew(file, cutoff);
      } catch (error) {
        if (error.code !== 'ENOENT') this.#log('transcript.failed', { file: path.basename(file), error: error.message });
      }
    }
    const current = new Set(files);
    for (const file of this.#seen.keys()) if (!current.has(file)) this.#seen.delete(file);
  }

  async #readNew(file, cutoff) {
    const stat = await fs.stat(file);
    const signature = `${stat.ino}:${stat.size}:${stat.mtimeMs}`;
    if (stat.mtimeMs < cutoff || this.#seen.get(file) === signature) return;

    const saved = this.#store.filePosition(file);
    // Replaced or shortened: start over. Messages already stored are ignored by their id.
    const position = saved && saved.inode === stat.ino && saved.position <= stat.size ? saved.position : 0;

    let events = [];
    let committed = position;
    let skipped = 0;
    const commit = (end) => {
      const changed = this.#store.ingest(events, { path: file, inode: stat.ino, position: end });
      events = [];
      committed = end;
      if (changed.length) this.#onChange(changed);
    };

    const handle = await fs.open(file, 'r');
    try {
      let end = position;
      for await (const line of readLines(handle, position, stat.size)) {
        end = line.end;
        if (line.text === null) {
          skipped++;
        } else {
          const event = parseLine(line.text);
          if (event && (event.kind === 'title' || event.at >= cutoff)) events.push(event);
        }
        if (events.length >= BATCH_EVENTS || end - committed >= BATCH_BYTES) commit(end);
        if (this.#stopped) break;
      }
      if (end > committed) commit(end);
    } finally {
      await handle.close();
    }
    if (skipped) this.#log('transcript.lines_skipped', { file: path.basename(file), skipped });
    if (!this.#stopped) this.#seen.set(file, signature);
  }
}
