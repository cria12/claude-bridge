import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Activity, Chat, Listing, Opened, Project } from '../types'
import { translator } from './strings'
import type { Translate } from './strings'

const PANE = 'bridge-projects'
const BASE = 'http://127.0.0.1:3333'
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/
const REFRESH_MS = 30_000
const IDLE: Activity = { busy: null, error: null }
const CLOSED: Opened = { slug: null, status: 'loading', chats: [] }

const listing = atom(
  { plugin: 'bridge-projects', key: 'listing' } as const,
  { status: 'loading', projects: [] },
  { shape: 'listing-1' },
)
const activity = atom({ plugin: 'bridge-projects', key: 'activity' } as const, IDLE, { shape: 'activity-1' })
const opened = atom({ plugin: 'bridge-projects', key: 'opened' } as const, CLOSED, { shape: 'opened-1' })
const loaded = atom({ plugin: 'bridge-projects', key: 'loaded' } as const, [], { shape: 'loaded-2' })
const filter = atom({ plugin: 'bridge-projects', key: 'filter' } as const, '')
const showTemporary = atom({ plugin: 'bridge-projects', key: 'showTemporary' } as const, false)

/** Text in the language the person set, or else the computer's. */
async function textFor($: EngineInterface, language: string) {
  if (language !== 'auto') return translator(language)
  return translator((await $.env.get('LC_ALL')) || (await $.env.get('LC_MESSAGES')) || (await $.env.get('LANG')) || 'en')
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Scratch folders the app makes for sessions without a project. */
const isTemporary = ({ rootPath }: Project) =>
  rootPath !== null && (rootPath.includes('/scratch-workspaces/') || rootPath.startsWith('/tmp/'))

const keyOf = (slug: string, chat: Chat | null) => (chat === null ? slug : `${slug}/${chat.id}`)
const nameOf = (t: Translate, chat: Chat) => chat.title?.trim() || t('untitled')
const two = (value: number) => String(value).padStart(2, '0')

function dayOf(time: number) {
  const day = new Date(time)
  return `${two(day.getDate())}/${two(day.getMonth() + 1)}`
}

function describeChat(t: Translate, { source, messageCount, updatedAt }: Chat) {
  const time = new Date(updatedAt)
  const from = source === 'chat' ? 'Chat' : 'Code'
  return `${from} · ${messageCount === 1 ? t('oneMessage') : t('messages', { n: messageCount })} · ${dayOf(updatedAt)} ${two(time.getHours())}:${two(time.getMinutes())}`
}

function describe(t: Translate, { title, chatCount, codeCount, updatedAt }: Project) {
  const counts = [chatCount > 0 && t('fromChat', { n: chatCount }), codeCount > 0 && t('fromCode', { n: codeCount })].filter(Boolean)
  return [title, counts.join(' + ') || t('empty'), dayOf(updatedAt)]
    .filter(Boolean)
    .join(' · ')
}

/** Fills the open project's chats. An answer that arrives after the person moved on is dropped. */
async function readChats($: EngineInterface, slug: string) {
  let fresh: Pick<Opened, 'status' | 'chats'> | null = null
  try {
    const response = await $.http.fetch(`${BASE}/api/projects/${slug}/chats`, { timeoutMs: 4000 })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    fresh = { status: 'ready', chats: (JSON.parse(response.text) as { chats: Chat[] }).chats }
  } catch {
    // Chats already on screen stay there.
  }
  await update($, opened, (now): Opened => {
    if (now.slug !== slug) return now
    if (fresh !== null) return { slug, ...fresh }
    return now.status === 'ready' ? now : { ...now, status: 'failed' }
  })
}

async function openProject($: EngineInterface, slug: string) {
  await update($, activity, now => ({ ...now, error: null }))
  await update($, filter, () => '')
  await update($, opened, () => ({ ...CLOSED, slug }))
  await readChats($, slug)
}

async function closeProject($: EngineInterface) {
  await update($, activity, now => ({ ...now, error: null }))
  await update($, opened, () => CLOSED)
}

async function refresh($: EngineInterface) {
  const before = await read($, listing)
  let after: Listing
  try {
    const response = await $.http.fetch(`${BASE}/api/projects`, { timeoutMs: 4000 })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const { projects } = JSON.parse(response.text) as { projects: Project[] }
    after = { status: 'ready', projects: projects.filter(project => SLUG.test(project.slug)) }
  } catch {
    after = { ...before, status: 'offline' }
  }
  if (JSON.stringify(after) !== JSON.stringify(before)) await update($, listing, () => after)
  const { slug } = await read($, opened)
  if (slug !== null && after.status === 'ready') await readChats($, slug)
  // A write that lands while the pane is first being drawn does not redraw it.
  $.ui.invalidate('ui.render')
}

/** Runs one action at a time, so a double click cannot add the same history twice. */
async function run($: EngineInterface, name: string, action: () => Promise<void>) {
  let isMine = false
  await update($, activity, now => {
    isMine = now.busy === null
    return isMine ? { busy: name, error: null } : now
  })
  if (!isMine) return
  try {
    await action()
    await update($, activity, () => IDLE)
  } catch (error) {
    await update($, activity, () => ({ busy: null, error: reason(error) }))
  }
}

/** Loads one chat, or the project's recent history when `chat` is null. */
const load = ($: EngineInterface, t: Translate, slug: string, chat: Chat | null) =>
  run($, keyOf(slug, chat), async () => {
    const label = chat === null ? slug : nameOf(t, chat)
    const query = chat === null ? '' : `?chat=${encodeURIComponent(chat.id)}`
    const response = await $.http.fetch(`${BASE}/api/context/${slug}${query}`, { timeoutMs: 8000 })
    if (!response.ok) throw new Error(t('loadFailed', { name: label, status: response.status }))
    const what = chat === null ? `the recent history of project "${slug}"` : `one chat of project "${slug}"`
    const text =
      `The person used the claude-bridge pane to bring ${what} into this session. ` +
      `Use it as background for their next requests.\n\n${response.text}`
    const added = await $.session.append({ message: { type: 'user', content: [{ type: 'text', text }] } })
    if ('deny' in added && added.deny) throw new Error(t('denied', { reason: added.deny }))
    await update($, loaded, list => [
      ...list.filter(one => one.key !== keyOf(slug, chat)),
      { key: keyOf(slug, chat), label },
    ])
    $.ui.toast(t('ready', { name: label }))
  })

/** `$1` is the folder the person set; without one, the folder the README installs to. */
const START = 'exec "${1:-$HOME/claude-bridge}/bin/start-bridge.sh"'

const start = ($: EngineInterface, t: Translate, folder: string) =>
  run($, 'start', async () => {
    const { exitCode, stderr } = await $.process.run(['sh', '-c', START, 'sh', folder], { timeoutMs: 20_000 })
    if (exitCode !== 0) throw new Error(stderr.trim().slice(0, 300) || t('startFailed'))
    await refresh($)
  })

const open = async ($: EngineInterface, t: Translate) => {
  await $.ui.open({ id: PANE, title: t('projects') })
  await refresh($)
}

export const register: Register = (on, options) => {
  const folder = String(options.folder ?? '')
  const language = String(options.language ?? 'auto')

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    // An action cut short by a reload would otherwise stay busy forever.
    await update($, activity, () => IDLE)
    void refresh($)
    $.clock.every(REFRESH_MS, () => refresh($))
    // Last, because it throws when another command holds a name. The button still works then.
    const t = await textFor($, language)
    await $.command.register({ name: 'bridge', aliases: ['projetos'], description: t('command') })
    return started
  })

  on('command.run', { command: 'bridge' }, async $ => {
    const t = await textFor($, language)
    await open($, t)
    return { text: t('paneOpened') }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const t = await textFor($, language)
    const done = await read($, loaded)
    return (
      <Box gap="sm" alignItems="center">
        <Button key="open" label={t('projects')} onPress={() => open($, t)} />
        {done.length > 0 && (
          <Text dimColor wrap="truncate-end">
            {t('inSession', { names: done.map(one => one.label).join(', ') })}
          </Text>
        )}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Text } = $.ui.resolve(e)
    const t = await textFor($, language)
    const { status, projects } = await read($, listing)
    const { busy, error } = await read($, activity)
    const done = (await read($, loaded)).map(one => one.key)
    const project = await read($, opened)
    const query = plain((await read($, filter)).trim())
    const isAll = await read($, showTemporary)
    const root = await $.session.root()

    const notices = (
      <Box flexDirection="column" gap="sm">
        {status === 'offline' && (
          <Box justifyContent="space-between" alignItems="center" gap="sm">
            <Text color="warning">{t('stopped')}</Text>
            <Button
              key="start"
              label={busy === 'start' ? t('starting') : t('start')}
              variant="primary"
              onPress={() => start($, t, folder)}
            />
          </Box>
        )}
        {error !== null && <Text color="error">{error}</Text>}
      </Box>
    )
    const loadLabel = (key: string, label: 'load' | 'loadProject') =>
      busy === key ? t('loading') : done.includes(key) ? t(`${label}Again`) : t(label)

    if (project.slug !== null) {
      const { slug } = project
      // Loading the session that is already open would only repeat it.
      const current = `session:${await $.session.id()}`
      const chats = project.chats.filter(chat => chat.id !== current)
      return (
        <Box flexDirection="column" gap="md">
          <Box justifyContent="space-between" alignItems="center" gap="sm">
            <Button key="back" label={t('back')} onPress={() => closeProject($)} />
            <Button
              key="load-project"
              label={loadLabel(slug, 'loadProject')}
              dimColor
              onPress={() => load($, t, slug, null)}
            />
          </Box>
          <Text bold wrap="truncate-end">
            {slug}
          </Text>
          {notices}
          {project.status === 'loading' && <Text dimColor>{t('loadingChats')}</Text>}
          {project.status === 'failed' && status !== 'offline' && (
            <Box justifyContent="space-between" alignItems="center" gap="sm">
              <Text color="error">{t('chatsFailed')}</Text>
              <Button key="retry" label={t('retry')} onPress={() => openProject($, slug)} />
            </Box>
          )}
          {project.status === 'ready' && chats.length === 0 && (
            <Text dimColor>{t('noOtherChats')}</Text>
          )}
          {chats.map(chat => (
            <Box key={`chat-${chat.id}`} justifyContent="space-between" alignItems="center" gap="sm">
              <Box flexDirection="column" flexShrink={1}>
                <Text bold wrap="truncate-end">
                  {nameOf(t, chat)}
                </Text>
                <Text dimColor size="caption" wrap="truncate-end">
                  {describeChat(t, chat)}
                </Text>
              </Box>
              <Button
                key={`load-${chat.id}`}
                label={loadLabel(keyOf(slug, chat), 'load')}
                onPress={() => load($, t, slug, chat)}
              />
            </Box>
          ))}
        </Box>
      )
    }

    const temporary = projects.filter(isTemporary).length
    const matches = projects.filter(
      project =>
        (isAll || query !== '' || project.rootPath === root || !isTemporary(project)) &&
        plain(`${project.slug} ${project.title ?? ''}`).includes(query),
    )
    const shown = [
      ...matches.filter(project => project.rootPath === root),
      ...matches.filter(project => project.rootPath !== root),
    ]

    return (
      <Box flexDirection="column" gap="md">
        <Box justifyContent="space-between" alignItems="center" gap="sm">
          <Text dimColor>{t('choose')}</Text>
          <Button key="refresh" label={t('refresh')} dimColor onPress={() => refresh($)} />
        </Box>
        {notices}
        {projects.length > 0 && (
          <Input
            key="filter"
            placeholder={t('search')}
            submitLabel={t('searchAction')}
            onInput={value => void update($, filter, () => value)}
            onSubmit={value => void update($, filter, () => value)}
          />
        )}
        {status === 'loading' && <Text dimColor>{t('loadingProjects')}</Text>}
        {status === 'ready' && shown.length === 0 && (
          <Text dimColor>{query === '' ? t('noProjects') : t('noMatch')}</Text>
        )}
        {shown.map(project => (
          <Box key={`row-${project.slug}`} justifyContent="space-between" alignItems="center" gap="sm">
            <Box flexDirection="column" flexShrink={1}>
              <Text bold wrap="truncate-end">
                {project.slug}
                {project.rootPath === root ? ` (${t('thisFolder')})` : ''}
              </Text>
              <Text dimColor size="caption" wrap="truncate-end">
                {describe(t, project)}
              </Text>
            </Box>
            <Button
              key={`open-${project.slug}`}
              label={t('seeChats')}
              onPress={() => openProject($, project.slug)}
            />
          </Box>
        ))}
        {temporary > 0 && query === '' && (
          <Button
            key="temporary"
            label={isAll ? t('hideTemporary') : t('showTemporary', { n: temporary })}
            dimColor
            onPress={() => update($, showTemporary, value => !value)}
          />
        )}
      </Box>
    )
  })
}
