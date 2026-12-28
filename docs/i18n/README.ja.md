<p align="center"><img src="../images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><a href="../../README.md">English</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a> · <a href="README.it.md">Italiano</a> · <b>日本語</b> · <a href="README.zh-CN.md">简体中文</a></p>

# claude-bridge

Claude とのすべての会話で、ひとつの記憶を共有します。Claude Code のセッションを Claude Chat や Cowork へ、Claude のチャットを Claude Code へ、コピー＆ペーストなしで持ち込めます。

すべてお使いのコンピューターに保存されます。アカウントもクラウドサーバーも npm の依存パッケージも不要です。

## 機能

- **Claude Code のプロジェクトボタン：** プロジェクトとチャットを選ぶだけで、そこで行った作業が Claude に伝わります。
- **Claude Chat と Cowork のウィジェット：** Claude Code のセッションを一覧し、必要なものを会話に追加できます。
- **リアルタイムのダッシュボード：** 左に Chat、右に Claude Code。作業に合わせて更新されます。
- **完全なチャット履歴：** claude.ai の公式エクスポートを取り込み、すべての会話を読めます。
- **`/ctx` コマンド：** キーボードからプロジェクトのコンテキストを読み込めます。
- **プライバシー重視：** サーバーは自分のコンピューター内でのみ応答し、一般的な形式の認証情報は保存前に伏せ字にします。

## 画面

### ダッシュボード

![ダッシュボード](../images/dashboard.png)

### Claude Chat と Cowork のウィジェット

![Claude Chat と Cowork のウィジェット](../images/chat-widget-chats.png)

### Claude Code のプロジェクトパネル（イラスト）

![Claude Code のプロジェクトパネル（イラスト）](../images/code-pane.png)

> 画像のデータは架空のものです。ウィジェットのボタンは現在ポルトガル語のため、以下の手順に訳を添えています。

## 仕組み

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["お使いのコンピューター"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## 必要なもの

- Linux（動作確認済み）。macOS でも動く可能性がありますが、未確認です。
- [Node.js](https://nodejs.org) 22.13 以降、および `git`、`curl`、`unzip`
- [Claude Code](https://code.claude.com/docs)（2.1.358 で確認）。Chat と Cowork のウィジェットには Claude デスクトップアプリも必要です

## インストール

1. コードを取得します：

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. サーバーを起動します：

   ```bash
   bin/start-bridge.sh
   ```

3. Claude Code にプロジェクトボタンと `/ctx` コマンドを追加します：

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. Claude Chat と Cowork に接続し、Claude アプリを完全に終了してから開き直します：

   ```bash
   bin/install-chat-widget.sh
   ```

5. 任意：ログイン時に自動で起動します（Linux デスクトップ）：

   ```bash
   bin/install-autostart.sh
   ```

6. <http://127.0.0.1:3333> でダッシュボードを開きます。

## Claude Code での使い方

1. 新しいセッションを開き、メッセージ欄の上の **Projetos**（プロジェクト）を押すか、`/projetos` と入力します。
2. プロジェクトの **Ver chats**（チャットを見る）を押します。
3. チャットの **Carregar**（読み込む）を押します。**Carregar projeto** はプロジェクト全体の最近の履歴を読み込みます。
4. 次のメッセージを送ると、Claude がチャットを一緒に読みます。

キーボードからは、プロジェクト名を指定します：

```text
/ctx my-project
```

## Claude Chat と Cowork での使い方

1. Claude デスクトップアプリで会話を開き、次のように書きます：

   ```text
   Claude Code のチャットを表示して
   ```

2. アプリに確認されたら、`claude-bridge` ツールを許可します。
3. プロジェクトの **Ver chats**（チャットを見る）を押し、チャットの **Juntar**（追加）を押します。**Retirar** で取り消せます。
4. 次のメッセージを送ると、Claude がチャットを一緒に読みます。

> ウィジェットは表示を頼んだ会話だけのものです。新しいチャットでは、もう一度頼んでください。

<details>
<summary>プロジェクト一覧</summary>

![](../images/chat-widget-projects.png)

</details>

## claude.ai の履歴を取り込む

1. claude.ai で **設定 → プライバシー → データをエクスポート** を開き、メールを待ちます。
2. ダッシュボードで **Import chat history** を押し、`.zip` ファイルを選びます。
3. 新しい会話は `claude-chat` プロジェクトに入ります。会話を選び、**Move to** で適切なプロジェクトに移します。

新しいエクスポートを取り込むと、増えた分だけが追加されます。

## コマンド

| コマンド | 動作 |
|---|---|
| `bin/start-bridge.sh` | サーバーを起動 |
| `bin/start-bridge.sh stop` | 停止 |
| `bin/start-bridge.sh status` | 動作中か確認 |
| `npm test` | テストを実行 |

設定、ファイル、HTTP API、アンインストールの手順は[リファレンス](../reference.md)（英語）にあります。

## 困ったときは

**Chat にウィジェットが表示されない**<br>
ウィンドウだけでなくアプリを完全に終了し、開き直してから会話の中で頼んでください。空のホーム画面には表示されません。

**パネルにサーバー停止と表示される**<br>
**Iniciar**（起動）を押すか、`bin/start-bridge.sh` を実行します。

**古いセッションが見つからない**<br>
初期設定では直近 7 日分だけを読み込みます。リファレンスの `CLAUDE_BRIDGE_BACKFILL_DAYS` をご覧ください。

## プライバシー

チャットは `~/.claude-bridge` に暗号化せずに保存され、同じコンピューター上のプログラムはローカルポート経由で読み取れます。読み込んだチャットは、その会話の一部として Claude に送信されます。共用のコンピューターで使う前に [SECURITY.md](../../SECURITY.md) をお読みください。

## 貢献

アイデア、修正、翻訳の改善を歓迎します。[CONTRIBUTING.md](../../CONTRIBUTING.md) をご覧ください。

## ライセンス

[MIT](../../LICENSE)

非公式プロジェクトであり、Anthropic との提携や承認はありません。Claude は Anthropic の商標です。
