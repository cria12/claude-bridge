// All message text is untrusted. It is only ever inserted with textContent.
const $ = (id) => document.getElementById(id);
const COLLAPSE_CHARS = 700;
const REFRESH_MS = 150;

const state = { project: null, projects: [], session: '', conversation: '', request: 0, loaded: false };

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function api(path, options) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('claude-bridge is not responding. Start it with bin/start-bridge.sh.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function showError(error) {
  $('error-text').textContent = state.loaded ? `${error.message} Showing the last data received.` : error.message;
  $('error').hidden = false;
}

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function createMessage(message) {
  const article = element('article', `message ${message.role}`);
  article.dataset.key = message.id;
  const head = element('header');
  head.append(element('strong', '', { user: 'You', assistant: message.source === 'chat' ? 'Claude' : 'Claude Code', note: message.title || 'Chat / Cowork' }[message.role]));
  if (message.sessionTitle && !(message.source === 'chat' ? state.conversation : state.session)) head.append(element('span', 'session', message.sessionTitle));
  const time = element('time', '', timeFormat.format(message.createdAt));
  time.dateTime = new Date(message.createdAt).toISOString();
  head.append(time);

  const body = element('div', 'body', message.content);
  article.append(head, body);
  if (message.truncated) article.append(element('p', 'hint', 'Shortened here. The full text is stored.'));
  if (message.content.length > COLLAPSE_CHARS) {
    body.classList.add('collapsed');
    const toggle = element('button', 'toggle', 'Show more');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.addEventListener('click', () => {
      const collapsed = body.classList.toggle('collapsed');
      toggle.textContent = collapsed ? 'Show more' : 'Show less';
      toggle.setAttribute('aria-expanded', String(!collapsed));
    });
    article.append(toggle);
  }
  return article;
}

/** Keeps existing nodes in place so live updates do not reset scroll, focus or expanded text. */
function renderFeed(container, messages, emptyText) {
  container.setAttribute('aria-busy', 'false');
  const existing = new Map([...container.children].filter((node) => node.dataset.key).map((node) => [node.dataset.key, node]));
  const wanted = new Set(messages.map((message) => String(message.id)));
  for (const node of [...container.children]) if (!wanted.has(node.dataset.key)) node.remove();
  if (messages.length === 0) {
    container.append(element('p', 'empty', emptyText));
    return;
  }
  messages.forEach((message, index) => {
    const node = existing.get(String(message.id)) ?? createMessage(message);
    if (container.children[index] !== node) container.insertBefore(node, container.children[index] ?? null);
  });
}

function renderSkeleton(container) {
  container.setAttribute('aria-busy', 'true');
  container.replaceChildren(...Array.from({ length: 3 }, () => element('div', 'skeleton')));
}

function renderProjects() {
  const picker = $('project');
  const slugs = state.projects.map((project) => project.slug);
  if (state.project && !slugs.includes(state.project)) slugs.unshift(state.project);
  const options = slugs.map((slug) => new Option(slug, slug, false, slug === state.project));
  picker.replaceChildren(...(options.length ? options : [new Option('No projects yet', '')]));
  picker.disabled = options.length === 0;
  $('sync').disabled = !state.project;
  $('copy-command').disabled = !state.project;
}

function renderSessions(sessions) {
  const picker = $('session');
  const options = sessions.map((session) => {
    const branch = session.branch ? ` (${session.branch})` : '';
    return new Option(`${(session.title || session.id.slice(0, 8)).slice(0, 70)}${branch}`, session.id, false, session.id === state.session);
  });
  picker.replaceChildren(new Option('All sessions', '', false, !state.session), ...options);
  picker.disabled = sessions.length === 0;
}

function renderConversations(conversations) {
  const picker = $('conversation');
  const options = conversations.map((one) => new Option(
    `${(one.title || 'Untitled').slice(0, 70)} (${one.messageCount})`, one.id, false, one.id === state.conversation,
  ));
  picker.replaceChildren(new Option(`All conversations (${conversations.length})`, '', false, !state.conversation), ...options);
  picker.disabled = conversations.length === 0;
  $('move').hidden = !conversations.some((one) => one.id === state.conversation);
  $('move-to').replaceChildren(
    new Option('Choose a project', ''),
    ...state.projects.filter(({ slug }) => slug !== state.project).map(({ slug }) => new Option(slug, slug)),
  );
}

async function refresh() {
  const request = ++state.request;
  const isCurrent = () => request === state.request;
  try {
    const { projects } = await api('/api/projects');
    if (!isCurrent()) return;
    state.projects = projects;
    state.project ??= projects[0]?.slug ?? null;
    renderProjects();

    let data = { chat: [], conversations: [], sessions: [], code: [] };
    // A project created here exists on the server only after its first sync.
    if (projects.some((project) => project.slug === state.project)) {
      const query = new URLSearchParams();
      if (state.session) query.set('session', state.session);
      if (state.conversation) query.set('conversation', state.conversation);
      data = await api(`/api/projects/${state.project}?${query}`);
      if (!isCurrent()) return;
    }
    renderSessions(data.sessions);
    // Rebuilding the lists would close one the person is choosing from.
    if (document.activeElement !== $('move-to')) renderConversations(data.conversations);
    renderFeed($('chat'), data.chat, 'No chats here yet. Import your claude.ai history above, or add a note.');
    renderFeed($('code'), data.code, 'No Claude Code messages in the last few days. Start a session in this project and it appears here.');
    state.loaded = true;
    $('error').hidden = true;
  } catch (error) {
    if (!isCurrent()) return;
    if (!state.loaded) for (const id of ['chat', 'code']) $(id).replaceChildren();
    showError(error);
  }
}

function show(project, { session = '', conversation = '' } = {}) {
  state.project = project;
  state.session = session;
  state.conversation = conversation;
  state.loaded = false;
  history.replaceState(null, '', `#${project}`);
  renderSkeleton($('chat'));
  renderSkeleton($('code'));
  refresh();
}

let timer = null;
function scheduleRefresh() {
  timer ??= setTimeout(() => {
    timer = null;
    refresh();
  }, REFRESH_MS);
}

function connect() {
  const status = $('connection');
  const set = (name, text) => {
    status.dataset.state = name;
    status.textContent = text;
  };
  const events = new EventSource('/api/events');
  events.addEventListener('open', () => {
    set('live', 'Live');
    scheduleRefresh(); // catch up on anything missed while disconnected
  });
  events.addEventListener('change', scheduleRefresh);
  events.addEventListener('error', () => {
    set('offline', 'Reconnecting');
    if (events.readyState === EventSource.CLOSED) setTimeout(connect, 3000);
  });
}

function toggleNewForm(open) {
  $('new-form').hidden = !open;
  $('new-project').setAttribute('aria-expanded', String(open));
  if (open) $('new-name').focus();
}

$('project').addEventListener('change', (event) => show(event.target.value));
$('session').addEventListener('change', (event) => show(state.project, { session: event.target.value, conversation: state.conversation }));
$('conversation').addEventListener('change', (event) => show(state.project, { session: state.session, conversation: event.target.value }));
$('retry').addEventListener('click', refresh);
$('new-project').addEventListener('click', () => toggleNewForm($('new-form').hidden));
$('new-form').addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  toggleNewForm(false);
  $('new-project').focus();
});
$('new-name').addEventListener('input', (event) => event.target.setCustomValidity(''));
$('new-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('new-name');
  const name = input.value.trim().toLowerCase().replace(/\s+/g, '-');
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(name)) {
    input.setCustomValidity('Use letters without accents, digits, - or _');
    input.reportValidity();
    return;
  }
  input.value = '';
  toggleNewForm(false);
  show(name);
  document.querySelector('.note').open = true;
  $('content').focus();
});

function importStatus(text, failed = false) {
  $('import-status').className = failed ? 'failed' : '';
  $('import-status').textContent = text;
}

$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  $('import').disabled = true;
  importStatus('Importing… Large exports can take a minute.');
  try {
    const { conversations, messages, project } = await api('/api/import', {
      method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file,
    });
    importStatus(messages ? `${conversations} conversations read, ${messages} new messages. New conversations are in ${project}.` : 'Everything in this export was already here.');
    if (messages) show(project);
  } catch (error) {
    importStatus(`Not imported: ${error.message}`, true);
  } finally {
    $('import').disabled = false;
  }
});

$('move-to').addEventListener('change', async (event) => {
  const project = event.target.value;
  if (!project) return;
  const { conversation } = state;
  event.target.blur();
  try {
    await api('/api/move-conversation', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conversation, project }),
    });
    importStatus(`Moved to ${project}.`);
    show(state.project);
  } catch (error) {
    importStatus(`Not moved: ${error.message}`, true);
  }
});

$('copy-command').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(`/ctx ${state.project}`);
    button.textContent = 'Copied';
  } catch {
    button.textContent = `/ctx ${state.project}`; // clipboard blocked: show it instead
  }
  setTimeout(() => { button.textContent = 'Copy /ctx command'; }, 2500);
});

$('composer').addEventListener('submit', async (event) => {
  event.preventDefault();
  const status = $('composer-status');
  const button = $('sync');
  const project = state.project;
  button.disabled = true;
  status.className = '';
  status.textContent = 'Syncing…';
  try {
    const { created } = await api('/api/chat-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project, title: $('title').value, content: $('content').value }),
    });
    status.textContent = created ? `Synced to ${project}` : 'Already synced earlier';
    $('composer').reset();
    scheduleRefresh();
  } catch (error) {
    status.className = 'failed';
    status.textContent = `Not synced: ${error.message}`; // the text stays in the form
  } finally {
    button.disabled = !state.project;
  }
});

const fromHash = location.hash.slice(1);
if (/^[a-z0-9][a-z0-9_-]{0,63}$/.test(fromHash)) state.project = fromHash;
renderSkeleton($('chat'));
renderSkeleton($('code'));
refresh();
connect();
