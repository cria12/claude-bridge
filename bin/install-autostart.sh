#!/usr/bin/env bash
# Starts claude-bridge at every login. Usage: install-autostart.sh [remove]
set -euo pipefail

root="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
target="${XDG_CONFIG_HOME:-$HOME/.config}/autostart/claude-bridge.desktop"

case "${1:-install}" in
  install)
    # These characters have a meaning of their own in an Exec line.
    if [[ "$root" == *[\"\\\`\$%]* ]]; then
      echo "The folder name contains a character that autostart does not support: $root" >&2
      exit 1
    fi
    mkdir -p "$(dirname "$target")"
    cat >"$target" <<EOF
[Desktop Entry]
Type=Application
Name=claude-bridge
Comment=Starts the local claude-bridge server
Exec="$root/bin/start-bridge.sh"
Terminal=false
X-GNOME-Autostart-enabled=true
EOF
    echo "claude-bridge will start at login: $target"
    ;;
  remove)
    rm -f "$target"
    echo "claude-bridge will no longer start at login."
    ;;
  *) echo "Usage: $(basename "$0") [remove]" >&2; exit 2 ;;
esac
