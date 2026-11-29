#!/usr/bin/env bash
# Safe online SQLite backup script for Xuchil on Raspberry Pi 3 Model B+.
# Uses `sqlite3 .backup` so active WAL/journal writes are captured cleanly without corruption.
#
# Cron setup (daily at 2:00 AM):
#   crontab -e
#   0 2 * * * /opt/xuchil/deploy/pi/backup-db.sh >> /opt/xuchil/backups/backup.log 2>&1

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/xuchil}"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

# Allow explicit DB_PATH override, otherwise infer from DATABASE_URL in .env
if [ -z "${DB_PATH:-}" ] && [ -f "$ENV_FILE" ]; then
  RAW_URL="$(grep -E '^DATABASE_URL=' "$ENV_FILE" | tail -n 1 | cut -d '=' -f 2- | tr -d '\r' | sed -e 's/^["'\'']//' -e 's/["'\'']$//')"
  if printf "%s" "$RAW_URL" | grep -q '^file:'; then
    CLEAN_PATH="${RAW_URL#file:}"
    if printf "%s" "$CLEAN_PATH" | grep -q '^/'; then
      DB_PATH="$CLEAN_PATH"
    else
      # Prisma resolves relative file: URLs against prisma/
      DB_PATH="$APP_DIR/prisma/${CLEAN_PATH#./}"
    fi
  fi
fi

DB_PATH="${DB_PATH:-$APP_DIR/data/xuchil.db}"

if ! command -v sqlite3 >/dev/null 2>&1; then
  echo "[ERROR] sqlite3 CLI is required. Install with: sudo apt-get install -y sqlite3" >&2
  exit 1
fi

if [ ! -f "$DB_PATH" ]; then
  echo "[ERROR] SQLite database file not found: $DB_PATH" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/xuchil-$TIMESTAMP.db"

sqlite3 "$DB_PATH" ".backup '$BACKUP_FILE'"

# Integrity check on the backup file itself
CHECK_RESULT="$(sqlite3 "$BACKUP_FILE" "PRAGMA integrity_check;" | head -n 1)"
if [ "$CHECK_RESULT" != "ok" ]; then
  echo "[ERROR] Backup integrity check failed ($CHECK_RESULT) for $BACKUP_FILE" >&2
  rm -f "$BACKUP_FILE"
  exit 1
fi

# Delete backups older than RETENTION_DAYS
find "$BACKUP_DIR" -maxdepth 1 -type f -name "xuchil-*.db" -mtime "+$RETENTION_DAYS" -delete

echo "[$(date -Iseconds)] Backup OK: $BACKUP_FILE (integrity=$CHECK_RESULT)"
