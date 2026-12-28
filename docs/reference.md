# Reference

## Settings

Set these as environment variables before `bin/start-bridge.sh`.

| Variable | Default | Purpose |
|---|---|---|
| `CLAUDE_BRIDGE_PORT` | `3333` | Port of the local server. `/ctx` and the widgets always use 3333. |
| `CLAUDE_BRIDGE_HOME` | `~/.claude-bridge` | Where everything is stored |
| `CLAUDE_BRIDGE_TRANSCRIPTS` | `~/.claude/projects` | Where Claude Code writes its sessions |
| `CLAUDE_BRIDGE_BACKFILL_DAYS` | `7` | How many days of older sessions to read |

If you did not clone into `~/claude-bridge`, set the `folder` option of the `bridge-projects` plugin, so its start button finds the server.

## Language

The widgets come in English, Portuguese, Spanish, French, German, Italian, Japanese and Simplified Chinese. Any other language gets English. The dashboard is in English.

- **Chat and Cowork widget:** follows the language of the Claude app.
- **Claude Code panel:** follows your computer's language (`LC_ALL`, `LC_MESSAGES`, `LANG`). To pick one yourself, set the `language` option of the `bridge-projects` plugin, for example to `fr`.

`/bridge` opens the panel. `/projetos` does the same.

## Files in `~/.claude-bridge`

| Path | Purpose |
|---|---|
| `bridge.db` | SQLite store |
| `projects/<project>/context.md` | Shared context. Text outside the generated block is yours and is kept. |
| `inbox/`, `processed/`, `failed/` | Files to import, and where they go afterwards |
| `bridge.log` | Operations and errors, never message text |

## Other ways to add context

- **Dashboard:** open **Add a note** and paste the text.
- **Inbox:** put a `.md`, `.txt` or `.json` file (1 MB at most) in `~/.claude-bridge/inbox/<project>/`.
- **HTTP:**

  ```bash
  curl -X POST http://127.0.0.1:3333/api/chat-sync \
    -H 'Content-Type: application/json' \
    -d '{"project": "my-app", "title": "Decision", "content": "We use SQLite."}'
  ```

## HTTP API

| Request | Answer |
|---|---|
| `GET /api/health` | Name and process id |
| `GET /api/projects` | All projects |
| `GET /api/projects/<project>/chats` | Chats of one project |
| `GET /api/context/<project>` | Context as Markdown; add `?chat=<id>` for one chat |
| `POST /api/chat-sync` | Adds a note |
| `POST /api/import` | Imports the claude.ai export (`application/zip`) |
| `POST /api/move-conversation` | Moves an imported conversation to a project |

## What is stored

Your messages and Claude's replies. Thinking, tool output and subagents are left out. A project is named after the folder where the session started. Each load is about 32 KB at most; a longer chat keeps its newest messages.

## About the claude.ai import

The export format has no official specification that we know of. The importer follows public descriptions of it and has been tested with sample files, not yet with a real export. If yours is refused, open an issue with the error message, never with the file.

## Uninstall

```bash
cd ~/claude-bridge
bin/install-chat-widget.sh remove
bin/install-autostart.sh remove
claude plugin uninstall bridge-projects@claude-bridge
rm ~/.claude/commands/ctx.md
bin/start-bridge.sh stop
```

Your stored chats stay in `~/.claude-bridge`. Delete that folder too if you no longer want them.
