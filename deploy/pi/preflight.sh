#!/usr/bin/env bash
# Pre-flight readiness check for deploying Xuchil on a Raspberry Pi 3 Model B+ (local LAN).
set -u

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env}"

PASS=0
WARN=0
FAIL=0

ok()   { printf "[OK]   %s\n" "$1"; PASS=$((PASS + 1)); }
warn() { printf "[WARN] %s\n" "$1"; WARN=$((WARN + 1)); }
fail() { printf "[FAIL] %s\n" "$1"; FAIL=$((FAIL + 1)); }

echo "=== Xuchil Raspberry Pi 3 B+ Pre-Flight Check ==="
echo "App directory: $APP_DIR"
echo ""

# 1. CPU architecture
ARCH="$(uname -m 2>/dev/null || echo unknown)"
case "$ARCH" in
  aarch64|arm64|x86_64)
    ok "Architecture: $ARCH (supports Node 24 + Next.js SWC prebuilt binaries)"
    ;;
  armv7l|armv6l)
    fail "Architecture: $ARCH (32-bit OS detected). Official Node 24 and @next/swc prebuilt binaries require 64-bit Raspberry Pi OS (aarch64)."
    ;;
  *)
    warn "Architecture: $ARCH (unverified target — confirm Node 24 + Next.js SWC native binary compatibility)"
    ;;
esac

# 2. RAM and Swap
if command -v free >/dev/null 2>&1; then
  RAM_MB="$(free -m | awk '/^Mem:/ {print $2}')"
  SWAP_MB="$(free -m | awk '/^Swap:/ {print $2}')"
  TOTAL_MB=$((RAM_MB + SWAP_MB))
  if [ "$TOTAL_MB" -ge 2048 ]; then
    ok "Memory: ${RAM_MB} MB RAM + ${SWAP_MB} MB swap = ${TOTAL_MB} MB total"
  else
    warn "Memory: ${RAM_MB} MB RAM + ${SWAP_MB} MB swap = ${TOTAL_MB} MB total (< 2048 MB). With 1 GB RAM, 'pnpm build' may OOM without a 2 GB swapfile."
    cat <<'EOF'
       Enable a 2 GB swapfile before building:
         sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
         sudo mkswap /swapfile && sudo swapon /swapfile
         echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
EOF
  fi
else
  warn "'free' command not available; cannot check RAM/swap."
fi

# Note if graphical desktop is active on a 1 GB Pi 3 B+
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet graphical.target; then
  warn "Desktop session is active (~300-450 MB of 1 GB RAM used). Keep browsers closed on the Pi during production or switch to Console boot after setup (sudo raspi-config)."
fi

# 3. Free disk space
if command -v df >/dev/null 2>&1; then
  AVAIL_MB="$(df -Pm "$APP_DIR" | awk 'NR==2 {print $4}')"
  if [ "${AVAIL_MB:-0}" -ge 2048 ]; then
    ok "Disk space free at $APP_DIR: ${AVAIL_MB} MB"
  else
    warn "Low disk space at $APP_DIR: ${AVAIL_MB:-0} MB free (recommend >= 2048 MB for build, DB, and backups)"
  fi
fi

# 4. Node.js, pnpm, sqlite3
if command -v node >/dev/null 2>&1; then
  NODE_VER="$(node -v)"
  NODE_MAJOR="${NODE_VER#v}"
  NODE_MAJOR="${NODE_MAJOR%%.*}"
  if [ "${NODE_MAJOR:-0}" -ge 24 ]; then
    ok "Node.js: $NODE_VER"
  else
    fail "Node.js $NODE_VER found, but package.json requires Node 24.x"
  fi
else
  fail "Node.js not found in PATH"
fi

if command -v pnpm >/dev/null 2>&1; then
  ok "pnpm: $(pnpm -v)"
else
  fail "pnpm not found in PATH (install via: corepack enable || npm install -g pnpm@10.32.1)"
fi

if command -v sqlite3 >/dev/null 2>&1; then
  ok "sqlite3 CLI: $(sqlite3 --version | awk '{print $1}')"
else
  warn "sqlite3 CLI not installed (needed for online backups). Install with: sudo apt-get install -y sqlite3"
fi

# 5. mDNS (xuchil.local)
if command -v systemctl >/dev/null 2>&1; then
  if systemctl is-active --quiet avahi-daemon; then
    ok "avahi-daemon is active (mDNS <hostname>.local enabled)"
  else
    warn "avahi-daemon is not active (needed for http://xuchil.local:3000 discovery; static router IP still works)"
  fi
fi

# 6. .env validation
if [ -f "$ENV_FILE" ]; then
  ok "Found .env at $ENV_FILE"

  get_env_val() {
    local key="$1"
    grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d '=' -f 2- | tr -d '\r' | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
  }

  SESSION_SECRET_VAL="$(get_env_val SESSION_SECRET)"
  if [ -z "$SESSION_SECRET_VAL" ] || [ "$SESSION_SECRET_VAL" = "replace-with-a-long-random-secret" ]; then
    fail "SESSION_SECRET is missing or still set to placeholder in .env (generate with: openssl rand -hex 32)"
  elif [ "${#SESSION_SECRET_VAL}" -lt 32 ]; then
    warn "SESSION_SECRET is shorter than 32 characters; recommend openssl rand -hex 32"
  else
    ok "SESSION_SECRET is configured (${#SESSION_SECRET_VAL} chars)"
  fi

  COOKIE_SECURE_VAL="$(get_env_val COOKIE_SECURE | tr '[:upper:]' '[:lower:]')"
  if [ "$COOKIE_SECURE_VAL" = "false" ] || [ "$COOKIE_SECURE_VAL" = "0" ]; then
    ok "COOKIE_SECURE=$COOKIE_SECURE_VAL (plain local HTTP login enabled)"
  else
    warn "COOKIE_SECURE is not set to false (value: '${COOKIE_SECURE_VAL:-unset}'). On plain HTTP LAN URLs, login will fail in production unless COOKIE_SECURE=false."
  fi

  DB_URL_VAL="$(get_env_val DATABASE_URL)"
  if [ -z "$DB_URL_VAL" ]; then
    fail "DATABASE_URL is not set in .env"
  elif printf "%s" "$DB_URL_VAL" | grep -qE '^file:/'; then
    ok "DATABASE_URL uses absolute SQLite path: $DB_URL_VAL"
  else
    warn "DATABASE_URL ($DB_URL_VAL) is relative. Recommend an absolute persistent path like file:/opt/xuchil/data/xuchil.db"
  fi
else
  fail "Missing $ENV_FILE (copy .env.example to .env and configure values)"
fi

# 7. Upload directory writability
UPLOAD_DIR="$APP_DIR/public/uploads"
if [ -d "$UPLOAD_DIR" ] && [ -w "$UPLOAD_DIR" ]; then
  ok "Uploads directory writable: $UPLOAD_DIR"
elif mkdir -p "$UPLOAD_DIR" 2>/dev/null; then
  ok "Created writable uploads directory: $UPLOAD_DIR"
else
  warn "Uploads directory not writable: $UPLOAD_DIR"
fi

echo ""
echo "=== Summary: $PASS passed, $WARN warnings, $FAIL failed ==="
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
exit 0
