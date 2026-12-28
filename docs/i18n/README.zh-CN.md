<p align="center"><img src="../images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><a href="../../README.md">English</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a> · <a href="README.it.md">Italiano</a> · <a href="README.ja.md">日本語</a> · <b>简体中文</b></p>

# claude-bridge

让你与 Claude 的所有对话共享同一份记忆。无需复制粘贴，就能把 Claude Code 会话带入 Claude Chat 或 Cowork，也能把 Claude 对话带入 Claude Code。

所有内容都保存在你的电脑上。无需账号，无需云服务器，也没有 npm 依赖。

## 功能

- **Claude Code 中的项目按钮：** 选择项目和对话，Claude 就知道之前做了什么。
- **Claude Chat 和 Cowork 中的小组件：** 浏览 Claude Code 会话，把需要的加入当前对话。
- **实时面板：** 左边是 Chat，右边是 Claude Code，随工作进度更新。
- **完整的聊天记录：** 导入 claude.ai 的官方导出文件，查看每一段对话。
- **`/ctx` 命令：** 用键盘加载项目的上下文。
- **注重隐私：** 服务器只在你的电脑上响应，常见格式的凭据在保存前会被隐去。

## 界面预览

### 面板

![面板](../images/dashboard.png)

### Claude Chat 和 Cowork 中的小组件

![Claude Chat 和 Cowork 中的小组件](../images/chat-widget-chats.png)

### Claude Code 中的项目面板（示意图）

![Claude Code 中的项目面板（示意图）](../images/code-pane.png)

> 图片使用虚构数据。小组件的按钮目前是葡萄牙语，下面的步骤附有翻译。

## 工作原理

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["你的电脑"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## 环境要求

- Linux（已测试）。macOS 或许可用，但尚未测试。
- [Node.js](https://nodejs.org) 22.13 或更高版本，以及 `git`、`curl` 和 `unzip`
- [Claude Code](https://code.claude.com/docs)（已用 2.1.358 测试）；使用 Chat 和 Cowork 小组件还需要 Claude 桌面应用

## 安装

1. 获取代码：

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. 启动服务器：

   ```bash
   bin/start-bridge.sh
   ```

3. 为 Claude Code 添加项目按钮和 `/ctx` 命令：

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. 连接 Claude Chat 和 Cowork，然后完全退出 Claude 应用并重新打开：

   ```bash
   bin/install-chat-widget.sh
   ```

5. 可选：每次登录时自动启动（Linux 桌面）：

   ```bash
   bin/install-autostart.sh
   ```

6. 在 <http://127.0.0.1:3333> 打开面板。

## 在 Claude Code 中使用

1. 打开新会话，点击输入框上方的 **Projetos**（项目），或输入 `/projetos`。
2. 在某个项目上点击 **Ver chats**（查看对话）。
3. 在某个对话上点击 **Carregar**（加载）。**Carregar projeto** 则加载整个项目的近期记录。
4. 发送下一条消息，Claude 会连同该对话一起阅读。

用键盘时，请输入项目名称：

```text
/ctx my-project
```

## 在 Claude Chat 和 Cowork 中使用

1. 在 Claude 桌面应用中打开一个对话，输入：

   ```text
   显示我的 Claude Code 对话
   ```

2. 如果应用询问，请允许使用 `claude-bridge` 工具。
3. 在项目上点击 **Ver chats**（查看对话），再在对话上点击 **Juntar**（加入）。点击 **Retirar** 可移除。
4. 发送下一条消息，Claude 会连同该对话一起阅读。

> 小组件只属于你提出请求的那个对话，因此在每个新对话中都需要重新请求。

<details>
<summary>项目列表</summary>

![](../images/chat-widget-projects.png)

</details>

## 导入 claude.ai 历史记录

1. 在 claude.ai 打开 **设置 → 隐私 → 导出数据**，然后等待邮件。
2. 在面板中点击 **Import chat history** 并选择 `.zip` 文件。
3. 新对话会进入 `claude-chat` 项目。选择一个对话，用 **Move to** 把它移到合适的项目。

再次导入较新的导出文件时，只会添加新内容。

## 命令

| 命令 | 作用 |
|---|---|
| `bin/start-bridge.sh` | 启动服务器 |
| `bin/start-bridge.sh stop` | 停止服务器 |
| `bin/start-bridge.sh status` | 查看是否正在运行 |
| `npm test` | 运行测试 |

设置、文件、HTTP API 和卸载步骤请见[参考文档](../reference.md)（英文）。

## 问题与解决

**Chat 中没有出现小组件**<br>
请完全退出应用（而不只是关闭窗口），重新打开后在对话中提出请求。它不会出现在空白的主屏幕上。

**面板提示服务器已停止**<br>
点击 **Iniciar**（启动）或运行 `bin/start-bridge.sh`。

**找不到较早的会话**<br>
默认只读取最近 7 天。请参阅参考文档中的 `CLAUDE_BRIDGE_BACKFILL_DAYS`。

## 隐私

对话以未加密形式保存在 `~/.claude-bridge` 中，电脑上的任何程序都可以通过本地端口读取。加载的对话会作为该会话的一部分发送给 Claude。在共用电脑上使用前，请先阅读 [SECURITY.md](../../SECURITY.md)。

## 参与贡献

欢迎提出想法、修复问题和改进翻译：请见 [CONTRIBUTING.md](../../CONTRIBUTING.md)。

## 许可证

[MIT](../../LICENSE)

非官方项目，与 Anthropic 无隶属关系，也未获其认可。Claude 是 Anthropic 的商标。
