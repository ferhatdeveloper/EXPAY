#!/usr/bin/env bash
# Doviz/EXPAY yığınını ayakta tut: Colima + compose (postgres/api/web).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_FILE="$ROOT/docker/docker-compose.yml"
LOG_DIR="${HOME}/Library/Logs/expay-doviz"
mkdir -p "$LOG_DIR"

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
export DOCKER_HOST="${DOCKER_HOST:-unix://${HOME}/.colima/default/docker.sock}"

log() { echo "$(date '+%Y-%m-%dT%H:%M:%S%z') $*"; }

ensure_colima() {
  if ! command -v colima >/dev/null 2>&1; then
    log "colima yok"
    return 1
  fi
  if ! colima status >/dev/null 2>&1; then
    log "colima start"
    colima start
  fi
}

ensure_stack() {
  docker compose -f "$COMPOSE_FILE" up -d
  if ! docker exec doviz-postgres pg_isready -U doviz -d doviz_db >/dev/null 2>&1; then
    log "postgres hazır değil, yeniden başlatılıyor"
    docker start doviz-postgres >/dev/null 2>&1 || true
  fi
}

while true; do
  if ensure_colima && docker info >/dev/null 2>&1; then
    ensure_stack || log "compose up başarısız"
    if docker exec doviz-postgres pg_isready -U doviz -d doviz_db >/dev/null 2>&1; then
      :
    else
      log "DB health FAIL"
    fi
  else
    log "docker henüz hazır değil"
  fi
  sleep 30
done
