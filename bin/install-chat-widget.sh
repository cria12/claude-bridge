#!/usr/bin/env bash
# Connects the Claude Code chats widget to Claude Chat and Cowork. Usage: install-chat-widget.sh [remove]
set -euo pipefail
umask 077

root="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
config="${CLAUDE_DESKTOP_CONFIG:-${XDG_CONFIG_HOME:-$HOME/.config}/Claude/claude_desktop_config.json}"
action="${1:-install}"
[[ "$action" == install || "$action" == remove ]] || { echo "Usage: $(basename "$0") [remove]" >&2; exit 2; }
[[ -f "$config" ]] || { echo "Claude desktop settings not found: $config" >&2; exit 1; }

node - "$config" "$action" "$(command -v node)" "$root/src/mcp.js" <<'EOF'
const fs = require('node:fs');
const [file, action, command, script] = process.argv.slice(2);
const before = fs.readFileSync(file, 'utf8');
const config = JSON.parse(before);
const servers = { ...config.mcpServers };
if (action === 'install') servers['claude-bridge'] = { command, args: ['--disable-warning=ExperimentalWarning', script] };
else delete servers['claude-bridge'];
if (Object.keys(servers).length > 0) config.mcpServers = servers;
else delete config.mcpServers;
fs.writeFileSync(`${file}.before-claude-bridge`, before, { mode: 0o600 });
const temporary = `${file}.${process.pid}.tmp`;
fs.writeFileSync(temporary, JSON.stringify(config, null, 2), { mode: 0o600 });
fs.renameSync(temporary, file);
EOF
if [[ "$action" == install ]]; then echo "Connected. Quit Claude completely and open it again."; else echo "Disconnected. Restart Claude to finish."; fi
echo "Previous settings: $config.before-claude-bridge"
