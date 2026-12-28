import { isValidSlug, slugify } from './slug.js';

const FIELDS = new Set(['project', 'title', 'content']);

/** Validates a chat entry from HTTP or the inbox. Throws TypeError with a message safe to show. */
export function parseChat(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('Expected a JSON object');
  const unknown = Object.keys(data).find((key) => !FIELDS.has(key));
  if (unknown !== undefined) throw new TypeError(`Unknown field: ${unknown.slice(0, 40)}`);
  if (!isValidSlug(data.project)) {
    const suggestion = typeof data.project === 'string' ? slugify(data.project) : '';
    throw new TypeError(
      `project must use lowercase letters, digits, - or _ (max 64)${suggestion ? `; try "${suggestion}"` : ''}`,
    );
  }
  if (typeof data.content !== 'string' || !data.content.trim()) throw new TypeError('content must be non-empty text');
  const title = data.title ?? null;
  if (title !== null && (typeof title !== 'string' || title.length > 200)) {
    throw new TypeError('title must be text of at most 200 characters');
  }
  return { project: data.project, title: title?.trim() || null, content: data.content.trim() };
}
