#!/usr/bin/env bash
# Usage: start-bridge.sh [start|stop|status|foreground]
set -euo pipefail
umask 077

root="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"
home="${CLAUDE_BRIDGE_HOME:-$HOME/.claude-bridge}"
port="${CLAUDE_BRIDGE_PORT:-3333}"
url="http://127.0.0.1:$port"
pid_file="$home/bridge.pid"
log_file="$home/bridge.log"
node_args=(--disable-warning=ExperimentalWarning "$root/src/main.js")

# Prints the daemon's pid if claude-bridge itself answers on the port.
running_pid() {
  curl -fsS --noproxy '*' --max-time 2 "$url/api/health" 2>/dev/null |
    sed -nE 's/^\{"name":"claude-bridge","pid":([0-9]+)\}$/\1/p' || true
}

check_node() {
  command -v node >/dev/null || { echo "Node.js 22.13 or later is required." >&2; exit 1; }
  node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 13) ? 0 : 1)' ||
    { echo "Node.js 22.13 or later is required; found $(node -v)." >&2; exit 1; }
}

start() {
  local pid
  pid="$(running_pid)"
  if [[ -n "$pid" ]]; then
    echo "claude-bridge is already running (pid $pid): $url"
    return
  fi
  check_node
  mkdir -p "$home"
  # Keep one previous log so the file cannot grow without limit across restarts.
  [[ ! -f "$log_file" ]] || mv -f "$log_file" "$log_file.old"
  nohup node "${node_args[@]}" >"$log_file" 2>&1 </dev/null &
  local child=$!
  for _ in {1..50}; do
    pid="$(running_pid)"
    if [[ "$pid" == "$child" ]]; then
      echo "claude-bridge is running (pid $pid): $url"
      return
    fi
    kill -0 "$child" 2>/dev/null || break
    sleep 0.1
  done
  echo "claude-bridge did not start. Last log lines ($log_file):" >&2
  tail -n 5 "$log_file" >&2
  exit 1
}

stop() {
  local pid
  pid="$(running_pid)"
  if [[ -z "$pid" ]]; then
    echo "claude-bridge is not running."
    return
  fi
  # Another program could answer on this port, so only signal the pid this daemon recorded.
  if [[ "$(cat "$pid_file" 2>/dev/null)" != "$pid" ]]; then
    echo "The process on $url does not match $pid_file; not stopping it." >&2
    exit 1
  fi
  kill "$pid"
  for _ in {1..100}; do
    kill -0 "$pid" 2>/dev/null || { echo "claude-bridge stopped."; return; }
    sleep 0.1
  done
  echo "claude-bridge (pid $pid) is still shutting down." >&2
  exit 1
}

case "${1:-start}" in
  start) start ;;
  stop) stop ;;
  status)
    pid="$(running_pid)"
    if [[ -n "$pid" ]]; then echo "running (pid $pid): $url"; else echo "not running"; exit 3; fi
    ;;
  foreground) check_node; exec node "${node_args[@]}" ;;
  *) echo "Usage: $(basename "$0") [start|stop|status|foreground]" >&2; exit 2 ;;
esac
