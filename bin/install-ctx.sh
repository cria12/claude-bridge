#!/usr/bin/env bash
# Installs the /ctx command for Claude Code. Usage: install-ctx.sh [--force]
set -euo pipefail

root="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
source_file="$root/commands/ctx.md"
target="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/commands/ctx.md"

if [[ -e "$target" ]] && ! cmp -s "$source_file" "$target" && [[ "${1:-}" != "--force" ]]; then
  echo "$target already exists and is different. Use --force to replace it." >&2
  exit 1
fi
mkdir -p "$(dirname "$target")"
install -m 644 "$source_file" "$target"
echo "Installed /ctx at $target. Open a new Claude Code session to use it."
