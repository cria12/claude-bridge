import { createHash } from 'node:crypto';
import { chmodSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { redact } from './redact.js';
import { disambiguate, isValidSlug, projectRoot, slugForRoot } from './slug.js';

const SCHEMA_VERSION = 2;
const SCHEMA = `
  CREATE TABLE projects (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    root_path TEXT UNIQUE,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    title TEXT,
    branch TEXT,
    last_at INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'code' CHECK (source IN ('chat', 'code'))
  );
  CREATE INDEX sessions_by_project ON sessions(project_id, last_at DESC);
  CREATE TABLE messages (
    id INTEGER PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    source TEXT NOT NULL CHECK (source IN ('chat', 'code')),
    external_id TEXT NOT NULL,
    session_id TEXT REFERENCES sessions(id),
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'note')),
    title TEXT,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE (source, external_id)
  );
  CREATE INDEX messages_by_project ON messages(project_id, source, created_at DESC, id DESC);
  CREATE INDEX messages_by_session ON messages(session_id, created_at DESC, id DESC);
  CREATE TABLE files (
    path TEXT PRIMARY KEY,
    inode INTEGER NOT NULL,
    position INTEGER NOT NULL
  );
`;

export class Store {
  #db;
  #statements = new Map();

  constructor(file) {
    this.#db = new DatabaseSync(file);
    this.#db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
    const { user_version: version } = this.#db.prepare('PRAGMA user_version').get();
    if (version > SCHEMA_VERSION) {
      this.#db.close();
      throw new Error(`Database schema ${version} is newer than this claude-bridge supports`);
    }
    if (version === 0) {
      this.#transaction(() => this.#db.exec(`${SCHEMA} PRAGMA user_version = ${SCHEMA_VERSION};`));
    }
    if (version === 1) {
      this.#transaction(() => this.#db.exec(`
        ALTER TABLE sessions ADD COLUMN source TEXT NOT NULL DEFAULT 'code' CHECK (source IN ('chat', 'code'));
        PRAGMA user_version = ${SCHEMA_VERSION};`));
    }
    for (const suffix of ['', '-wal', '-shm']) {
      if (existsSync(file + suffix)) chmodSync(file + suffix, 0o600);
    }
  }

  close() {
    this.#statements.clear();
    this.#db.close();
  }

  #sql(text) {
    let statement = this.#statements.get(text);
    if (!statement) this.#statements.set(text, (statement = this.#db.prepare(text)));
    return statement;
  }

  #transaction(work) {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.#db.exec('COMMIT');
      return result;
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  #ensureSlug(slug, now) {
    if (!isValidSlug(slug)) throw new TypeError('Invalid project name');
    this.#sql('INSERT INTO projects (slug, updated_at) VALUES (?, ?) ON CONFLICT DO NOTHING').run(slug, now);
    return this.project(slug);
  }

  #projectForCwd(cwd, now) {
    const root = projectRoot(cwd);
    const known = this.#sql('SELECT * FROM projects WHERE root_path = ?').get(root);
    if (known) return known;
    const base = slugForRoot(root);
    // A project first created from chat has no folder yet, so the matching folder adopts it.
    const existing = this.project(base);
    const slug = existing?.root_path ? disambiguate(base, root) : base;
    const project = this.#ensureSlug(slug, now);
    this.#sql('UPDATE projects SET root_path = ? WHERE id = ?').run(root, project.id);
    return project;
  }

  #insertMessage(row) {
    const { changes } = this.#sql(`
      INSERT INTO messages (project_id, source, external_id, session_id, role, title, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
      .run(row.projectId, row.source, row.externalId, row.sessionId, row.role, row.title, row.content, row.at);
    if (changes) {
      this.#sql('UPDATE projects SET updated_at = max(updated_at, ?) WHERE id = ?').run(row.at, row.projectId);
    }
    return Number(changes) > 0;
  }

  /** Idempotent: sending the same content to the same project twice stores it once. */
  addChat({ project: slug, title = null, content, at = Date.now() }) {
    return this.#transaction(() => {
      const project = this.#ensureSlug(slug, at);
      const externalId = createHash('sha256').update(JSON.stringify([slug, title, content])).digest('hex');
      const created = this.#insertMessage({
        projectId: project.id, source: 'chat', externalId, sessionId: null, role: 'note',
        title: title && redact(title), content: redact(content), at,
      });
      return { created };
    });
  }

  /**
   * Stores a claude.ai conversation and returns how many messages were new. One that is
   * already here stays in its project, which the person may have changed.
   */
  addConversation({ project: slug, id, title, messages }) {
    return this.#transaction(() => {
      const lastAt = messages.reduce((latest, message) => Math.max(latest, message.at), 0);
      const known = this.#sql("SELECT project_id FROM sessions WHERE id = ? AND source = 'chat'").get(id);
      const projectId = known?.project_id ?? this.#ensureSlug(slug, lastAt).id;
      this.#sql(`
        INSERT INTO sessions (id, project_id, title, last_at, source) VALUES (?, ?, ?, ?, 'chat')
        ON CONFLICT (id) DO UPDATE SET title = excluded.title, last_at = max(last_at, excluded.last_at)`)
        .run(id, projectId, redact(title), lastAt);
      let added = 0;
      for (const message of messages) {
        added += this.#insertMessage({
          projectId, source: 'chat', externalId: message.id, sessionId: id, role: message.role,
          title: null, content: redact(message.text), at: message.at,
        });
      }
      return { added, project: this.#sql('SELECT slug FROM projects WHERE id = ?').get(projectId).slug };
    });
  }

  /** Moves a claude.ai conversation to a project. Returns the slugs that changed, or null when it is unknown. */
  moveConversation(id, slug) {
    return this.#transaction(() => {
      const session = this.#sql(`
        SELECT s.last_at, p.slug FROM sessions s JOIN projects p ON p.id = s.project_id
        WHERE s.id = ? AND s.source = 'chat'`).get(id);
      if (!session) return null;
      const target = this.#ensureSlug(slug, session.last_at);
      this.#sql('UPDATE sessions SET project_id = ? WHERE id = ?').run(target.id, id);
      this.#sql('UPDATE messages SET project_id = ? WHERE session_id = ?').run(target.id, id);
      this.#sql('UPDATE projects SET updated_at = max(updated_at, ?) WHERE id = ?').run(session.last_at, target.id);
      return [session.slug, slug];
    });
  }

  /**
   * Stores transcript events and the file position in one transaction, so a crash
   * can neither lose nor repeat them. Returns the slugs that changed.
   */
  ingest(events, file) {
    return this.#transaction(() => {
      const touched = new Set();
      for (const event of events) {
        const slug = event.kind === 'title' ? this.#applyTitle(event) : this.#applyMessage(event);
        if (slug) touched.add(slug);
      }
      this.#sql(`
        INSERT INTO files (path, inode, position) VALUES (?, ?, ?)
        ON CONFLICT (path) DO UPDATE SET inode = excluded.inode, position = excluded.position`)
        .run(file.path, file.inode, file.position);
      return [...touched];
    });
  }

  #applyTitle({ sessionId, title }) {
    const session = this.#sql(`
      SELECT s.title, p.slug FROM sessions s JOIN projects p ON p.id = s.project_id WHERE s.id = ?`).get(sessionId);
    const clean = redact(title);
    if (!session || session.title === clean) return null;
    this.#sql('UPDATE sessions SET title = ? WHERE id = ?').run(clean, sessionId);
    return session.slug;
  }

  #applyMessage(event) {
    let session = this.#sql('SELECT * FROM sessions WHERE id = ?').get(event.sessionId);
    if (!session) {
      const project = this.#projectForCwd(event.cwd, event.at);
      this.#sql('INSERT INTO sessions (id, project_id, last_at) VALUES (?, ?, ?)')
        .run(event.sessionId, project.id, event.at);
      session = { project_id: project.id };
    }
    const content = redact(event.text);
    const fallbackTitle = event.role === 'user' ? content.replace(/\s+/g, ' ').trim().slice(0, 80) : null;
    this.#sql(`
      UPDATE sessions SET last_at = max(last_at, ?), branch = coalesce(?, branch), title = coalesce(title, ?)
      WHERE id = ?`).run(event.at, event.branch, fallbackTitle, event.sessionId);
    const created = this.#insertMessage({
      projectId: session.project_id, source: 'code', externalId: event.id, sessionId: event.sessionId,
      role: event.role, title: null, content, at: event.at,
    });
    if (!created) return null;
    return this.#sql('SELECT slug FROM projects WHERE id = ?').get(session.project_id).slug;
  }

  filePosition(path) {
    return this.#sql('SELECT inode, position FROM files WHERE path = ?').get(path) ?? null;
  }

  project(slug) {
    return this.#sql('SELECT * FROM projects WHERE slug = ?').get(slug) ?? null;
  }

  projects() {
    return this.#sql(`
      SELECT p.slug, p.root_path AS rootPath, p.updated_at AS updatedAt,
        (SELECT m.title FROM messages m WHERE m.project_id = p.id AND m.source = 'chat' AND m.title IS NOT NULL
          ORDER BY m.created_at DESC, m.id DESC LIMIT 1) AS title,
        (SELECT count(*) FROM messages m WHERE m.project_id = p.id AND m.source = 'chat') AS chatCount,
        (SELECT count(*) FROM messages m WHERE m.project_id = p.id AND m.source = 'code') AS codeCount
      FROM projects p ORDER BY p.updated_at DESC, p.slug`).all();
  }

  sessions(slug, source = 'code', limit = source === 'chat' ? 1000 : 50) {
    return this.#sql(`
      SELECT s.id, s.title, s.branch, s.last_at AS lastAt,
        (SELECT count(*) FROM messages m WHERE m.session_id = s.id) AS messageCount
      FROM sessions s JOIN projects p ON p.id = s.project_id
      WHERE p.slug = ? AND s.source = ? ORDER BY s.last_at DESC LIMIT ?`).all(slug, source, limit);
  }

  /** Everything that can be loaded on its own: Claude Code sessions, claude.ai conversations and single entries, newest first. */
  chats(slug, limit = 300) {
    return this.#sql(`
      SELECT CASE s.source WHEN 'chat' THEN 'conversation:' ELSE 'session:' END || s.id AS id, s.source, s.title, s.last_at AS updatedAt,
        (SELECT count(*) FROM messages m WHERE m.session_id = s.id) AS messageCount
      FROM sessions s JOIN projects p ON p.id = s.project_id WHERE p.slug = ?
      UNION ALL
      SELECT 'entry:' || m.id, 'chat', coalesce(m.title, substr(m.content, 1, 80)), m.created_at, 1
      FROM messages m JOIN projects p ON p.id = m.project_id WHERE p.slug = ? AND m.source = 'chat' AND m.session_id IS NULL
      ORDER BY updatedAt DESC, id LIMIT ?`).all(slug, slug, limit);
  }

  /** The messages of one item from chats(), newest first; empty when the project has no such item. */
  chatMessages(slug, chatId, { limit = 500, maxChars }) {
    const [, sessionId, conversationId, entryId] = /^(?:session:(.+)|conversation:(.+)|entry:(\d{1,15}))$/.exec(chatId) ?? [];
    if (sessionId) return this.messages(slug, { source: 'code', sessionId, limit, maxChars });
    if (conversationId) return this.messages(slug, { source: 'chat', sessionId: conversationId, limit, maxChars });
    if (entryId) return this.messages(slug, { source: 'chat', messageId: Number(entryId), limit: 1, maxChars });
    return [];
  }

  /** Newest first. Content is cut in SQL so large entries never reach the caller whole. */
  messages(slug, { source, sessionId = null, messageId = null, limit = 100, maxChars = 16_000 }) {
    return this.#sql(`
      SELECT m.id, m.source, m.role, m.title, m.session_id AS sessionId, s.title AS sessionTitle,
        m.created_at AS createdAt, substr(m.content, 1, ?) AS content, length(m.content) > ? AS truncated
      FROM messages m JOIN projects p ON p.id = m.project_id LEFT JOIN sessions s ON s.id = m.session_id
      WHERE p.slug = ? AND m.source = ? AND (? IS NULL OR m.session_id = ?)
        AND (? IS NULL OR m.id = ?)
      ORDER BY m.created_at DESC, m.id DESC LIMIT ?`)
      .all(maxChars, maxChars, slug, source, sessionId, sessionId, messageId, messageId, limit)
      .map((row) => ({ ...row, truncated: Boolean(row.truncated) }));
  }
}
