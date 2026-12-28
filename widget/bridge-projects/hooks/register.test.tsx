import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'bridge-projects',
  component: 'Pane',
  requestId: 'bridge-projects',
  props: {
    title: 'Projects',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const project = (slug: string, more = {}) => ({
  slug, rootPath: null, title: null, updatedAt: 0, chatCount: 1, codeCount: 0, ...more,
})
const PROJECTS = [
  project('demo-app', { title: 'Gestão' }),
  project('here', { rootPath: '/work/here' }),
  project('scratch-1', { rootPath: '/tmp/x/scratch-1' }),
]
const CHATS = [
  { id: 'session:s1', source: 'code', title: 'Corrigir login', updatedAt: 0, messageCount: 4 },
  { id: 'entry:7', source: 'chat', title: null, updatedAt: 0, messageCount: 1 },
  { id: 'session:now', source: 'code', title: 'Esta sessão', updatedAt: 0, messageCount: 2 },
]
const answer = (status: number, text: string) => ({ value: { status, ok: status < 300, headers: {}, text } })

/** Stands for the engine beneath the mod. `server.isUp` turns claude-bridge on and off. */
function engine(on: any, env: Record<string, string> = { LANG: 'en_US.UTF-8' }) {
  const server = { isUp: true, contextStatus: 200 }
  const rows: string[] = []
  const commands: string[][] = []
  on('command.register', () => ({ value: { command: 'bridge' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  mock.clock(on)
  mock.env(on, env)
  on('session.id', () => ({ value: 'now' }))
  on('session.root', () => ({ value: '/work/here' }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('process.run', (_: unknown, e: any) => {
    commands.push([...e.argv])
    server.isUp = true
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  on('http.fetch', (_: unknown, e: any) => {
    if (!server.isUp) throw new Error('refused')
    if (e.url.endsWith('/chats')) return answer(200, JSON.stringify({ chats: CHATS }))
    return e.url.endsWith('/api/projects')
      ? answer(200, JSON.stringify({ projects: PROJECTS }))
      : answer(server.contextStatus, `context of ${e.url.split('/').pop()}`)
  })
  on('session.append', (_: unknown, e: any, next: any) => {
    rows.push(e.message.content.map((block: any) => block.text).join(''))
    return next(e)
  })
  return { server, rows, commands }
}

async function opened($: any, surface = 'desktop') {
  await $.session.start({ cwd: '/work/here', surface, isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface })
  await ui.press({ key: 'refresh' })
  return ui
}

for (const surface of ['desktop', 'terminal'] as const) {
  test(`a project shows its chats and one click loads one (${surface})`, async ($, on) => {
    const { rows } = engine(on)
    const ui = await opened($, surface)
    await ui.press({ key: 'open-demo-app' })
    expect(rows.length).toBe(0)
    expect(await ui.find({ key: 'load-session:now' })).toBe(undefined)
    expect(await ui.find({ type: 'Text', text: /Untitled/ })).toBeDefined()
    await ui.press({ key: 'load-session:s1' })
    expect(rows.length).toBe(1)
    expect(rows[0]).toContain('context of demo-app?chat=session%3As1')
    expect((await ui.find({ key: 'load-session:s1' }))?.text).toContain('again')
    expect((await ui.find({ key: 'load-entry:7' }))?.text).toBe('Load')
    await ui.press({ key: 'load-project' })
    expect(rows[1]).toContain('context of demo-app')
    await ui.press({ key: 'back' })
    expect(await ui.find({ key: 'open-here' })).toBeDefined()
    await ui.unmount()
  })
}

test('scratch sessions are hidden until asked for', async ($, on) => {
  engine(on)
  const ui = await opened($)
  expect(await ui.find({ key: 'open-here' })).toBeDefined()
  expect(await ui.find({ key: 'open-scratch-1' })).toBe(undefined)
  await ui.press({ key: 'temporary' })
  expect(await ui.find({ key: 'open-scratch-1' })).toBeDefined()
  await ui.unmount()
})

test('search ignores accents and looks at titles', async ($, on) => {
  engine(on)
  const ui = await opened($)
  await ui.input({ key: 'filter', text: 'gestao' })
  expect(await ui.find({ key: 'open-demo-app' })).toBeDefined()
  expect(await ui.find({ key: 'open-here' })).toBe(undefined)
  await ui.unmount()
})

test('a failed load says so and adds nothing', async ($, on) => {
  const { server, rows } = engine(on)
  const ui = await opened($)
  server.contextStatus = 404
  await ui.press({ key: 'open-demo-app' })
  await ui.press({ key: 'load-entry:7' })
  expect(rows.length).toBe(0)
  expect(await ui.find({ type: 'Text', text: /HTTP 404/ })).toBeDefined()
  await ui.unmount()
})

test('claude-bridge can be started from the pane', async ($, on) => {
  const { server, commands } = engine(on)
  server.isUp = false
  const ui = await opened($)
  await ui.press({ key: 'start' })
  expect(commands[0]?.[2]).toContain('/bin/start-bridge.sh')
  expect(await ui.find({ key: 'open-demo-app' })).toBeDefined()
  expect(await ui.find({ key: 'start' })).toBe(undefined)
  await ui.unmount()
})

const refreshLabel = async (ui: any) => (await ui.find({ key: 'refresh' }))?.text

for (const [env, label] of [
  [{ LANG: 'pt_PT.UTF-8' }, 'Atualizar'],
  [{ LANG: 'pt_PT.UTF-8', LC_ALL: 'de_DE.UTF-8' }, 'Aktualisieren'],
  [{ LANG: 'zh_CN.UTF-8' }, '刷新'],
  [{ LANG: 'C.UTF-8' }, 'Refresh'],
  [{ LANG: 'ru_RU.UTF-8' }, 'Refresh'],
  [{}, 'Refresh'],
] as const) {
  test(`the pane follows the computer's language: ${JSON.stringify(env)}`, async ($, on) => {
    engine(on, env)
    const ui = await opened($)
    expect(await refreshLabel(ui)).toBe(label)
    await ui.unmount()
  })
}

test('the language option wins over the computer', { options: { language: 'fr' } }, async ($, on) => {
  engine(on)
  const ui = await opened($)
  expect(await refreshLabel(ui)).toBe('Actualiser')
  await ui.unmount()
})

test('the command opens the pane', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/work/here', surface: 'desktop', isInteractive: true })
  expect((await $.command.run({ command: 'bridge' })).text).toBe('Projects panel opened.')
})
