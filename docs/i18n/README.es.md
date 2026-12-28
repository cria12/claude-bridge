<p align="center"><img src="../images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><a href="../../README.md">English</a> · <a href="README.pt-BR.md">Português</a> · <b>Español</b> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a> · <a href="README.it.md">Italiano</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a></p>

# claude-bridge

Una sola memoria para todas tus conversaciones con Claude. Lleva una sesión de Claude Code a Claude Chat o Cowork, y una conversación de Claude a Claude Code, sin copiar y pegar.

Todo se guarda en tu ordenador. Sin cuenta, sin servidor en la nube y sin dependencias de npm.

## Funciones

- **Botón de proyectos en Claude Code:** elige un proyecto, elige un chat, y Claude sabe lo que se hizo allí.
- **Widget en Claude Chat y Cowork:** consulta tus sesiones de Claude Code y añade a la conversación las que quieras.
- **Panel en vivo:** Chat a la izquierda, Claude Code a la derecha, actualizado mientras trabajas.
- **Historial completo:** importa la exportación oficial de claude.ai y lee cada conversación.
- **Comando `/ctx`:** carga el contexto de un proyecto desde el teclado.
- **Privado por diseño:** el servidor solo responde en tu ordenador, y los formatos habituales de credenciales se ocultan antes de guardar.

## Qué aspecto tiene

### Panel

![Panel](../images/dashboard.png)

### Widget en Claude Chat y Cowork

![Widget en Claude Chat y Cowork](../images/chat-widget-chats.png)

### Panel de proyectos en Claude Code (ilustración)

![Panel de proyectos en Claude Code (ilustración)](../images/code-pane.png)

> Las imágenes usan datos inventados. Los botones de los widgets están en portugués por ahora; los pasos de abajo los traducen.

## Cómo funciona

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["Tu ordenador"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## Requisitos

- Linux (probado). macOS puede funcionar, pero no se ha probado.
- [Node.js](https://nodejs.org) 22.13 o posterior, además de `git`, `curl` y `unzip`
- [Claude Code](https://code.claude.com/docs) (probado con la 2.1.358) y, para el widget de Chat y Cowork, la aplicación de escritorio de Claude

## Instalación

1. Descarga el código:

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. Inicia el servidor:

   ```bash
   bin/start-bridge.sh
   ```

3. Añade el botón de proyectos y el comando `/ctx` a Claude Code:

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. Conecta Claude Chat y Cowork. Después cierra por completo la aplicación Claude y vuelve a abrirla:

   ```bash
   bin/install-chat-widget.sh
   ```

5. Opcional: inícialo cada vez que entres en tu sesión (escritorios Linux):

   ```bash
   bin/install-autostart.sh
   ```

6. Abre el panel en <http://127.0.0.1:3333>.

## Cómo usarlo en Claude Code

1. Abre una sesión nueva y pulsa **Projetos** (Proyectos) encima del cuadro de mensaje, o escribe `/projetos`.
2. Pulsa **Ver chats** en un proyecto.
3. Pulsa **Carregar** (Cargar) en un chat. **Carregar projeto** carga el historial reciente de todo el proyecto.
4. Envía tu siguiente mensaje. Claude lee el chat junto con él.

Desde el teclado, usa el nombre del proyecto:

```text
/ctx my-project
```

## Cómo usarlo en Claude Chat y Cowork

1. En la aplicación de escritorio de Claude, abre una conversación y escribe:

   ```text
   muestra mis chats de Claude Code
   ```

2. Autoriza la herramienta `claude-bridge` si la aplicación lo pide.
3. Pulsa **Ver chats** en un proyecto y después **Juntar** (Añadir) en un chat. **Retirar** lo quita.
4. Envía tu siguiente mensaje. Claude lee el chat junto con él.

> El widget pertenece a la conversación donde lo pediste, así que pídelo de nuevo en cada chat nuevo.

<details>
<summary>Lista de proyectos</summary>

![](../images/chat-widget-projects.png)

</details>

## Importar tu historial de claude.ai

1. En claude.ai, abre **Configuración → Privacidad → Exportar datos** y espera el correo.
2. En el panel, pulsa **Import chat history** y elige el archivo `.zip`.
3. Las conversaciones nuevas van al proyecto `claude-chat`. Elige una y usa **Move to** para pasarla al proyecto correcto.

Importar una exportación más reciente añade solo lo nuevo.

## Comandos

| Comando | Qué hace |
|---|---|
| `bin/start-bridge.sh` | Inicia el servidor |
| `bin/start-bridge.sh stop` | Lo detiene |
| `bin/start-bridge.sh status` | Muestra si está en marcha |
| `npm test` | Ejecuta las pruebas |

La configuración, los archivos, la API HTTP y la desinstalación están en la [referencia](../reference.md) (en inglés).

## Problemas y soluciones

**El widget no aparece en Chat**<br>
Cierra la aplicación por completo, no solo la ventana, ábrela de nuevo y pídelo dentro de una conversación. Nunca aparece en la pantalla inicial vacía.

**El panel dice que el servidor está parado**<br>
Pulsa **Iniciar** o ejecuta `bin/start-bridge.sh`.

**Falta una sesión antigua**<br>
De forma predeterminada solo se leen los últimos 7 días. Consulta `CLAUDE_BRIDGE_BACKFILL_DAYS` en la referencia.

## Privacidad

Las conversaciones se guardan sin cifrar en `~/.claude-bridge`, y cualquier programa de tu ordenador puede leerlas por el puerto local. Un chat cargado se envía a Claude como parte de esa conversación. Lee [SECURITY.md](../../SECURITY.md) antes de usarlo en un ordenador compartido.

## Contribuir

Las ideas, correcciones y mejoras de traducción son bienvenidas: consulta [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Licencia

[MIT](../../LICENSE)

Proyecto no oficial, sin vínculo con Anthropic ni aprobación suya. Claude es una marca de Anthropic.
