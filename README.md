<p align="center"><img src="docs/images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><b>English</b> · <a href="docs/i18n/README.pt-BR.md">Português</a> · <a href="docs/i18n/README.es.md">Español</a> · <a href="docs/i18n/README.fr.md">Français</a> · <a href="docs/i18n/README.de.md">Deutsch</a> · <a href="docs/i18n/README.it.md">Italiano</a> · <a href="docs/i18n/README.ja.md">日本語</a> · <a href="docs/i18n/README.zh-CN.md">简体中文</a></p>

# claude-bridge

One memory for all your Claude chats. Bring a Claude Code session into Claude Chat or Cowork, and a Claude chat into Claude Code, without copying and pasting.

Everything is stored on your computer. No account, no cloud server, no npm dependencies.

## Features

- **Projects button in Claude Code:** pick a project, pick a chat, and Claude knows what was done there.
- **Widget in Claude Chat and Cowork:** list your Claude Code sessions and add the ones you want to the conversation.
- **Live dashboard:** Chat on the left, Claude Code on the right, updated as you work.
- **Full chat history:** import the official claude.ai export and read every conversation.
- **`/ctx` command:** load a project's context from the keyboard.
- **Private by design:** the server only answers on your own computer, and common credential formats are redacted before saving.

## What it looks like

### Dashboard

![Dashboard](docs/images/dashboard.png)

### Widget in Claude Chat and Cowork

![Widget in Claude Chat and Cowork](docs/images/chat-widget-chats.png)

### Projects panel in Claude Code (illustration)

![Projects panel in Claude Code (illustration)](docs/images/code-pane.png)

> Images use invented data. The widget buttons are in Portuguese for now; the steps below translate them.

## How it works

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["Your computer"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## Requirements

- Linux (tested). macOS may work but has not been tested.
- [Node.js](https://nodejs.org) 22.13 or later, plus `git`, `curl` and `unzip`
- [Claude Code](https://code.claude.com/docs) (tested with 2.1.358) and, for the Chat and Cowork widget, the Claude desktop app

## Install

1. Get the code:

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. Start the server:

   ```bash
   bin/start-bridge.sh
   ```

3. Add the Projects button and the `/ctx` command to Claude Code:

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. Connect Claude Chat and Cowork, then quit the Claude app completely and open it again:

   ```bash
   bin/install-chat-widget.sh
   ```

5. Optional: start it every time you log in (Linux desktops):

   ```bash
   bin/install-autostart.sh
   ```

6. Open the dashboard at <http://127.0.0.1:3333>.

## Use it in Claude Code

1. Open a new session and press **Projetos** (Projects) above the message box, or type `/projetos`.
2. Press **Ver chats** (See chats) on a project.
3. Press **Carregar** (Load) on a chat. **Carregar projeto** loads the project's recent history instead.
4. Send your next message. Claude reads the chat together with it.

From the keyboard, use the project name:

```text
/ctx my-project
```

## Use it in Claude Chat and Cowork

1. In the Claude desktop app, open a chat and write:

   ```text
   show my Claude Code chats
   ```

2. Allow the `claude-bridge` tool if the app asks.
3. Press **Ver chats** (See chats) on a project, then **Juntar** (Add) on a chat. **Retirar** removes it.
4. Send your next message. Claude reads the chat together with it.

> The widget belongs to the conversation where you asked for it, so ask again in each new chat.

<details>
<summary>Projects list</summary>

![](docs/images/chat-widget-projects.png)

</details>

## Import your claude.ai history

1. On claude.ai, open **Settings → Privacy → Export data** and wait for the email.
2. In the dashboard, press **Import chat history** and choose the `.zip` file.
3. New conversations go to the `claude-chat` project. Choose one and use **Move to** to put it in the right project.

Importing a newer export adds only what is new.

## Commands

| Command | What it does |
|---|---|
| `bin/start-bridge.sh` | Start the server |
| `bin/start-bridge.sh stop` | Stop it |
| `bin/start-bridge.sh status` | Check whether it is running |
| `npm test` | Run the tests |

Settings, files, HTTP API and uninstall steps are in the [reference](docs/reference.md).

## Problems and solutions

**The widget does not appear in Chat**<br>
Quit the app completely, not just the window, open it again and ask in a conversation. It never appears on the empty home screen.

**The panel says the server is stopped**<br>
Press **Iniciar** (Start) or run `bin/start-bridge.sh`.

**An old session is missing**<br>
Only the last 7 days are read by default. See `CLAUDE_BRIDGE_BACKFILL_DAYS` in the reference.

## Privacy

Chats are stored unencrypted in `~/.claude-bridge`, and any program on your computer can read them through the local port. A chat you load is sent to Claude as part of that conversation. Read [SECURITY.md](SECURITY.md) before using it on a shared computer.

## Contributing

Ideas, fixes and translation corrections are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)

Unofficial project, not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.
