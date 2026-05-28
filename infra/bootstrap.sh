#!/usr/bin/env bash
# VM bootstrap — idempotent. Runs as root on every boot (GCE startup-script).
# Safe to re-run by hand: `sudo /opt/telecom/bootstrap.sh`.
#
# What it does, in order:
#   1. Install Docker Engine + compose plugin
#   2. Configure 2GB swap
#   3. Format & mount the attached data disk at /mnt/pgdata
#   4. Harden sshd (key-only auth)
#   5. Install unattended-upgrades (security patches only)
#   6. Pull .env + JWT keys from Secret Manager
#   7. Authenticate Docker to Artifact Registry
#   8. Install the pg-backup cron
set -euo pipefail
exec > >(tee -a /var/log/telecom-bootstrap.log) 2>&1
echo "=== bootstrap.sh @ $(date -u +%FT%TZ) ==="

PROJECT_ID="flood-response-system"
REGION="europe-west1"
AR_HOST="${REGION}-docker.pkg.dev"
APP_DIR="/opt/telecom"
DATA_DISK_DEV="/dev/disk/by-id/google-pgdata"
DATA_MOUNT="/mnt/pgdata"
SWAP_FILE="/swapfile"

# ── 1. Docker ────────────────────────────────────────────────────────────────
if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg lsb-release
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
    https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
fi

# ── 2. Swap ──────────────────────────────────────────────────────────────────
if [ ! -f "$SWAP_FILE" ]; then
  echo "Creating 2GB swap..."
  fallocate -l 2G "$SWAP_FILE"
  chmod 600 "$SWAP_FILE"
  mkswap "$SWAP_FILE"
  swapon "$SWAP_FILE"
  grep -q "$SWAP_FILE" /etc/fstab || echo "$SWAP_FILE none swap sw 0 0" >> /etc/fstab
fi

# ── 3. Data disk ─────────────────────────────────────────────────────────────
if [ -b "$DATA_DISK_DEV" ]; then
  if ! blkid "$DATA_DISK_DEV" | grep -q ext4; then
    echo "Formatting data disk ext4..."
    mkfs.ext4 -F -m 0 -E lazy_itable_init=0,lazy_journal_init=0,discard "$DATA_DISK_DEV"
  fi
  mkdir -p "$DATA_MOUNT"
  if ! mountpoint -q "$DATA_MOUNT"; then
    echo "Mounting data disk at $DATA_MOUNT..."
    mount -o discard,defaults "$DATA_DISK_DEV" "$DATA_MOUNT"
  fi
  DATA_UUID=$(blkid -s UUID -o value "$DATA_DISK_DEV")
  grep -q "$DATA_UUID" /etc/fstab || echo "UUID=$DATA_UUID $DATA_MOUNT ext4 discard,defaults,nofail 0 2" >> /etc/fstab
  mkdir -p "$DATA_MOUNT/postgres"
  # Postgres in the official alpine image runs as uid 70.
  chown -R 70:70 "$DATA_MOUNT/postgres"
else
  echo "WARNING: data disk $DATA_DISK_DEV not present — Postgres will use ephemeral storage"
fi

# ── 4. SSH hardening ────────────────────────────────────────────────────────
SSHD_CONF="/etc/ssh/sshd_config.d/99-telecom.conf"
if [ ! -f "$SSHD_CONF" ]; then
  cat > "$SSHD_CONF" <<'EOF'
PasswordAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
ChallengeResponseAuthentication no
KbdInteractiveAuthentication no
EOF
  systemctl reload ssh || systemctl reload sshd || true
fi

# ── 5. Unattended security upgrades ─────────────────────────────────────────
if ! dpkg -l unattended-upgrades >/dev/null 2>&1; then
  apt-get install -y unattended-upgrades
fi
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF

# ── 6. App directory + secrets + infra files ───────────────────────────────
mkdir -p "$APP_DIR/keys" "$APP_DIR/data" "$APP_DIR/logs"
chmod 750 "$APP_DIR"
chmod 700 "$APP_DIR/keys"

# Pull the compose stack + Caddyfile + pg-backup from the same GCS bucket
# we use for backups (the VM's SA has objectAdmin on it). Keeps everything
# in one place; updates only require re-uploading + rerunning bootstrap.sh.
INFRA_GCS="gs://telecom-fintech-backups-flood-response-system/vm-infra"
for f in docker-compose.prod.yml Caddyfile pg-backup.sh; do
  gcloud storage cp "$INFRA_GCS/$f" "$APP_DIR/$f" --project="$PROJECT_ID"
done
chmod +x "$APP_DIR/pg-backup.sh"

echo "Pulling secrets from Secret Manager..."
gcloud secrets versions access latest --secret=telecom-fintech-env \
  --project="$PROJECT_ID" > "$APP_DIR/.env"
chmod 640 "$APP_DIR/.env"

gcloud secrets versions access latest --secret=telecom-fintech-jwt-private \
  --project="$PROJECT_ID" > "$APP_DIR/keys/private.pem"
chmod 600 "$APP_DIR/keys/private.pem"

gcloud secrets versions access latest --secret=telecom-fintech-jwt-public \
  --project="$PROJECT_ID" > "$APP_DIR/keys/public.pem"
chmod 644 "$APP_DIR/keys/public.pem"

# Dockerfile production stage drops to user `nestjs` (uid 1001). The bind
# mount carries host UIDs through, so we own the keys dir to 1001 — root
# (running this script) can still write, the container can still read.
chown -R 1001:1001 "$APP_DIR/keys"

# ── 7. Artifact Registry auth ───────────────────────────────────────────────
gcloud auth configure-docker "$AR_HOST" --quiet

# ── 8. pg-backup cron ───────────────────────────────────────────────────────
# Notes for the careful reader:
#   - `crontab -l` exits 1 when root has no existing crontab. We're under
#     `set -euo pipefail`, so we have to neutralize that with `|| true` or
#     the whole script dies right at the finish line.
#   - `grep -v` exits 1 when nothing matches the filter (i.e. the line
#     isn't already there). Same fix.
if [ -f "$APP_DIR/pg-backup.sh" ]; then
  chmod +x "$APP_DIR/pg-backup.sh"
  CRON_LINE="0 * * * * $APP_DIR/pg-backup.sh >> /var/log/telecom-backup.log 2>&1"
  EXISTING=$(crontab -l 2>/dev/null || true)
  FILTERED=$(echo "$EXISTING" | grep -v pg-backup.sh || true)
  printf '%s\n%s\n' "$FILTERED" "$CRON_LINE" | crontab -
fi

echo "=== bootstrap.sh DONE @ $(date -u +%FT%TZ) ==="
