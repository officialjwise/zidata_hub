# Production VM Runbook

> Single-VM deploy on Google Compute Engine.
> Project: **flood-response-system** · Region: **europe-west1** · Zone: **europe-west1-b**
> VM: **telecom-fintech-vm** · Static IP: **34.14.91.27**
> Domain: **typhonicdatahub.com** (DNS at Hostinger)

## SSH into the VM

```bash
gcloud compute ssh telecom-fintech-vm \
  --zone=europe-west1-b \
  --tunnel-through-iap \
  --project=flood-response-system
```

SSH is **IAP-only** — port 22 is not reachable from the public internet for our VM tag.

## Container layout

| Service  | Port  | Mem cap | Notes |
|----------|-------|---------|-------|
| caddy    | 80/443 | 128M | Auto-TLS via Let's Encrypt (ACME HTTP-01) |
| app      | 3000  | 1.5G | NestJS API + BullMQ workers + `@nestjs/schedule` cron |
| postgres | 5432  | 1G   | Data at `/mnt/pgdata/postgres/` (separate pd-ssd) |
| redis    | 6379  | 320M | `maxmemory 256mb`, `allkeys-lru` |

`docker compose` is run from `/opt/telecom/` with `docker-compose.prod.yml`.

## Common operations

```bash
# View running stack
sudo bash -c 'cd /opt/telecom && docker compose -f docker-compose.prod.yml ps'

# Tail app logs
sudo docker logs -f telecom_app

# Restart only the app container (e.g. after .env change)
sudo bash -c 'cd /opt/telecom && docker compose -f docker-compose.prod.yml up -d --force-recreate --no-deps app'

# Roll back to a previous image (replace SHA)
sudo bash -c 'export APP_IMAGE=europe-west1-docker.pkg.dev/flood-response-system/telecom-fintech/api:<sha> && cd /opt/telecom && docker compose -f docker-compose.prod.yml pull app && docker compose -f docker-compose.prod.yml up -d --no-deps app'

# Re-run bootstrap (pulls latest .env + infra files from Secret Manager / GCS)
sudo gsutil cp gs://telecom-fintech-backups-flood-response-system/vm-infra/bootstrap.sh /opt/telecom/bootstrap.sh
sudo bash /opt/telecom/bootstrap.sh
```

## Rotating a secret

1. Update the value in Secret Manager:
   ```bash
   echo -n 'NEW_VALUE' | gcloud secrets versions add telecom-fintech-env --data-file=- --project=flood-response-system
   ```
   (or edit `.env` locally and re-push the whole file)
2. SSH to the VM and re-run bootstrap or just refresh `.env`:
   ```bash
   sudo gcloud secrets versions access latest --secret=telecom-fintech-env --project=flood-response-system > /opt/telecom/.env
   sudo chmod 640 /opt/telecom/.env
   ```
3. Restart the app:
   ```bash
   sudo bash -c 'cd /opt/telecom && docker compose -f docker-compose.prod.yml up -d --force-recreate --no-deps app'
   ```

## Backups

* **Postgres logical dumps**: hourly via cron → `gs://telecom-fintech-backups-flood-response-system/postgres/`. 30-day lifecycle deletes old dumps.
* **VM disk snapshots**: daily at 02:00 UTC, 7-day retention (resource policy `telecom-daily-snapshot`). Covers both boot disk and `telecom-pgdata`.
* **Manual backup**: `sudo /opt/telecom/pg-backup.sh`

### Restore drill (run quarterly)

```bash
# 1. Pick the latest dump
LATEST=$(gcloud storage ls gs://telecom-fintech-backups-flood-response-system/postgres/ | sort | tail -1)
gcloud storage cp "$LATEST" /tmp/restore.sql.gz

# 2. Create a scratch DB
sudo docker exec -i telecom_postgres psql -U telecom -c 'CREATE DATABASE restore_check;'

# 3. Restore into it
zcat /tmp/restore.sql.gz | sudo docker exec -i telecom_postgres psql -U telecom -d restore_check

# 4. Spot-check a few tables
sudo docker exec -i telecom_postgres psql -U telecom -d restore_check -c 'SELECT COUNT(*) FROM users; SELECT COUNT(*) FROM orders;'

# 5. Drop the scratch DB
sudo docker exec -i telecom_postgres psql -U telecom -c 'DROP DATABASE restore_check;'
```

## Disaster scenarios

| Scenario | Recovery |
|---|---|
| App crash loop | Check `docker logs telecom_app`. Roll back to previous image (see above). |
| Disk full | `df -h`. Likely Docker logs — `sudo journalctl --vacuum-time=7d` and `sudo docker system prune -a -f`. |
| OOM kill | Check `dmesg` and `docker stats`. Usually Postgres or the app. Restart container, then size up VM (`e2-medium` → `e2-standard-2`). |
| VM destroyed | Re-create from latest snapshot: `gcloud compute instances create --source-snapshot=<snap>`. Then re-attach static IP. |
| DB corruption | Restore latest dump into a fresh container, verify, then point app at the restored DB. |
| Cert renewal failing | Check `docker logs telecom_caddy`. ACME wants port 80 reachable. Verify Caddyfile + DNS still resolve to 34.14.91.27. |

## DNS (Hostinger)

| Type | Name | Value |
|------|------|-------|
| A    | api  | 34.14.91.27 |
| A    | @    | 34.14.91.27 |
| A    | www  | 34.14.91.27 |
| CNAME| app  | (Cloudflare Pages target, once frontend is deployed) |

After DNS propagates, Caddy auto-issues Let's Encrypt certs for all three on port 80.

## CI/CD

Push to `main` → `CI Pipeline` runs unit + integration tests → `Deploy to Production VM` waits for `build-and-test` to be green, then builds linux/amd64 image, pushes to Artifact Registry, SSHes via IAP and rolls the `app` container.

Manual deploy: GitHub → Actions → "Deploy to Production VM" → Run workflow.

## Costs (approx, /mo)

| Item | $ |
|------|---|
| e2-medium VM (730 hrs)       | 25 |
| pd-balanced 30GB boot disk   |  3 |
| pd-ssd 20GB data disk        |  3 |
| Static external IP           |  3 |
| Snapshots (~10GB compressed) |  1 |
| GCS backups (Nearline)       | <1 |
| Artifact Registry storage    | <1 |
| Secret Manager (3 secrets)   | <1 |
| Egress + misc                | ~3 |
| **~** | **~40** |
