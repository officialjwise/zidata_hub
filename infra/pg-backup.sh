#!/usr/bin/env bash
# Hourly Postgres backup → GCS. Cron'd by bootstrap.sh.
# Retention is enforced by the bucket lifecycle (30 days). Don't delete here.
set -euo pipefail

PROJECT_ID="flood-response-system"
BUCKET="gs://telecom-fintech-backups-flood-response-system"
APP_DIR="/opt/telecom"
ENV_FILE="$APP_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: $ENV_FILE missing — bootstrap not run yet?" >&2
  exit 1
fi

# Read DB creds from .env without sourcing the whole thing.
DB_USER=$(grep -E '^DB_USERNAME=' "$ENV_FILE" | cut -d= -f2-)
DB_NAME=$(grep -E '^DB_DATABASE=' "$ENV_FILE" | cut -d= -f2-)

TS=$(date -u +%Y-%m-%dT%H-%M-%SZ)
TMP="/tmp/pgdump-${TS}.sql.gz"
DEST="${BUCKET}/postgres/${DB_NAME}-${TS}.sql.gz"

# Dump from inside the postgres container — avoids needing pg_dump on the host.
docker exec -i telecom_postgres pg_dump -U "$DB_USER" "$DB_NAME" --clean --if-exists \
  | gzip -9 > "$TMP"

SIZE=$(stat -c %s "$TMP" 2>/dev/null || stat -f %z "$TMP")
if [ "$SIZE" -lt 1024 ]; then
  echo "ERROR: dump file suspiciously small ($SIZE bytes) — aborting upload" >&2
  rm -f "$TMP"
  exit 2
fi

gcloud storage cp "$TMP" "$DEST" --project="$PROJECT_ID"
rm -f "$TMP"
echo "$(date -u +%FT%TZ) backup OK → $DEST ($SIZE bytes)"
