<p align="center"><img src="../images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><a href="../../README.md">English</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a> · <b>Italiano</b> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a></p>

# claude-bridge

Un'unica memoria per tutte le tue chat con Claude. Porta una sessione di Claude Code in Claude Chat o Cowork, e una chat di Claude in Claude Code, senza copia e incolla.

Tutto resta salvato sul tuo computer. Nessun account, nessun server cloud, nessuna dipendenza npm.

## Funzionalità

- **Pulsante Progetti in Claude Code:** scegli un progetto, scegli una chat, e Claude sa che cosa è stato fatto lì.
- **Widget in Claude Chat e Cowork:** guarda le tue sessioni di Claude Code e aggiungi alla conversazione quelle che vuoi.
- **Pannello in tempo reale:** Chat a sinistra, Claude Code a destra, aggiornato mentre lavori.
- **Cronologia completa:** importa l'esportazione ufficiale di claude.ai e leggi ogni conversazione.
- **Comando `/ctx`:** carica il contesto di un progetto dalla tastiera.
- **Privato per scelta:** il server risponde solo sul tuo computer, e i formati comuni di credenziali vengono oscurati prima del salvataggio.

## Come si presenta

### Pannello

![Pannello](../images/dashboard.png)

### Widget in Claude Chat e Cowork

![Widget in Claude Chat e Cowork](../images/chat-widget-chats.png)

### Riquadro Progetti in Claude Code (illustrazione)

![Riquadro Progetti in Claude Code (illustrazione)](../images/code-pane.png)

> Le immagini usano dati inventati. I pulsanti dei widget per ora sono in portoghese; i passaggi qui sotto li traducono.

## Come funziona

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["Il tuo computer"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## Requisiti

- Linux (provato). macOS potrebbe funzionare, ma non è stato provato.
- [Node.js](https://nodejs.org) 22.13 o successivo, più `git`, `curl` e `unzip`
- [Claude Code](https://code.claude.com/docs) (provato con la 2.1.358) e, per il widget di Chat e Cowork, l'app desktop di Claude

## Installazione

1. Scarica il codice:

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. Avvia il server:

   ```bash
   bin/start-bridge.sh
   ```

3. Aggiungi il pulsante Progetti e il comando `/ctx` a Claude Code:

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. Collega Claude Chat e Cowork, poi chiudi del tutto l'app Claude e riaprila:

   ```bash
   bin/install-chat-widget.sh
   ```

5. Facoltativo: avvialo a ogni accesso (desktop Linux):

   ```bash
   bin/install-autostart.sh
   ```

6. Apri il pannello su <http://127.0.0.1:3333>.

## Come usarlo in Claude Code

1. Apri una nuova sessione e premi **Projetos** (Progetti) sopra la casella del messaggio, oppure scrivi `/projetos`.
2. Premi **Ver chats** (Vedi chat) su un progetto.
3. Premi **Carregar** (Carica) su una chat. **Carregar projeto** carica invece la cronologia recente del progetto.
4. Invia il messaggio successivo. Claude legge la chat insieme a esso.

Dalla tastiera, usa il nome del progetto:

```text
/ctx my-project
```

## Come usarlo in Claude Chat e Cowork

1. Nell'app desktop di Claude, apri una conversazione e scrivi:

   ```text
   mostra le mie chat di Claude Code
   ```

2. Autorizza lo strumento `claude-bridge` se l'app lo chiede.
3. Premi **Ver chats** (Vedi chat) su un progetto e poi **Juntar** (Aggiungi) su una chat. **Retirar** la toglie.
4. Invia il messaggio successivo. Claude legge la chat insieme a esso.

> Il widget appartiene alla conversazione in cui lo hai chiesto, quindi chiedilo di nuovo in ogni nuova chat.

<details>
<summary>Elenco dei progetti</summary>

![](../images/chat-widget-projects.png)

</details>

## Importare la cronologia di claude.ai

1. Su claude.ai, apri **Impostazioni → Privacy → Esporta dati** e attendi l'email.
2. Nel pannello, premi **Import chat history** e scegli il file `.zip`.
3. Le nuove conversazioni vanno nel progetto `claude-chat`. Scegline una e usa **Move to** per spostarla nel progetto giusto.

Importare un'esportazione più recente aggiunge solo le novità.

## Comandi

| Comando | Che cosa fa |
|---|---|
| `bin/start-bridge.sh` | Avvia il server |
| `bin/start-bridge.sh stop` | Lo ferma |
| `bin/start-bridge.sh status` | Indica se è in funzione |
| `npm test` | Esegue i test |

Impostazioni, file, API HTTP e disinstallazione sono nel [riferimento](../reference.md) (in inglese).

## Problemi e soluzioni

**Il widget non appare in Chat**<br>
Chiudi del tutto l'app, non solo la finestra, riaprila e chiedilo in una conversazione. Non appare mai nella schermata iniziale vuota.

**Il riquadro dice che il server è fermo**<br>
Premi **Iniciar** (Avvia) o esegui `bin/start-bridge.sh`.

**Manca una vecchia sessione**<br>
Per impostazione predefinita si leggono solo gli ultimi 7 giorni. Vedi `CLAUDE_BRIDGE_BACKFILL_DAYS` nel riferimento.

## Privacy

Le chat sono salvate senza cifratura in `~/.claude-bridge`, e qualsiasi programma sul tuo computer può leggerle dalla porta locale. Una chat caricata viene inviata a Claude come parte di quella conversazione. Leggi [SECURITY.md](../../SECURITY.md) prima di usarlo su un computer condiviso.

## Contribuire

Idee, correzioni e traduzioni migliori sono benvenute: vedi [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Licenza

[MIT](../../LICENSE)

Progetto non ufficiale, non affiliato ad Anthropic né approvato da essa. Claude è un marchio di Anthropic.
