// Reads the official claude.ai data export: a .zip whose conversations.json holds one
// array with every conversation. It can be hundreds of MB, so it is never held whole.
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const MAX_CONVERSATION_BYTES = 64 * 1024 * 1024;
const [QUOTE, BACKSLASH, OPEN, CLOSE] = [...'"\\{}'].map((char) => char.charCodeAt(0));

/** Yields each top-level object of a JSON array as a string, or null for one that is too large. */
export async function* splitObjects(chunks, maxBytes = MAX_CONVERSATION_BYTES) {
  let parts = [];
  let size = 0;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for await (const chunk of chunks) {
    let start = depth > 0 ? 0 : -1;
    const keep = (end) => {
      size += end - start;
      if (size <= maxBytes) parts.push(chunk.subarray(start, end));
      else parts = [];
    };
    // Every byte compared here is ASCII, which never occurs inside a multi-byte UTF-8 character.
    for (let i = 0; i < chunk.length; i++) {
      const byte = chunk[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (byte === BACKSLASH) escaped = true;
        else if (byte === QUOTE) inString = false;
      } else if (byte === QUOTE) {
        inString = true;
      } else if (byte === OPEN) {
        if (depth++ === 0) start = i;
      } else if (byte === CLOSE && depth > 0 && --depth === 0) {
        keep(i + 1);
        yield size <= maxBytes ? Buffer.concat(parts).toString() : null;
        parts = [];
        size = 0;
        start = -1;
      }
    }
    if (start >= 0) keep(chunk.length);
  }
  if (depth > 0) throw new TypeError('The export is incomplete. Download it again.');
}

function textOf(message) {
  const blocks = Array.isArray(message.content) ? message.content : [];
  const text = blocks
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n\n');
  return (text || (typeof message.text === 'string' ? message.text : '')).trim();
}

/** Turns one exported conversation into what the store takes; null when it has no messages to keep. */
export function parseConversation(data) {
  if (!data || typeof data.uuid !== 'string' || !data.uuid || !Array.isArray(data.chat_messages)) return null;
  const createdAt = Date.parse(data.created_at) || 0;
  const messages = [];
  for (const message of data.chat_messages) {
    const role = { human: 'user', assistant: 'assistant' }[message?.sender];
    if (!role || typeof message.uuid !== 'string') continue;
    const text = textOf(message);
    if (text) messages.push({ id: message.uuid, role, text, at: Date.parse(message.created_at) || createdAt });
  }
  if (messages.length === 0) return null;
  const name = typeof data.name === 'string' ? data.name.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return { id: data.uuid, title: name || messages[0].text.replace(/\s+/g, ' ').slice(0, 80), messages };
}

/** Yields the conversations in an export .zip. Throws TypeError with a message safe to show. */
export async function* readExport(file) {
  const unzip = spawn('unzip', ['-p', file, '*conversations.json'], { stdio: ['ignore', 'pipe', 'ignore'] });
  const ended = once(unzip, 'close');
  ended.catch(() => {}); // reported below, once the output has been read
  try {
    let found = 0;
    for await (const text of splitObjects(unzip.stdout)) {
      found += 1;
      if (text === null) continue;
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new TypeError('The conversations in this export could not be read.');
      }
      const conversation = parseConversation(data);
      if (conversation) yield conversation;
    }
    const [code] = await ended;
    if (code !== 0 || found === 0) throw new TypeError('This is not a claude.ai export: no conversations.json was found in it.');
  } catch (error) {
    if (error.code === 'ENOENT') throw new TypeError('The "unzip" program is needed to read the export.');
    throw error;
  } finally {
    unzip.kill();
  }
}
