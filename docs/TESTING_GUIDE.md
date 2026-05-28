# Typhonic Data Hub — Testing Guide

End-to-end testing checklist for the Typhonic Data Hub platform. This guide
assumes the database has been reset to the 3 named accounts. Every flow below
maps to a feature; if anything fails, the bug section at the bottom tells you
where to file it.

---

## Pre-flight

### Required services running

```bash
# 1. PostgreSQL (port 5555) + Redis (port 6380) — typically already running
docker compose ps     # or however you bring up infra

# 2. Backend (port 3000)
cd /Users/phill/Desktop/telecom-fintech
npm run start:dev

# 3. Frontend dashboard (port 8080)
cd frontend
bun run dev

# 4. Zudoku API docs (port 9000) — only if testing the docs portal
cd frontend/api-docs
npm install   # first time only
npm run dev
```

### Seeded accounts

| Role        | Email                              | Password   |
| ----------- | ---------------------------------- | ---------- |
| Super admin | `danielamoakokodua698@gmail.com`   | `Amoako@21`|
| Agent       | `officialjwise20@gmail.com`        | `Amoako@21`|
| Customer    | `jwisetechsolutions@gmail.com`     | `Amoako@21`|

Super admin has MFA enabled — you'll need access to the email to log in.

### Environment flags worth knowing

- `FULFILLMENT_DRY_RUN=true` (in `.env`) — supplier calls are short-circuited
  with synthetic success. Set this for safe end-to-end testing so you never
  burn real supplier credit. Set to `false` (or remove) to test real supplier
  fulfillment.
- `PAYSTACK_*` keys are in test mode — no real money moves.

---

## A. Public site + auth

### A.1 — Homepage CTA reflects auth state

1. Open `http://localhost:8080/` in a private window.
2. Top right shows **Sign in** and **Get started**.
3. Log in as super admin.
4. Return to `/`.
5. **Expect**: top right collapses to a single **Dashboard** button.
6. Click it. **Expect**: routes to `/admin`.
7. Repeat steps 3-6 as the agent. **Expect**: button routes to `/agent`.
8. Repeat as customer. **Expect**: button routes to `/dashboard`.

### A.2 — Login

1. `/login` → enter agent credentials.
2. **Expect**: redirects to `/agent`.
3. Sign out from the agent sidebar.
4. **Expect**: redirects to `/login` (or `/`).

### A.3 — Registration

1. `/register` → create a fresh customer account with a real email.
2. **Expect**: OTP sent to the email. Verify.
3. Land on `/dashboard`.

---

## B. Customer flow (registered)

### B.1 — Buy data, pay with Paystack (test mode)

1. Log in as the customer.
2. `/dashboard/buy` → pick MTN → pick **1GB** → enter your test phone (e.g. `0244000011`).
3. Choose **Pay with Paystack**.
4. **Expect**: redirect to Paystack checkout.
5. Use a Paystack test card (e.g. `4084 0840 8408 4081`, CVV `408`, any future date).
6. **Expect**: redirected to `/payments/success?reference=…`.
7. The page polls and shows the order status flipping `paid → fulfilling → fulfilled`.

### B.2 — Wallet retry credit (no deposit)

1. As the customer, `/dashboard/wallet`.
2. **Expect**: NO top-up form. Page explains "Customers don't deposit directly."
3. Ledger shows refunds/retry credits (if any).

### B.3 — Saved recipients

1. `/dashboard/recipients` → add a recipient.
2. Go back to `/dashboard/buy`. **Expect**: recipient appears in the picker.

### B.4 — Transactions list + receipt download

1. `/dashboard/transactions` → click any fulfilled order.
2. **Expect**: detail page renders with status, amount, recipient, reference.
3. Click **Download receipt**. **Expect**: HTML receipt downloads.

---

## C. Guest checkout

### C.1 — Buy from `/shop/MTN` without an account

1. **Sign out** (or use an incognito window).
2. `/shop/MTN` → pick **1GB** → enter phone + email.
3. **Expect**: order created via `POST /orders/guest/checkout`, redirected to Paystack.
4. Pay with test card.
5. Land on `/payments/success` → status flips to `fulfilled`.

### C.2 — Size search

1. On `/shop/MTN`, type `5` in the **Search by size** input.
2. **Expect**: filters to MTN 5GB.
3. Type `1` with **Telecel** selected.
4. **Expect**: hint "1GB isn't sold for this network" + closest matches shown.

---

## D. Agent flow (reseller)

### D.1 — Wallet top-up via Paystack

1. Log in as the agent → `/agent/wallet`.
2. Enter `50` in the top-up form → **Continue to Paystack**.
3. Pay with test card.
4. **Expect**: wallet balance increases by ₵50 within ~5 seconds (webhook arrives).

### D.2 — Place a live order for a customer

1. `/agent/buy` → MTN → pick **1GB** → enter customer phone `0244000011`.
2. **Expect**: "Your cost" shows the agent-tier price.
3. Confirm purchase.
4. **Expect**: toast "Order placed". Wallet debits the agent-tier price.
5. `/agent/transactions` shows the new order with `fulfilled` status.

### D.3 — Per-agent pricing override (admin → agent)

1. Log in as super admin → `/admin/agents` → click the agent.
2. Scroll to **Per-agent pricing overrides** → add an override:
   - Bundle: MTN 1GB
   - Custom agent price: `2.50`
3. Save.
4. Switch back to the agent account → `/agent/buy` → MTN 1GB.
5. **Expect**: "Your cost" now shows ₵2.50 instead of the default.

### D.4 — Commission accrual

1. After placing an agent order, `/agent/commission`.
2. **Expect**: a new commission ledger entry, status `pending` or `paid`.
3. No "Withdraw earnings" button (removed per spec — commissions stay in the
   wallet).

---

## E. Admin flow

### E.1 — Dashboard

1. Log in as super admin → `/admin`.
2. **Expect**: 4 headline KPIs + 5 channel KPIs visible, each a distinct color.
3. Revenue trend bar chart renders (empty bars if no orders yet — that's
   expected).
4. Revenue-by-network pie renders once orders exist.

### E.2 — Treasury

1. `/admin/treasury`.
2. **Expect**: Gross revenue, supplier cost, gross margin, net profit cards.
3. NO Paystack balance card (removed per spec).
4. Refunds & adjustments section shows refunded amount.

### E.3 — Settings: change pricing

1. `/admin/settings` → **Pricing engine** card.
2. Change MTN retail to `6.50`.
3. Click **Save & resync catalog**.
4. **Expect**:
   - Success toast: "Pricing updated. Catalog re-synced with strict linearity."
   - Live preview updates: 1GB ₵6.50, 2GB ₵13.00, etc.
5. Open `/admin/bundles` → MTN 1GB shows ₵6.50.

### E.4 — Sandbox vs live order separation

1. From an agent's sandbox key, place a sandbox order (see section F).
2. `/admin/transactions` → **Live** tab is default. **Expect**: no sandbox
   order visible.
3. Click **Sandbox** tab. **Expect**: only the sandbox order, with the
   amber "sandbox" badge on its reference.
4. Click any order's reference. **Expect**: order details page loads with
   fulfillment, payment (or "Sandbox — no Paystack"), refunds, audit trail.
5. Return to `/admin`. **Expect**: KPI counts exclude sandbox orders.

### E.5 — Customers page

1. `/admin/users` (labeled "Customers").
2. **Expect**: only the customer role appears. Super admin and agent are
   filtered out. Verified column shows clean pill icons (Mail + Check / X).

### E.6 — Agent details + pricing

1. `/admin/agents` → click any agent.
2. **Expect**: profile + wallet + recent orders (filtered to this agent only).
3. Scroll to **Per-agent pricing overrides** → add/remove entries.

### E.7 — Refund a stuck order

1. Find an order with status `fulfillment_failed` (if any).
2. Open its detail page.
3. **Expect**: the audit trail shows the failure event. The auto-refund
   should already be in the refunds list. If not, the reconcile endpoint
   can be called manually:
   ```bash
   curl -X POST http://localhost:3000/api/v1/admin/orders/<order-id>/reconcile \
     -H "Authorization: Bearer <admin jwt>"
   ```

---

## F. Agent API + sandbox

### F.1 — Mint a sandbox API key

1. As agent, `/agent/api` → **Sandbox** tab → enter label "Local test" → **Create key**.
2. **Expect**: plaintext `ak_test_…` token shown ONCE. Copy it.
3. Refresh the page. **Expect**: token never shown again; only prefix.

### F.2 — Run a sandbox recipe

1. `/agent/sandbox` → paste the `ak_test_…` key.
2. Pick **"Place an order (will succeed)"** → click **Send request**.
3. **Expect**: HTTP 201, response shows `referenceCode: "SBX-…"`, `status: "fulfilled"`.

### F.3 — Deterministic failure path

1. Same playground → pick **"Place an order (will fail)"**.
2. **Expect**: order created with `status: "fulfillment_failed"` (phone ends `0000`).

### F.4 — Guard against live keys

1. Paste an `ak_live_…` key into the sandbox playground.
2. Try to send a request.
3. **Expect**: error banner refusing to send — "That looks like a live key."

### F.5 — Mint + use a live API key

1. `/agent/api` → **Live** tab → mint a key.
2. From a terminal:
   ```bash
   curl -X POST http://localhost:3000/api/v1/agent/orders \
     -H "x-api-key: ak_live_..." \
     -H "Content-Type: application/json" \
     -d '{
       "bundleId": "<some-bundle-uuid>",
       "phoneNumber": "0244000011",
       "idempotencyKey": "'"$(uuidgen)"'"
     }'
   ```
3. **Expect**: HTTP 201, real wallet debit, real fulfillment (or dry-run
   synthetic success if `FULFILLMENT_DRY_RUN=true`).

### F.6 — Idempotency replay

1. Repeat the same curl with the **same** `idempotencyKey`.
2. **Expect**: the same order is returned. Wallet not debited again.

---

## G. API usage analytics

### G.1 — Verify the request log fills

1. After running a few recipes in F, go to `/agent/usage`.
2. **Expect**:
   - "Total calls · 7d" reflects your requests.
   - Live vs sandbox split visible.
   - Top endpoints shows `GET /agent/me`, `POST /agent/orders`, etc.
   - Daily bar chart has a stack for today.
   - Recent requests table lists each call with status code, latency,
     method, mode badge.

### G.2 — Filter by mode

1. Click the **Sandbox** tab in Recent requests.
2. **Expect**: only sandbox traffic shown.

---

## H. Webhooks + simulator

### H.1 — Subscribe a webhook

1. `/agent/webhooks` → fill in:
   - URL: `https://webhook.site/<your-uuid>` (get one at
     <https://webhook.site>)
   - Events: tick `purchase.success`, `purchase.failed`.
2. Save.
3. **Expect**: success toast + plaintext signing secret shown ONCE. Copy it.

### H.2 — Fire a simulated event

1. Same page → **Webhook simulator** panel.
2. Pick your subscription and `purchase.success`.
3. Click **Send**.
4. Within a few seconds, check `webhook.site`.
5. **Expect**: an incoming POST with:
   - Header `X-Telecom-Signature: t=...,v1=...`
   - Body containing `_simulated: true` and `event_id: "sim:..."`.

### H.3 — Replay a failed delivery

1. In Recent deliveries, find one with status `retrying` or `exhausted`.
2. Click **Replay**.
3. **Expect**: status flips to `pending`, fires on the next dispatcher tick
   (~10s).

### H.4 — Verify signature offline

```ts
import crypto from "node:crypto";

function verify(body: string, header: string, secret: string) {
  const [tsKv, sigKv] = header.split(",");
  const ts = tsKv.split("=")[1];
  const sig = sigKv.split("=")[1];
  const expected = crypto.createHmac("sha256", secret)
    .update(`${ts}.${body}`).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
```

Plug in the body + `X-Telecom-Signature` value + your subscription's secret.
**Expect**: `true`.

---

## I. Developer portal (Zudoku)

### I.1 — Launch the portal

1. In a separate terminal:
   ```bash
   cd /Users/phill/Desktop/telecom-fintech/frontend/api-docs
   npm run dev
   ```
2. **Expect**: prints `🚀 Typhonic Data Hub Portal: http://localhost:9000/api-docs`.

### I.2 — Navigate

1. From the agent dashboard sidebar, click **API docs ↗**.
2. **Expect**: opens `http://localhost:9000/api-docs/...` in a new tab.
3. The portal shows: Introduction, Authentication, Quickstart, Sandbox,
   Concepts (idempotency, webhooks, order-lifecycle, errors, rate-limits),
   Migration, and the auto-generated **API reference** under "All endpoints".

### I.3 — Verify branding

- Header title: **Typhonic Data Hub Developer Portal**.
- No references to "ZibiData" anywhere.

---

## J. End-to-end smoke (10 minutes)

If you just want to verify the platform works after a deploy:

1. Public homepage loads, CTAs work (A.1).
2. Customer can log in + buy a bundle via Paystack test card (B.1).
3. Guest checkout from `/shop/MTN` works (C.1).
4. Agent can top up wallet + buy for a customer (D.1, D.2).
5. Admin sees the new order in `/admin/transactions` (live tab) + on the
   dashboard.
6. Mint a sandbox API key + place a sandbox order via `/agent/sandbox`
   (F.1, F.2).
7. Sandbox order appears under the **Sandbox** tab on `/admin/transactions`,
   NOT in the **Live** tab, NOT in admin KPIs.
8. Webhook simulator fires + delivers to webhook.site (H.2).

If any step fails, see the next section.

---

## K. Known issues + quick fixes

| Symptom                                            | Likely cause                       | Fix |
| -------------------------------------------------- | ---------------------------------- | --- |
| "Failed to fetch" in sandbox playground            | Backend not restarted post-CORS    | Restart backend |
| Settings save shows no toast                       | CORS or Toaster not mounted        | Restart backend, hard-refresh frontend |
| `/admin/monitoring` "This page didn't load"        | Stale frontend bundle              | Hard-refresh (Cmd-Shift-R) |
| `/wallet/deposit` returns 403                      | Customer trying to use agent-only endpoint (correct behavior) | Use `/agent/wallet` if you're an agent |
| Treasury supplier cost = ₵0.00                     | No completed live orders yet       | Place a live order then refetch |
| Agent details page won't load                      | Stale browser cache                | Hard-refresh; if it persists, check browser console for the actual error |
| Order shows `fulfillment_failed` but supplier looks healthy | Retry budget exhausted before supplier responded | Use `POST /admin/orders/:id/reconcile` |
| Zudoku 500 errors on first dev run                 | React version mismatch             | `cd frontend/api-docs && rm -rf node_modules && npm install` |

---

## L. Reset to a clean state

```sql
-- WIPE EVERYTHING except the 3 named users + system_settings.
-- Run as postgres user, port 5555.
BEGIN;
TRUNCATE
  orders, payments, fulfillments, refunds,
  wallet_ledger, wallets, wallet_deposits,
  audit_logs, bundles,
  agents, agent_api_keys, agent_bundle_prices,
  agent_webhook_subscriptions, agent_payouts,
  commissions, webhook_deliveries, saved_recipients,
  api_request_logs
RESTART IDENTITY CASCADE;
DELETE FROM users
  WHERE email NOT IN (
    'danielamoakokodua698@gmail.com',
    'officialjwise20@gmail.com',
    'jwisetechsolutions@gmail.com'
  );
COMMIT;
```

Then re-seed the agent row + wallets:

```sql
BEGIN;
INSERT INTO agents (user_id, business_name, business_phone, status, tier, commission_rate)
SELECT u.id, 'Daniel Amoako Kodua', u.phone_number, 'active', 'bronze', 0.05
FROM users u WHERE u.email = 'officialjwise20@gmail.com';

INSERT INTO wallets (user_id, kind, balance, currency)
SELECT u.id, 'agent', 0, 'GHS'
FROM users u WHERE u.email = 'officialjwise20@gmail.com';

INSERT INTO wallets (user_id, kind, balance, currency)
SELECT u.id, 'customer', 0, 'GHS'
FROM users u WHERE u.email = 'jwisetechsolutions@gmail.com';
COMMIT;
```

Then resync the supplier catalog from the dashboard's Settings → Supplier card
(or by running `npx ts-node scripts/sync-supplier.ts`).
