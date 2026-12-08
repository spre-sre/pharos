#!/usr/bin/env bash
# Stop processes started by run-pharos-studio.sh --daemon
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="${PHAROS_STUDIO_RUN_DIR:-${ROOT}/.pharos-studio-run}"

stop_pid() {
  local name="$1" file="$2"
  [[ -f "$file" ]] || return 0
  local pid
  pid="$(cat "$file")"
  if kill -0 "$pid" 2>/dev/null; then
    echo "Stopping $name (pid $pid)…"
    kill "$pid" 2>/dev/null || true
    sleep 1
    kill -9 "$pid" 2>/dev/null || true
  fi
  rm -f "$file"
}

stop_pid "Studio" "${RUN_DIR}/studio.pid"
stop_pid "Pharos" "${RUN_DIR}/pharos.pid"

free_port() {
  local port="$1"
  command -v lsof >/dev/null 2>&1 || return 0
  local pids
  pids="$(lsof -ti "tcp:${port}" -sTCP:LISTEN 2>/dev/null || true)"
  [[ -z "${pids}" ]] && return 0
  echo "Freeing port ${port} (pid(s) ${pids})…"
  # shellcheck disable=SC2086
  kill ${pids} 2>/dev/null || true
  sleep 0.5
  # shellcheck disable=SC2086
  kill -9 ${pids} 2>/dev/null || true
}

PHAROS_PORT="${LUMINO_BIND_PORT:-8000}"
STUDIO_API_PORT="${STUDIO_API_PORT:-3001}"
STUDIO_WEB_PORT="${VITE_DEV_PORT:-5173}"
free_port "${STUDIO_API_PORT}"
free_port "${STUDIO_WEB_PORT}"
free_port "${PHAROS_PORT}"

echo "Done."