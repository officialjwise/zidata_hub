# Production deploy checklist

Run through this before flipping `NODE_ENV=production` on any environment
that takes real traffic. Items marked **BLOCKING** will fail the app at boot
or cause guaranteed data loss / credential leakage if skipped.

## 1. Secrets & environment

- [ ] **BLOCKING** — `.env` populated from `.env.example`; every value marked
  `CHANGE_ME` replaced.
- [ ] **BLOCKING** — `DB_PASSWORD` and `REDIS_PASSWORD` are high-entropy (≥ 24 chars).
- [ ] **BLOCKING** — `WEBHOOK_SIGNING_KEY` is ≥ 32 chars of high-entropy random
  bytes. Generate with `openssl rand -base64 48 | head -c 48`.
- [ ] **BLOCKING** — Fresh JWT RSA keys per environment:
  `openssl genpkey -algorithm RSA -out keys/private.pem -pkeyopt rsa_keygen_bits:2048`
  then `openssl pkey -in keys/private.pem -pubout -out keys/public.pem`.
  Do NOT reuse dev keys in production.
- [ ] **BLOCKING** — `JESTDATAPLUG_API_BASE_URL` MUST be `https://…`. The app
  refuses to boot otherwise — protects against cleartext credential shipping.
- [ ] **BLOCKING** — `JESTDATAPLUG_API_KEY` + `JESTDATAPLUG_API_SECRET` set;
  the app refuses to boot if either is missing/empty.
- [ ] `DB_SSL=true` against a managed Postgres with TLS in transit.
- [ ] `CORS_ORIGINS` lists exactly the frontends that should reach the API
  (no wildcards in production).
- [ ] Paystack keys are `sk_live_…` / `pk_live_…`, not `sk_test_…`.
- [ ] Paystack webhook URL pasted into the Paystack dashboard
  (`https://yourdomain/api/v1/payments/webhooks/paystack`).
- [ ] `PAYSTACK_WEBHOOK_SECRET` matches the dashboard value byte-for-byte.

## 2. Database

- [ ] Migrations applied: `npm run migration:run` (all 7 should be reported).
- [ ] Admin user seeded: `npm run seed` (idempotent — safe to re-run).
- [ ] Daily logical backups configured at the Postgres layer.
- [ ] `synchronize: false` confirmed in `src/config/database.config.ts`
  (already the default — schema changes only via migrations).

## 3. Supplier integration (JestDataPlug)

- [ ] Supplier account active — `contact support@jhuxtelloitech.com`.
- [ ] After boot, hit `GET /api/v1/admin/supplier/profile` (super-admin JWT)
  and confirm `{healthy: true, role: 'reseller', status: 'active'}`. A
  `{healthy: false}` response means credentials are wrong or supplier is
  unreachable — do NOT cut traffic over until this is green.
- [ ] Initial catalogue sync: `POST /api/v1/admin/supplier/sync-bundles` once,
  then review each inserted bundle's prices via `PATCH /api/v1/admin/bundles/:id`
  (defaults are cost × 1.15 retail / cost × 1.05 agent — adjust to your margin).
- [ ] Top up the JestDataPlug wallet sufficiently for expected traffic.
  Monitor via `GET /api/v1/admin/supplier/balance`.

## 4. Security hardening

- [ ] Rate limits in `app.module.ts` reviewed for your traffic profile
  (defaults: 20 auth / 50 orders / 500 general per minute per IP).
- [ ] `helmet` middleware is enabled (it is, in `main.ts`) — leave it on.
- [ ] CSP is enabled in production (no Swagger UI in prod → no CSP relaxation).
- [ ] HTTPS termination in front of the app (nginx / load balancer);
  the app trusts `X-Forwarded-*` only behind a known proxy.
- [ ] Webhook signature secrets (Paystack inbound + outbound agent webhooks)
  rotated on a regular cadence; rotation procedure documented for ops.
- [ ] Container runs as non-root (verify with `docker exec … whoami`).
- [ ] OS-level firewall: only 80/443 exposed; Postgres + Redis NOT reachable
  from the public internet.

## 5. Observability

- [ ] Structured logs shipped to a queryable store (Datadog/CloudWatch/Loki).
- [ ] OpenTelemetry endpoint configured if you're using the included
  `@opentelemetry/*` packages.
- [ ] Dashboard tile fed by `GET /api/v1/admin/ops/summary` for at-a-glance
  refund/commission/webhook-delivery counts.
- [ ] Alert: `webhook_deliveries WHERE status='exhausted'` > 0 (a delivery
  that exhausted its retry budget needs operator attention).
- [ ] Alert: JestDataPlug balance below threshold — orders will start failing
  with "Insufficient wallet balance" if not topped up.

## 6. Tests before cut-over

- [ ] `npm run test:cov` passes (55 unit tests at last count).
- [ ] `npm run test:e2e` passes against a real Postgres + Redis with the
  full migration set applied (49 e2e tests at last count).
- [ ] `npm run seed:agent` against staging produces an API key; then
  manually run through the agent flow in Postman against staging.

## 7. Operational hand-off

- [ ] Postman collection imported into the ops team's workspace
  (`Telecom_Fintech_Complete.postman_collection.json`).
- [ ] Runbook for: insufficient supplier balance, exhausted webhook
  deliveries, a customer disputes a refund, a customer reports a
  bundle they paid for but never received.
- [ ] On-call rotation defined.
- [ ] Rollback procedure: previous container image tag pinned and
  documented; database migrations have working `down()` methods
  (most do; a few are intentionally non-reversible — flagged in
  the migration headers).

## What boots-but-misbehaves looks like

A few failure modes that do NOT prevent boot but WILL surprise you:

- **Supplier creds rotated but `.env` not updated** → app boots, every
  order eventually fails after retries. Pre-empt with the
  `GET /admin/supplier/profile` smoke check above.
- **Webhook signing key changed without re-encrypting** → existing agent
  webhooks fail to decrypt their signing secret. Outbound deliveries land
  in `webhook_deliveries.status='exhausted'`. Re-encrypt or have agents
  re-create their subscriptions.
- **Paystack webhook secret mismatch** → all inbound webhook calls return
  401 from `PaystackWebhookGuard`. Order payments never confirm. The
  5-minute reconciliation cron is the safety net — but expect customer
  complaints within minutes.
