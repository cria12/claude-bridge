<p align="center"><img src="../images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><a href="../../README.md">English</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <b>Deutsch</b> · <a href="README.it.md">Italiano</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a></p>

# claude-bridge

Ein gemeinsames Gedächtnis für alle deine Claude-Chats. Hol eine Claude-Code-Sitzung in Claude Chat oder Cowork und einen Claude-Chat in Claude Code, ganz ohne Kopieren und Einfügen.

Alles wird auf deinem Computer gespeichert. Kein Konto, kein Cloud-Server, keine npm-Abhängigkeiten.

## Funktionen

- **Projekte-Schaltfläche in Claude Code:** Projekt wählen, Chat wählen, und Claude weiß, was dort gemacht wurde.
- **Widget in Claude Chat und Cowork:** Sieh deine Claude-Code-Sitzungen und füge die gewünschten zur Unterhaltung hinzu.
- **Live-Dashboard:** Chat links, Claude Code rechts, laufend aktualisiert.
- **Vollständiger Verlauf:** Importiere den offiziellen claude.ai-Export und lies jede Unterhaltung.
- **Befehl `/ctx`:** Lade den Kontext eines Projekts über die Tastatur.
- **Von Grund auf privat:** Der Server antwortet nur auf deinem Computer, und gängige Formate von Zugangsdaten werden vor dem Speichern unkenntlich gemacht.

## So sieht es aus

### Dashboard

![Dashboard](../images/dashboard.png)

### Widget in Claude Chat und Cowork

![Widget in Claude Chat und Cowork](../images/chat-widget-chats.png)

### Projektbereich in Claude Code (Illustration)

![Projektbereich in Claude Code (Illustration)](../images/code-pane.png)

> Die Bilder zeigen erfundene Daten. Die Schaltflächen der Widgets sind vorerst auf Portugiesisch; die Schritte unten übersetzen sie.

## So funktioniert es

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["Dein Computer"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## Voraussetzungen

- Linux (getestet). macOS funktioniert möglicherweise, wurde aber nicht getestet.
- [Node.js](https://nodejs.org) 22.13 oder neuer sowie `git`, `curl` und `unzip`
- [Claude Code](https://code.claude.com/docs) (getestet mit 2.1.358) und für das Widget in Chat und Cowork die Claude-Desktop-App

## Installation

1. Code herunterladen:

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. Server starten:

   ```bash
   bin/start-bridge.sh
   ```

3. Projekte-Schaltfläche und Befehl `/ctx` zu Claude Code hinzufügen:

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. Claude Chat und Cowork verbinden, danach die Claude-App vollständig beenden und neu öffnen:

   ```bash
   bin/install-chat-widget.sh
   ```

5. Optional: bei jeder Anmeldung starten (Linux-Desktops):

   ```bash
   bin/install-autostart.sh
   ```

6. Dashboard unter <http://127.0.0.1:3333> öffnen.

## Verwendung in Claude Code

1. Öffne eine neue Sitzung und klicke über dem Nachrichtenfeld auf **Projetos** (Projekte) oder tippe `/projetos`.
2. Klicke bei einem Projekt auf **Ver chats** (Chats ansehen).
3. Klicke bei einem Chat auf **Carregar** (Laden). **Carregar projeto** lädt stattdessen den jüngsten Verlauf des Projekts.
4. Sende deine nächste Nachricht. Claude liest den Chat zusammen mit ihr.

Über die Tastatur mit dem Projektnamen:

```text
/ctx my-project
```

## Verwendung in Claude Chat und Cowork

1. Öffne in der Claude-Desktop-App eine Unterhaltung und schreibe:

   ```text
   zeig meine Claude-Code-Chats
   ```

2. Erlaube das Tool `claude-bridge`, falls die App fragt.
3. Klicke bei einem Projekt auf **Ver chats** (Chats ansehen) und dann bei einem Chat auf **Juntar** (Hinzufügen). **Retirar** entfernt ihn.
4. Sende deine nächste Nachricht. Claude liest den Chat zusammen mit ihr.

> Das Widget gehört zu der Unterhaltung, in der du es angefordert hast. Bitte in jedem neuen Chat erneut darum.

<details>
<summary>Projektliste</summary>

![](../images/chat-widget-projects.png)

</details>

## Deinen claude.ai-Verlauf importieren

1. Öffne auf claude.ai **Einstellungen → Datenschutz → Daten exportieren** und warte auf die E-Mail.
2. Klicke im Dashboard auf **Import chat history** und wähle die `.zip`-Datei.
3. Neue Unterhaltungen landen im Projekt `claude-chat`. Wähle eine aus und verschiebe sie mit **Move to** in das richtige Projekt.

Ein neuerer Export fügt nur hinzu, was neu ist.

## Befehle

| Befehl | Wirkung |
|---|---|
| `bin/start-bridge.sh` | Startet den Server |
| `bin/start-bridge.sh stop` | Beendet ihn |
| `bin/start-bridge.sh status` | Zeigt, ob er läuft |
| `npm test` | Führt die Tests aus |

Einstellungen, Dateien, HTTP-API und Deinstallation stehen in der [Referenz](../reference.md) (auf Englisch).

## Probleme und Lösungen

**Das Widget erscheint nicht in Chat**<br>
Beende die App vollständig, nicht nur das Fenster, öffne sie neu und frage in einer Unterhaltung danach. Auf dem leeren Startbildschirm erscheint es nie.

**Der Bereich meldet, dass der Server gestoppt ist**<br>
Klicke auf **Iniciar** (Starten) oder führe `bin/start-bridge.sh` aus.

**Eine alte Sitzung fehlt**<br>
Standardmäßig werden nur die letzten 7 Tage gelesen. Siehe `CLAUDE_BRIDGE_BACKFILL_DAYS` in der Referenz.

## Datenschutz

Chats liegen unverschlüsselt in `~/.claude-bridge`, und jedes Programm auf deinem Computer kann sie über den lokalen Port lesen. Ein geladener Chat wird als Teil der Unterhaltung an Claude gesendet. Lies [SECURITY.md](../../SECURITY.md), bevor du es auf einem gemeinsam genutzten Computer verwendest.

## Mitmachen

Ideen, Korrekturen und bessere Übersetzungen sind willkommen: siehe [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Lizenz

[MIT](../../LICENSE)

Inoffizielles Projekt, weder mit Anthropic verbunden noch von Anthropic unterstützt. Claude ist eine Marke von Anthropic.
