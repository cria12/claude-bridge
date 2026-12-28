<p align="center"><img src="../images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><a href="../../README.md">English</a> · <b>Português</b> · <a href="README.es.md">Español</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a> · <a href="README.it.md">Italiano</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a></p>

# claude-bridge

Uma só memória para todas as suas conversas com o Claude. Leve uma sessão do Claude Code para o Claude Chat ou o Cowork, e uma conversa do Claude para o Claude Code, sem copiar e colar.

Tudo fica guardado no seu computador. Sem conta, sem servidor na nuvem e sem dependências npm.

## Funcionalidades

- **Botão Projetos no Claude Code:** escolha um projeto, escolha um chat, e o Claude sabe o que foi feito ali.
- **Widget no Claude Chat e no Cowork:** veja suas sessões do Claude Code e junte à conversa as que quiser.
- **Painel ao vivo:** Chat à esquerda, Claude Code à direita, atualizado enquanto você trabalha.
- **Histórico completo:** importe a exportação oficial do claude.ai e leia cada conversa.
- **Comando `/ctx`:** carregue o contexto de um projeto pelo teclado.
- **Privado por padrão:** o servidor só responde no seu computador, e formatos comuns de credenciais são ocultados antes de salvar.

## Como fica

### Painel

![Painel](../images/dashboard.png)

### Widget no Claude Chat e no Cowork

![Widget no Claude Chat e no Cowork](../images/chat-widget-chats.png)

### Painel Projetos no Claude Code (ilustração)

![Painel Projetos no Claude Code (ilustração)](../images/code-pane.png)

> As imagens usam dados inventados. O painel está em inglês; os widgets seguem o seu idioma (os 8 desta página) e usam inglês nos demais.

## Como funciona

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["Seu computador"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## Requisitos

- Linux (testado). O macOS pode funcionar, mas não foi testado.
- [Node.js](https://nodejs.org) 22.13 ou mais recente, além de `git`, `curl` e `unzip`
- [Claude Code](https://code.claude.com/docs) (testado com a 2.1.358) e, para o widget do Chat e do Cowork, o app Claude para desktop

## Instalação

1. Baixe o código:

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. Inicie o servidor:

   ```bash
   bin/start-bridge.sh
   ```

3. Adicione o botão Projetos e o comando `/ctx` ao Claude Code:

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. Conecte o Claude Chat e o Cowork. Depois feche o app Claude por completo e abra de novo:

   ```bash
   bin/install-chat-widget.sh
   ```

5. Opcional: inicie sempre que entrar no computador (desktops Linux):

   ```bash
   bin/install-autostart.sh
   ```

6. Abra o painel em <http://127.0.0.1:3333>.

## Como usar no Claude Code

1. Abra uma sessão nova e clique em **Projetos**, acima da caixa de mensagem, ou digite `/bridge` (ou `/projetos`).
2. Clique em **Ver chats** em um projeto.
3. Clique em **Carregar** em um chat. **Carregar projeto** traz o histórico recente do projeto inteiro.
4. Envie sua próxima mensagem. O Claude lê o chat junto com ela.

Pelo teclado, use o nome do projeto:

```text
/ctx my-project
```

## Como usar no Claude Chat e no Cowork

1. No app Claude para desktop, abra uma conversa e escreva:

   ```text
   mostra os meus chats do Code
   ```

2. Autorize a ferramenta `claude-bridge` se o app pedir.
3. Clique em **Ver chats** em um projeto e depois em **Juntar** em um chat. **Retirar** desfaz.
4. Envie sua próxima mensagem. O Claude lê o chat junto com ela.

> O widget pertence à conversa em que você o pediu, então peça de novo em cada chat novo.

<details>
<summary>Lista de projetos</summary>

![](../images/chat-widget-projects.png)

</details>

## Importar o histórico do claude.ai

1. No claude.ai, abra **Configurações → Privacidade → Exportar dados** e espere o e-mail.
2. No painel, clique em **Import chat history** e escolha o arquivo `.zip`.
3. As conversas novas vão para o projeto `claude-chat`. Escolha uma e use **Move to** para passá-la ao projeto certo.

Importar uma exportação mais recente adiciona só o que é novo.

## Comandos

| Comando | O que faz |
|---|---|
| `bin/start-bridge.sh` | Inicia o servidor |
| `bin/start-bridge.sh stop` | Para o servidor |
| `bin/start-bridge.sh status` | Mostra se está funcionando |
| `npm test` | Executa os testes |

Configurações, arquivos, API HTTP e desinstalação estão na [referência](../reference.md) (em inglês).

## Problemas e soluções

**O widget não aparece no Chat**<br>
Feche o app por completo, não só a janela, abra de novo e peça dentro de uma conversa. Ele nunca aparece na tela inicial vazia.

**O painel diz que o servidor está parado**<br>
Clique em **Iniciar** ou execute `bin/start-bridge.sh`.

**Falta uma sessão antiga**<br>
Por padrão, só os últimos 7 dias são lidos. Veja `CLAUDE_BRIDGE_BACKFILL_DAYS` na referência.

## Privacidade

As conversas ficam sem criptografia em `~/.claude-bridge`, e qualquer programa do seu computador pode lê-las pela porta local. Um chat carregado é enviado ao Claude como parte daquela conversa. Leia [SECURITY.md](../../SECURITY.md) antes de usar em um computador compartilhado.

## Contribuir

Ideias, correções e melhorias nas traduções são bem-vindas: veja [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Licença

[MIT](../../LICENSE)

Projeto não oficial, sem vínculo com a Anthropic nem aprovação dela. Claude é uma marca da Anthropic.
