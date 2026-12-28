const NEWLINE = 0x0a;
const QUOTE = 0x22;
const BACKSLASH = 0x5c;
const LETTER_U = 0x75;

export const MAX_TEXT_CHARS = 16_000;

export const LIMITS = {
  chunk: 256 * 1024,
  // Lines up to this size are parsed as they are.
  direct: 256 * 1024,
  // Longest string kept in larger lines. Six bytes per character (\uXXXX) is the worst
  // case, so any string cut here is also longer than MAX_TEXT_CHARS and gets marked.
  string: MAX_TEXT_CHARS * 6 + 1024,
  // Largest result after cutting strings; beyond this the line is skipped.
  compact: 4 * 1024 * 1024,
};

/**
 * Copies one JSON document while cutting long string values, using memory bounded by
 * `compactLimit` no matter how long the input is. Embedded images are the usual cause
 * of multi-megabyte lines, and the user's text often comes after them.
 */
export class StringElider {
  #out;
  #length = 0;
  #stringLimit;
  #compactLimit;
  #inString = false;
  #dropping = false;
  #stringBytes = 0;
  // 0: between characters, -1: just after a backslash, n: hex digits left in \uXXXX.
  #escape = 0;
  overflow = false;

  constructor(stringLimit, compactLimit) {
    this.#stringLimit = stringLimit;
    this.#compactLimit = compactLimit;
    this.#out = Buffer.allocUnsafe(Math.min(64 * 1024, compactLimit));
  }

  #emit(byte) {
    if (this.#length === this.#out.length) {
      if (this.#length >= this.#compactLimit) {
        this.overflow = true;
        this.#out = Buffer.alloc(0);
        this.#length = 0;
        return;
      }
      const larger = Buffer.allocUnsafe(Math.min(this.#out.length * 2, this.#compactLimit));
      this.#out.copy(larger);
      this.#out = larger;
    }
    this.#out[this.#length++] = byte;
  }

  push(bytes) {
    for (let i = 0; i < bytes.length && !this.overflow; i++) {
      const byte = bytes[i];
      if (!this.#inString) {
        if (byte === QUOTE) {
          this.#inString = true;
          this.#dropping = false;
          this.#stringBytes = 0;
        }
        this.#emit(byte);
        continue;
      }
      if (this.#escape === 0) {
        if (byte === QUOTE) {
          this.#inString = false;
          this.#emit(byte);
          continue;
        }
        // Only cut between whole characters: never inside an escape or a UTF-8 sequence.
        if (this.#stringBytes >= this.#stringLimit && (byte & 0xc0) !== 0x80) this.#dropping = true;
        if (byte === BACKSLASH) this.#escape = -1;
      } else if (this.#escape === -1) {
        this.#escape = byte === LETTER_U ? 4 : 0;
      } else {
        this.#escape--;
      }
      this.#stringBytes++;
      if (!this.#dropping) this.#emit(byte);
    }
  }

  toString() {
    return this.#out.toString('utf8', 0, this.#length);
  }
}

/**
 * Yields `{ text, end }` for each complete line in [position, size). `end` is the byte
 * offset after the newline. `text` is null when the line cannot be reduced to a safe size.
 * An unfinished last line is not yielded, so the next call reads it again from its start.
 */
export async function* readLines(handle, position, size, limits = LIMITS) {
  const buffer = Buffer.allocUnsafe(limits.chunk);
  let parts = [];
  let held = 0;
  let elider = null;

  const add = (piece) => {
    if (!elider && held + piece.length > limits.direct) {
      elider = new StringElider(limits.string, limits.compact);
      for (const part of parts) elider.push(part);
      parts = [];
    }
    if (elider) {
      elider.push(piece);
    } else if (piece.length) {
      parts.push(Buffer.from(piece)); // `buffer` is reused by the next read
      held += piece.length;
    }
  };
  const finish = () => {
    const text = elider ? (elider.overflow ? null : elider.toString()) : Buffer.concat(parts, held).toString();
    parts = [];
    held = 0;
    elider = null;
    return text;
  };

  while (position < size) {
    const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, size - position), position);
    if (bytesRead === 0) return;
    const chunk = buffer.subarray(0, bytesRead);
    let start = 0;
    for (let newline = chunk.indexOf(NEWLINE); newline >= 0; newline = chunk.indexOf(NEWLINE, start)) {
      add(chunk.subarray(start, newline));
      start = newline + 1;
      yield { text: finish(), end: position + start };
    }
    add(chunk.subarray(start));
    position += bytesRead;
  }
}

// Text Claude Code adds to a user's message. An unclosed block runs to the end.
const INJECTED = /<(system-reminder|artifact-view-context)>[\s\S]*?(?:<\/\1>|$)/g;
// Slash commands, shell mode and background notices are not conversation.
const NOT_CONVERSATION = /^\s*<(?:command-name|command-message|local-command-[a-z]+|bash-[a-z]+|task-notification)\b/;
const HIDDEN_FLAGS = ['isSidechain', 'isMeta', 'isCompactSummary', 'isVisibleInTranscriptOnly', 'isApiErrorMessage'];

function messageText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n\n');
}

/**
 * Converts a transcript line into an event, or null when it is not conversation.
 * The format is internal to Claude Code and may change, so anything unexpected is ignored.
 */
export function parseLine(line) {
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    return null; // a damaged line must not stop the ones after it
  }
  if (!entry || typeof entry !== 'object' || typeof entry.sessionId !== 'string') return null;

  const title = entry.type === 'custom-title' ? entry.customTitle : entry.type === 'ai-title' ? entry.aiTitle : null;
  if (typeof title === 'string' && title.trim()) {
    return { kind: 'title', sessionId: entry.sessionId, title: title.trim().slice(0, 200) };
  }

  if (entry.type !== 'user' && entry.type !== 'assistant') return null;
  if (typeof entry.uuid !== 'string' || typeof entry.cwd !== 'string') return null;
  if (HIDDEN_FLAGS.some((flag) => entry[flag])) return null;
  if (typeof entry.origin?.kind === 'string' && entry.origin.kind !== 'human') return null;

  const at = Date.parse(entry.timestamp);
  if (!Number.isFinite(at)) return null;

  let text = messageText(entry.message?.content);
  if (entry.type === 'user') text = text.replace(INJECTED, '');
  text = text.trim();
  if (!text || (entry.type === 'user' && NOT_CONVERSATION.test(text))) return null;
  if (text.length > MAX_TEXT_CHARS) text = `${text.slice(0, MAX_TEXT_CHARS)}\n…[truncated]`;

  return {
    kind: 'message',
    id: entry.uuid,
    sessionId: entry.sessionId,
    cwd: entry.cwd,
    branch: typeof entry.gitBranch === 'string' && entry.gitBranch ? entry.gitBranch : null,
    role: entry.type,
    text,
    at,
  };
}
