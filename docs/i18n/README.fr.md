<p align="center"><img src="../images/banner.svg" alt="claude-bridge" width="100%"></p>

<p align="center">
  <a href="https://github.com/cria12/claude-bridge/actions/workflows/test.yml"><img src="https://github.com/cria12/claude-bridge/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-8ab4f8" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022.13-7fd1a0" alt="Node.js 22.13 or later">
  <img src="https://img.shields.io/badge/npm%20dependencies-0-7fd1a0" alt="No npm dependencies">
</p>

<p align="center"><a href="../../README.md">English</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.es.md">Español</a> · <b>Français</b> · <a href="README.de.md">Deutsch</a> · <a href="README.it.md">Italiano</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a></p>

# claude-bridge

Une seule mémoire pour toutes vos conversations avec Claude. Apportez une session Claude Code dans Claude Chat ou Cowork, et une conversation Claude dans Claude Code, sans copier-coller.

Tout est enregistré sur votre ordinateur. Sans compte, sans serveur cloud et sans dépendance npm.

## Fonctionnalités

- **Bouton Projets dans Claude Code :** choisissez un projet, puis un chat, et Claude sait ce qui y a été fait.
- **Widget dans Claude Chat et Cowork :** parcourez vos sessions Claude Code et ajoutez celles que vous voulez à la conversation.
- **Tableau de bord en direct :** Chat à gauche, Claude Code à droite, mis à jour pendant que vous travaillez.
- **Historique complet :** importez l'export officiel de claude.ai et lisez chaque conversation.
- **Commande `/ctx` :** chargez le contexte d'un projet au clavier.
- **Privé par conception :** le serveur ne répond que sur votre ordinateur, et les formats courants d'identifiants sont masqués avant l'enregistrement.

## Aperçu

### Tableau de bord

![Tableau de bord](../images/dashboard.png)

### Widget dans Claude Chat et Cowork

![Widget dans Claude Chat et Cowork](../images/chat-widget-chats.png)

### Panneau Projets dans Claude Code (illustration)

![Panneau Projets dans Claude Code (illustration)](../images/code-pane.png)

> Les images utilisent des données inventées. Les boutons des widgets sont en portugais pour l'instant ; les étapes ci-dessous les traduisent.

## Fonctionnement

```mermaid
flowchart LR
  A["claude.ai (.zip)"] --> B
  subgraph PC["Votre ordinateur"]
    C["Claude Code"] <--> B(("claude-bridge<br/>127.0.0.1:3333"))
    B <--> D["Dashboard"]
    B --> E["Claude Chat / Cowork"]
  end
```

## Prérequis

- Linux (testé). macOS peut fonctionner, mais n'a pas été testé.
- [Node.js](https://nodejs.org) 22.13 ou plus récent, ainsi que `git`, `curl` et `unzip`
- [Claude Code](https://code.claude.com/docs) (testé avec la 2.1.358) et, pour le widget de Chat et Cowork, l'application de bureau Claude

## Installation

1. Récupérez le code :

   ```bash
   git clone https://github.com/cria12/claude-bridge.git ~/claude-bridge
   cd ~/claude-bridge
   ```

2. Démarrez le serveur :

   ```bash
   bin/start-bridge.sh
   ```

3. Ajoutez le bouton Projets et la commande `/ctx` à Claude Code :

   ```bash
   claude plugin install bridge-projects --marketplace ~/claude-bridge/widget
   bin/install-ctx.sh
   ```

4. Connectez Claude Chat et Cowork, puis quittez complètement l'application Claude et rouvrez-la :

   ```bash
   bin/install-chat-widget.sh
   ```

5. Facultatif : démarrez-le à chaque ouverture de session (bureaux Linux) :

   ```bash
   bin/install-autostart.sh
   ```

6. Ouvrez le tableau de bord sur <http://127.0.0.1:3333>.

## Utilisation dans Claude Code

1. Ouvrez une nouvelle session et cliquez sur **Projetos** (Projets) au-dessus de la zone de message, ou tapez `/projetos`.
2. Cliquez sur **Ver chats** (Voir les chats) pour un projet.
3. Cliquez sur **Carregar** (Charger) pour un chat. **Carregar projeto** charge l'historique récent de tout le projet.
4. Envoyez votre message suivant. Claude lit le chat en même temps.

Au clavier, utilisez le nom du projet :

```text
/ctx my-project
```

## Utilisation dans Claude Chat et Cowork

1. Dans l'application de bureau Claude, ouvrez une conversation et écrivez :

   ```text
   montre mes chats Claude Code
   ```

2. Autorisez l'outil `claude-bridge` si l'application le demande.
3. Cliquez sur **Ver chats** (Voir les chats) pour un projet, puis sur **Juntar** (Ajouter) pour un chat. **Retirar** le retire.
4. Envoyez votre message suivant. Claude lit le chat en même temps.

> Le widget appartient à la conversation où vous l'avez demandé : redemandez-le dans chaque nouveau chat.

<details>
<summary>Liste des projets</summary>

![](../images/chat-widget-projects.png)

</details>

## Importer votre historique claude.ai

1. Sur claude.ai, ouvrez **Paramètres → Confidentialité → Exporter les données** et attendez l'e-mail.
2. Dans le tableau de bord, cliquez sur **Import chat history** et choisissez le fichier `.zip`.
3. Les nouvelles conversations vont dans le projet `claude-chat`. Choisissez-en une et utilisez **Move to** pour la ranger dans le bon projet.

Importer un export plus récent n'ajoute que les nouveautés.

## Commandes

| Commande | Effet |
|---|---|
| `bin/start-bridge.sh` | Démarre le serveur |
| `bin/start-bridge.sh stop` | L'arrête |
| `bin/start-bridge.sh status` | Indique s'il fonctionne |
| `npm test` | Lance les tests |

Les réglages, les fichiers, l'API HTTP et la désinstallation sont dans la [référence](../reference.md) (en anglais).

## Problèmes et solutions

**Le widget n'apparaît pas dans Chat**<br>
Quittez complètement l'application, pas seulement la fenêtre, rouvrez-la et demandez-le dans une conversation. Il n'apparaît jamais sur l'écran d'accueil vide.

**Le panneau indique que le serveur est arrêté**<br>
Cliquez sur **Iniciar** (Démarrer) ou lancez `bin/start-bridge.sh`.

**Une ancienne session manque**<br>
Par défaut, seuls les 7 derniers jours sont lus. Voir `CLAUDE_BRIDGE_BACKFILL_DAYS` dans la référence.

## Confidentialité

Les conversations sont enregistrées sans chiffrement dans `~/.claude-bridge`, et tout programme de votre ordinateur peut les lire par le port local. Un chat chargé est envoyé à Claude dans cette conversation. Lisez [SECURITY.md](../../SECURITY.md) avant de l'utiliser sur un ordinateur partagé.

## Contribuer

Idées, corrections et améliorations de traduction sont les bienvenues : voir [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Licence

[MIT](../../LICENSE)

Projet non officiel, sans lien avec Anthropic ni approbation de sa part. Claude est une marque d'Anthropic.
