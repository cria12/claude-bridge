export type Project = {
  slug: string
  rootPath: string | null
  title: string | null
  updatedAt: number
  chatCount: number
  codeCount: number
}

export type Listing = {
  status: 'loading' | 'ready' | 'offline'
  projects: Project[]
}

export type Chat = {
  id: string
  source: 'chat' | 'code'
  title: string | null
  updatedAt: number
  messageCount: number
}

/** The project whose chats the pane shows; null while it shows the project list. */
export type Opened = {
  slug: string | null
  status: 'loading' | 'ready' | 'failed'
  chats: Chat[]
}

/** What this session already received. The key is the project, or the project and the chat. */
export type Loaded = {
  key: string
  label: string
}

/** The action under way, and what the last attempt ended in. */
export type Activity = {
  busy: string | null
  error: string | null
}

declare module 'claude-code' {
  interface PluginState {
    'bridge-projects': {
      listing: Shaped<Listing>
      activity: Shaped<Activity>
      opened: Shaped<Opened>
      loaded: Shaped<Loaded[]>
      filter: string
      showTemporary: boolean
    }
  }
}
