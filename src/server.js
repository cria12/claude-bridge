import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseChat } from './chat.js';
import { HOST } from './config.js';
import { readExport } from './export.js';
import { isValidSlug } from './slug.js';

const MAX_BODY = 1024 * 1024;
const MAX_EXPORT = 4 * 1024 ** 3;
const UNSORTED = 'claude-chat';
const MAX_STREAMS = 32;
const HEARTBEAT_MS = 20_000;
const PUBLIC = new URL('../public/', import.meta.url);
const PAGES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};
const HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * There is no login, so these checks are what keeps websites out: Host defeats DNS
 * rebinding, and Origin / Sec-Fetch-Site reject requests made by other pages.
 */
function checkCaller(request, port, isApi) {
  const hosts = [`${HOST}:${port}`, `localhost:${port}`];
  if (!hosts.includes(request.headers.host)) throw new HttpError(403, 'Unexpected Host header');
  if (!isApi) return;
  const { origin, 'sec-fetch-site': site } = request.headers;
  if (origin !== undefined && !hosts.some((host) => origin === `http://${host}`)) {
    throw new HttpError(403, 'Cross-origin requests are not allowed');
  }
  if (site !== undefined && site !== 'same-origin' && site !== 'none') {
    throw new HttpError(403, 'Cross-site requests are not allowed');
  }
}

async function readJson(request) {
  if (!/^application\/json\s*(;|$)/i.test(request.headers['content-type'] ?? '')) {
    throw new HttpError(415, 'Content-Type must be application/json');
  }
  const chunks = [];
  let size = 0;
  // Keep the socket open on early exit so the client receives the error.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Body is larger than 1 MB');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

export function createServer({ home, store, contexts, changes, onChange, log }) {
  const streams = new Set();
  const broadcast = (slugs) => {
    for (const stream of streams) stream.write(`event: change\ndata: ${JSON.stringify({ projects: slugs })}\n\n`);
  };
  changes.on('change', broadcast);
  const heartbeat = setInterval(() => {
    for (const stream of streams) stream.write(': keep-alive\n\n');
  }, HEARTBEAT_MS).unref();

  const send = (response, status, type, body) => {
    response.writeHead(status, { ...HEADERS, 'Content-Type': type, 'Content-Length': Buffer.byteLength(body) });
    response.end(body);
  };
  const json = (response, status, data) => send(response, status, 'application/json; charset=utf-8', JSON.stringify(data));

  const requireProject = (slug) => {
    if (!isValidSlug(slug)) throw new HttpError(400, 'Invalid project name');
    if (!store.project(slug)) throw new HttpError(404, `Unknown project: ${slug}`);
    return slug;
  };

  let importing = false;
  /** Conversations arrive without their claude.ai project, so new ones wait in UNSORTED to be moved. */
  async function importExport(request) {
    if (!/^application\/(x-)?zip(-compressed)?$/i.test(request.headers['content-type'] ?? '')) {
      throw new HttpError(415, 'Choose the .zip file from claude.ai');
    }
    if (importing) throw new HttpError(409, 'Another import is running');
    importing = true;
    const file = path.join(home, `import-${randomUUID()}.zip`);
    const changed = new Set();
    try {
      let size = 0;
      await pipeline(request, async function* limit(chunks) {
        for await (const chunk of chunks) {
          size += chunk.length;
          if (size > MAX_EXPORT) throw new HttpError(413, 'The export is larger than 4 GB');
          yield chunk;
        }
      }, createWriteStream(file, { mode: 0o600 }));
      let conversations = 0;
      let messages = 0;
      for await (const conversation of readExport(file)) {
        const { added, project } = store.addConversation({ project: UNSORTED, ...conversation });
        conversations += 1;
        messages += added;
        if (added) changed.add(project);
      }
      return { conversations, messages, project: UNSORTED };
    } catch (error) {
      throw error instanceof TypeError ? new HttpError(400, error.message) : error;
    } finally {
      importing = false;
      // What was read before a failure is kept, and importing again completes it.
      if (changed.size) onChange([...changed]);
      await rm(file, { force: true });
    }
  }

  function openStream(response) {
    if (streams.size >= MAX_STREAMS) throw new HttpError(503, 'Too many open dashboards');
    response.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8' });
    response.write('retry: 2000\n\n');
    streams.add(response);
    response.on('close', () => streams.delete(response));
  }

  async function route(request, response) {
    const url = new URL(request.url, `http://${HOST}`);
    const isApi = url.pathname.startsWith('/api/');
    checkCaller(request, server.address().port, isApi);

    if (request.method === 'POST' && url.pathname === '/api/chat-sync') {
      const data = await readJson(request);
      let chat;
      try {
        chat = parseChat(data);
      } catch (error) {
        throw new HttpError(400, error.message);
      }
      const { created } = store.addChat(chat);
      if (created) onChange([chat.project]);
      return json(response, created ? 201 : 200, { project: chat.project, created });
    }
    if (request.method === 'POST' && url.pathname === '/api/import') {
      return json(response, 200, await importExport(request));
    }
    if (request.method === 'POST' && url.pathname === '/api/move-conversation') {
      const { conversation, project } = (await readJson(request)) ?? {};
      if (typeof conversation !== 'string' || !isValidSlug(project)) throw new HttpError(400, 'Invalid conversation or project name');
      const changed = store.moveConversation(conversation, project);
      if (!changed) throw new HttpError(404, 'Unknown conversation');
      onChange(changed);
      return json(response, 200, { conversation, project });
    }
    if (request.method !== 'GET') throw new HttpError(405, 'Method not allowed');

    if (Object.hasOwn(PAGES, url.pathname)) {
      const [file, type] = PAGES[url.pathname];
      return send(response, 200, type, await readFile(new URL(file, PUBLIC), 'utf8'));
    }
    if (url.pathname === '/api/health') return json(response, 200, { name: 'claude-bridge', pid: process.pid });
    if (url.pathname === '/api/events') return openStream(response);
    if (url.pathname === '/api/projects') return json(response, 200, { projects: store.projects() });

    const context = /^\/api\/context\/([^/]+)$/.exec(url.pathname);
    if (context) {
      const slug = requireProject(context[1]);
      const chatId = url.searchParams.get('chat');
      const text = chatId === null ? await contexts.forSession(slug) : contexts.chatForSession(slug, chatId);
      if (text === null) throw new HttpError(404, 'Unknown chat');
      return send(response, 200, 'text/markdown; charset=utf-8', text);
    }
    const chats = /^\/api\/projects\/([^/]+)\/chats$/.exec(url.pathname);
    if (chats) {
      const slug = requireProject(chats[1]);
      return json(response, 200, { slug, chats: store.chats(slug) });
    }
    const project = /^\/api\/projects\/([^/]+)$/.exec(url.pathname);
    if (project) {
      const slug = requireProject(project[1]);
      return json(response, 200, {
        slug,
        chat: store.messages(slug, { source: 'chat', sessionId: url.searchParams.get('conversation'), limit: 100 }),
        conversations: store.sessions(slug, 'chat'),
        sessions: store.sessions(slug),
        code: store.messages(slug, { source: 'code', sessionId: url.searchParams.get('session'), limit: 100 }),
      });
    }
    throw new HttpError(404, 'Not found');
  }

  const server = http.createServer({ requestTimeout: 300_000, headersTimeout: 10_000 }, (request, response) => {
    route(request, response).catch((error) => {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) log('request.failed', { method: request.method, error: error.message });
      if (response.headersSent) return response.destroy();
      if (!request.complete) response.setHeader('Connection', 'close');
      return json(response, status, { error: status === 500 ? 'Internal error' : error.message });
    });
  });
  server.on('close', () => {
    clearInterval(heartbeat);
    changes.off('change', broadcast);
  });
  return server;
}
