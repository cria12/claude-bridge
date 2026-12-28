import { createHash } from 'node:crypto';
import path from 'node:path';

const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Slugs become directory names and URL segments, so dots and slashes are never valid. */
export function isValidSlug(value) {
  return typeof value === 'string' && SLUG.test(value);
}

/** Best-effort conversion of a human name to a valid slug; '' when nothing usable is left. */
export function slugify(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[-_]+/, '')
    .slice(0, 64)
    .replace(/-+$/, '');
}

/** Claude Code worktrees belong to the repository that contains them. */
export function projectRoot(cwd) {
  const normalized = path.resolve(cwd);
  const marker = normalized.indexOf('/.claude/worktrees/');
  return marker > 0 ? normalized.slice(0, marker) : normalized;
}

export function slugForRoot(root) {
  return slugify(path.basename(root)) || 'root';
}

/** Deterministic alternative for a second folder with the same name. */
export function disambiguate(slug, root) {
  const suffix = createHash('sha256').update(root).digest('hex').slice(0, 8);
  return `${slug.slice(0, 55)}-${suffix}`;
}
