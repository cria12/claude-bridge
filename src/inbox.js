import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseChat } from './chat.js';
import { slugify } from './slug.js';

export const MAX_FILE_BYTES = 1024 * 1024;
const EXTENSIONS = new Set(['.md', '.txt', '.json']);

/** Imports files from inbox/<project>/, then moves them to processed/ or failed/. */
export class Inbox {
  #config;
  #store;
  #onChange;
  #log;
  #pending = new Map();

  constructor({ config, store, onChange, log }) {
    this.#config = config;
    this.#store = store;
    this.#onChange = onChange;
    this.#log = log;
  }

  async scan() {
    const found = new Map();
    for (const entry of await fs.readdir(this.#config.inboxDir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const target = path.join(this.#config.inboxDir, entry.name);
      if (entry.isDirectory()) {
        for (const child of await fs.readdir(target, { withFileTypes: true })) {
          if (!child.name.startsWith('.') && !child.isDirectory()) found.set(path.join(target, child.name), entry.name);
        }
      } else {
        found.set(target, null);
      }
    }
    for (const [file, folder] of found) {
      try {
        const stat = await fs.lstat(file);
        // Wait until a file is unchanged between two scans, so half-written files are not read.
        const signature = `${stat.ino}:${stat.size}:${stat.mtimeMs}`;
        if (this.#pending.get(file) !== signature) {
          this.#pending.set(file, signature);
          continue;
        }
        await this.#import(file, folder);
      } catch (error) {
        if (error.code !== 'ENOENT') this.#log('inbox.failed', { file: path.basename(file), error: error.message });
      }
    }
    for (const file of this.#pending.keys()) if (!found.has(file)) this.#pending.delete(file);
  }

  async #import(file, folder) {
    let result;
    try {
      const chat = parseChat(await this.#read(file, folder));
      result = { ...this.#store.addChat(chat), project: chat.project };
    } catch (error) {
      if (!(error instanceof TypeError) && error.code !== 'ELOOP') throw error;
      this.#log('inbox.rejected', { file: path.basename(file), error: error.message });
      await this.#move(file, this.#config.failedDir);
      return;
    }
    await this.#move(file, this.#config.processedDir);
    if (result.created) this.#onChange([result.project]);
  }

  async #read(file, folder) {
    const extension = path.extname(file).toLowerCase();
    if (!EXTENSIONS.has(extension)) throw new TypeError('Only .md, .txt and .json files are supported');
    // O_NOFOLLOW: a link placed here must not pull another file of the user's into the store.
    const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    let text;
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) throw new TypeError('Not a regular file');
      if (stat.size > MAX_FILE_BYTES) throw new TypeError('File is larger than 1 MB');
      text = await handle.readFile('utf8');
    } finally {
      await handle.close();
    }
    if (extension !== '.json') {
      if (!folder) throw new TypeError('Put text files in a folder named after the project');
      return { project: slugify(folder), title: path.basename(file, path.extname(file)).slice(0, 200), content: text };
    }
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new TypeError('Invalid JSON');
    }
    if (folder && data && typeof data === 'object') return { ...data, project: slugify(folder) };
    return data;
  }

  async #move(file, directory) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    await fs.rename(file, path.join(directory, `${stamp}-${path.basename(file).slice(-150)}`));
    this.#pending.delete(file);
  }
}
