# Xuchil On-Site Deployment Readiness Checklist (Raspberry Pi 3 Model B+ 2017 + Local Router)

This runbook covers everything required to deploy Xuchil in local production on a **Raspberry Pi 3 Model B+ (2017)** running **Raspberry Pi OS Lite 64-bit** connected to an on-site router over plain local HTTP (`http://xuchil.local:3000` or `http://192.168.x.x:3000`), with no external cloud dependencies.

---

## Phase 1: Hardware, 64-bit OS Lite & Network Pre-Flight

- [ ] **Verify CPU architecture is 64-bit (`aarch64`)**:
  ```bash
  uname -m
  ```
  - Raspberry Pi 3 Model B+ (BCM2837B0, 64-bit ARMv8) running **Raspberry Pi OS Lite 64-bit** outputs `aarch64`, which natively supports `node: "24.x"`, `next: "16.4.5"`, `@swc/core`, and Prisma engines.
  - Ensure **Node.js 24.x (`arm64`)** is installed before building.
- [ ] **Raspberry Pi Imager pre-configuration tip (headless Lite OS)**:
  - Before flashing the SD card, use **OS Customisation** in Raspberry Pi Imager to set the hostname (`xuchil`), username/password (e.g., `pi`), Wi-Fi/Ethernet, and enable **SSH** so you can administer the Pi headlessly on site.
- [ ] **Enable at least 2 GB of swap on the 1 GB RAM Pi 3 B+** (prevents `pnpm install` / `pnpm build` OOM):
  ```bash
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  ```
- [ ] **Install required OS packages** (`sqlite3` for safe backups, `avahi-daemon` for `.local` mDNS, `git`, `openssl`):
  ```bash
  sudo apt-get update && sudo apt-get install -y sqlite3 avahi-daemon git openssl
  ```
- [ ] **Configure static LAN IP + hostname**:
  - Set Pi hostname to `xuchil` (`sudo hostnamectl set-hostname xuchil`) so devices on the router can open `http://xuchil.local:3000`.
  - Reserve a **static DHCP lease** for the Pi's MAC address in the on-site router (e.g., `192.168.1.50`) as a reliable fallback if any phone/tablet does not resolve `.local` mDNS.
- [ ] **Run the repository pre-flight script** after cloning and configuring `.env`:
  ```bash
  bash deploy/pi/preflight.sh
  ```

---

## Phase 2: Application Install, `.env` & Database Initialization

- [ ] **Place code in a fixed directory** (e.g., `/opt/xuchil`) owned by the service user:
  ```bash
  sudo mkdir -p /opt/xuchil/data /opt/xuchil/backups
  sudo chown -R $USER:$USER /opt/xuchil
  cd /opt/xuchil
  ```
- [ ] **Create `.env` for local HTTP LAN production**:
  ```dotenv
  SESSION_SECRET="<paste output of: openssl rand -hex 32>"
  DATABASE_URL="file:/opt/xuchil/data/xuchil.db"
  COOKIE_SECURE=false
  ```
  > **CRITICAL:** Leaving `COOKIE_SECURE` unset defaults to `true` under `pnpm start` (`NODE_ENV=production`), which causes browsers to drop the session cookie on `http://xuchil.local:3000` / `http://192.168.x.x:3000` and creates an infinite `/login` redirect loop. Always set `COOKIE_SECURE=false` when serving over plain local HTTP.
- [ ] **Install dependencies & generate Prisma client** (native `bcrypt` C++ build is not needed because runtime & user scripts use pure-JS `bcryptjs`):
  ```bash
  pnpm install
  pnpm db:provider
  pnpm prisma generate
  ```
- [ ] **Push schema, create attendance index, and seed baseline data**:
  ```bash
  pnpm prisma db push
  pnpm db:attendance-index
  pnpm prisma:seed:clean
  ```
  - Note: Do **NOT** pass `--accept-data-loss` in production once live operational data exists.
  - Note: `pnpm db:attendance-index` (`scripts/ensure-attendance-index.mjs`) is **required** so each worker can have at most one open shift in `WorkerShift`.
- [ ] **Replace default seed admin credentials (`admin@xuchil.com` / `Admin123`)**:
  - Either reset the seeded admin password immediately:
    ```bash
    pnpm tsx scripts/reset-password.ts --email="admin@xuchil.com" --password="<StrongPassword>"
    ```
  - Or create the real on-site administrator account and deactivate `admin@xuchil.com` in the UI (`Perfil -> Gestión de usuarios`):
    ```bash
    pnpm user:create --email="admin-sitio@xuchil.org" --password="<StrongPassword>" --name="Administrador" --admin
    ```

---

## Phase 3: Production Build, Auto-Start Service & Daily Backups

- [ ] **Verify upload directory permissions**:
  ```bash
  mkdir -p /opt/xuchil/public/uploads
  ```
- [ ] **Build Next.js production bundle** (with swap active and capped heap):
  ```bash
  NODE_OPTIONS="--max-old-space-size=1024" pnpm build
  ```
- [ ] **Install & start the `systemd` auto-start service** (for unattended power-outage recovery):
  - Review `User=` / `Group=` and paths in [deploy/pi/xuchil.service](../deploy/pi/xuchil.service).
  ```bash
  sudo cp /opt/xuchil/deploy/pi/xuchil.service /etc/systemd/system/xuchil.service
  sudo systemctl daemon-reload
  sudo systemctl enable --now xuchil
  sudo systemctl status xuchil
  ```
- [ ] **Configure daily automated SQLite backups** (`sqlite3 .backup` with 14-day retention):
  ```bash
  chmod +x /opt/xuchil/deploy/pi/preflight.sh /opt/xuchil/deploy/pi/backup-db.sh
  # Test one backup right away:
  /opt/xuchil/deploy/pi/backup-db.sh
  # Schedule daily 2:00 AM backup via cron:
  (crontab -l 2>/dev/null; echo "0 2 * * * /opt/xuchil/deploy/pi/backup-db.sh >> /opt/xuchil/backups/backup.log 2>&1") | crontab -
  ```

---

## Phase 4: On-Site Verification & Smoke Tests

Run these checks **on site** before handing off to operators:

- [ ] **Health endpoint check on Pi**:
  ```bash
  curl -s http://localhost:3000/api/health
  ```
  Confirm output includes:
  - `"sessionSecretConfigured": true`
  - `"cookieSecure": false`
  - `"database": "ok"`
  - `"nodeEnv": "production"`
- [ ] **Router Wi-Fi LAN login test (separate phone/laptop)**:
  1. Connect a phone or laptop to the on-site router's Wi-Fi.
  2. Open `http://xuchil.local:3000` (and test `http://<static-pi-ip>:3000`).
  3. Log in with the real administrator account and refresh the page (`F5`) — session must persist without redirecting back to `/login`.
- [ ] **Core feature smoke test (clean up test records afterward or snapshot DB before)**:
  - **Attendance**: Clock in / clock out a worker shift on `/attendance`.
  - **Inventory & Image Upload**: Create or upload a product/material image (`/api/upload`) and verify it renders from `public/uploads/`.
  - **Orders & Processes**: Create/advance a test process run or order and confirm FIFO / lot quantities update.
  - **Reports & Analytics**: Open `/analytics`, `/process-control/cycle-times`, and `/reports` (download Annual PDF Report) as admin.
- [ ] **Power-outage recovery test**:
  ```bash
  sudo reboot
  ```
  Wait ~45–60 seconds, then reload `http://<static-pi-ip>:3000/api/health` from another device without SSHing back into the Pi — confirm Xuchil comes back online automatically.
- [ ] **Pre-flight script final green run**:
  ```bash
  bash /opt/xuchil/deploy/pi/preflight.sh
  ```
