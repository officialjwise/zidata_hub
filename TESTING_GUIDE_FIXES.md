# Testing Guide — Auth, Sandbox, Webhook & Security Fixes

This guide walks through verifying the fixes shipped in the May 2026 hardening
pass. Run each section end-to-end before signing off a release.

## 0. Prereqs

- Backend running on `localhost:3000` (`npm run start:dev`)
- Frontend running on `localhost:8080` (`cd frontend && bun dev`)
- A super-admin user, an agent user, and a customer user seeded
- Postman collection `Telecom_Fintech_v5.postman_collection.json` loaded

---

## 1. Auth & route-guard testing

### 1.1 Deep-link a protected route while signed out

1. Sign out of the dashboard.
2. Paste each of these URLs directly into the browser:
   - `/admin`
   - `/dashboard`
   - `/agent`
   - `/dashboard/transactions/<any-uuid>`
   - `/admin/transactions/<any-uuid>`
   - `/admin/agents/<any-uuid>`
   - `/agent/transactions/<any-uuid>`

**Expected:** brief "Redirecting to sign in…" affordance, then a clean
redirect to `/login?redirect=/<original-path>`. After sign-in you land on
the originally-pasted page (or the role default if the path was unsafe).

**Regression watch:** previously these hung on the preloader with
`TypeError: Cannot convert object to primitive value` in the console — the
guard was concatenating TanStack Router's parsed `search` object as a
string. Fixed in `RequireAuth.tsx`.

### 1.2 Redirect safety

Try `/login?redirect=https://evil.example.com/` and `/login?redirect=//evil`.

**Expected:** redirect param is ignored; user lands on their role's default
page after sign-in. Only same-origin `/`-prefixed paths are honored.

### 1.3 Per-role gating

Sign in as a customer, then paste `/admin`.

**Expected:** "Access restricted" panel with a "Back to home" button. No
crash, no infinite loader.

---

## 2. API response security audit

### 2.1 Agent API keys never leak `keyHash`

```bash
# Sign in as an agent and capture the JWT.
curl -s http://localhost:3000/api/v1/me/agent/api-keys \
  -H "Authorization: Bearer $JWT" | jq
```

**Expected response shape (each key):**
```json
{
  "id": "...",
  "agentId": "...",
  "name": "Production server",
  "prefix": "ABCD1234",
  "scopes": [],
  "status": "active",
  "isSandbox": false,
  "lastUsedAt": null,
  "expiresAt": null,
  "revokedAt": null,
  "createdAt": "2026-05-23T..."
}
```

**Forbidden:** any of `keyHash`, `key_hash`, `secret`, `secretEncrypted`.

Re-run against `GET /api/v1/agents/<agentId>/api-keys` as super-admin.
Same expected shape.

### 2.2 Webhook subscriptions never leak `secretEncrypted`

```bash
curl -s http://localhost:3000/api/v1/me/agent/webhooks \
  -H "Authorization: Bearer $JWT" | jq
```

**Forbidden:** `secretEncrypted`, `secret_encrypted`.

The HMAC signing secret is only returned ONCE, at create-time, under the
`signingSecret` field.

---

## 3. Revoke API key — toast behaviour

1. Agent dashboard → API → Live tab.
2. Create a key, then click **Revoke** on it.
3. Watch the network tab: `OPTIONS → 204`, `DELETE → 204`, then a
   `GET /api-keys` refetch.

**Expected:**
- Success toast: "Key revoked."
- The key flips to the "Revoked" pill in the list.
- **No "Request Failed" toast at any point.**

**Regression watch:** the previous behaviour was a false error toast
followed by an eventual success — `api.ts` was throwing on empty-body
204 responses. Fixed to treat `res.ok && empty body` as `undefined` success.

---

## 4. Sandbox isolation

### 4.1 Sandbox orders do not appear in revenue / analytics

1. Issue a sandbox API key from the agent dashboard.
2. Place several sandbox orders via `POST /api/v1/agent/orders` with the
   `ak_test_…` key. Use mixed phone numbers — including some ending `0000`
   to deterministically fail.
3. Verify in admin:

   ```bash
   curl -s http://localhost:3000/api/v1/admin/analytics/by-channel \
     -H "Authorization: Bearer $ADMIN_JWT" | jq
   curl -s http://localhost:3000/api/v1/admin/analytics/timeseries?days=30 \
     -H "Authorization: Bearer $ADMIN_JWT" | jq
   curl -s http://localhost:3000/api/v1/admin/analytics/revenue \
     -H "Authorization: Bearer $ADMIN_JWT" | jq
   ```

**Expected:** sandbox orders contribute zero to `orders`, `revenue`,
`dataMb`, and any per-network/per-bundle breakdown.

### 4.2 Live vs sandbox UI tabs

Admin → Transactions:
- Toggle **Live** / **Sandbox** at the top — table re-queries with the
  appropriate `sandbox=true|false`.
- KPI cards above the table reflect only the selected mode.

Agent → API page also has a Live/Sandbox tab gate for keys.

### 4.3 Sandbox cleanup cron

Sandbox orders auto-purge after 10 minutes (cron runs every 5m).

1. Place a sandbox order.
2. Wait ~12-15 minutes.
3. Reload the agent transactions page.

**Expected:** the sandbox order has disappeared from history. (Live
orders are never touched.) Backend logs will show
`Cron: purged N stale sandbox order(s)`.

---

## 5. Webhook testing flow

### 5.1 Subscribe + simulate

1. Agent → Webhooks.
2. Add an endpoint (use `https://webhook.site/<uuid>` for inspection).
   Pick `purchase.success` + `purchase.failed`.
3. Click **Copy** on the one-time signing secret and stash it.
4. Use the **Webhook simulator** panel: pick the subscription + event,
   click **Send**.

**Expected:** within ~5s, the request lands at `webhook.site` carrying
an `X-Telecom-Signature` header. Payload contains `_simulated: true` and
`event_id: sim:<uuid>`.

### 5.2 Delivery history + replay

Same page → **Recent deliveries**. A simulated delivery shows up with
status `delivered` (or `failed` / `retrying` if the endpoint timed out).

On a `retrying` / `exhausted` row, click **Replay** — backend resets the
delivery to `pending`, dispatcher picks it up on the next tick, status
toggles back through `delivered`/`failed`.

### 5.3 Admin visibility

Admin can inspect all agent webhook deliveries:

```bash
curl -s "http://localhost:3000/api/v1/admin/webhook-deliveries?limit=20" \
  -H "Authorization: Bearer $ADMIN_JWT" | jq
```

Filter via `status=delivered|failed|retrying|exhausted`, `event=...`,
`agentId=...`.

### 5.4 Field naming

Both `events` (preferred, frontend-aligned) and `eventTypes` (legacy
alias) are accepted on `POST /me/agent/webhooks`. The list endpoint
always returns `events`.

---

## 6. Role-matrix smoke test

For each role — guest, customer, agent, super-admin — verify:

| Surface                | Guest | Customer | Agent | Admin |
| ---------------------- | :---: | :------: | :---: | :---: |
| `/`                    |   ✓   |    ✓     |   ✓   |   ✓   |
| `/login`               |   ✓   |    ✓     |   ✓   |   ✓   |
| `/dashboard/*`         |   →   |    ✓     |   ✓   |  403  |
| `/agent/*`             |   →   |   403    |   ✓   |  403  |
| `/admin/*`             |   →   |   403    |  403  |   ✓   |
| `POST /agent/orders` (x-api-key) | n/a | n/a | ✓ | n/a |

`→` = redirected to `/login`. `403` = "Access restricted" panel.

---

## 7. Expected webhook payload examples

### purchase.success
```json
{
  "event": "purchase.success",
  "event_id": "evt_01H...",
  "data": {
    "order_id": "9f3...",
    "reference_code": "TXN-AB12CD",
    "amount": "5.00",
    "currency": "GHS",
    "network": "MTN",
    "phone_number": "0244000011",
    "bundle_id": "...",
    "fulfilled_at": "2026-05-23T12:34:56Z"
  }
}
```

### purchase.failed
```json
{
  "event": "purchase.failed",
  "event_id": "evt_01H...",
  "data": {
    "order_id": "9f3...",
    "reference_code": "TXN-AB12CD",
    "error": "Supplier rejected — INSUFFICIENT_UPSTREAM_BALANCE",
    "refunded_at": "2026-05-23T12:35:10Z"
  }
}
```

### wallet.updated
```json
{
  "event": "wallet.updated",
  "event_id": "evt_01H...",
  "data": {
    "direction": "credit",
    "amount": "10.00",
    "balance_after": "120.00",
    "category": "refund"
  }
}
```

Verify signature: `HMAC-SHA256(signingSecret, raw_body)` →
hex-encoded → compare against `X-Telecom-Signature`.

---

## 8. Sandbox lifecycle

```
agent.api-key (ak_test_*)
        │
        ▼
POST /agent/orders ── sandbox path ────►  order.is_sandbox = TRUE
        │                                  status = PAID → FULFILLED
        │                                  (no Paystack, no real supplier,
        │                                   no wallet movement)
        │
        │ phone ends 0000? → fulfillment_failed
        │
        ▼
WebhookEnqueue (purchase.success / purchase.failed)
        │
        ▼
[ 10 minutes later ]
        │
        ▼
fulfillment.cron → cleanupSandboxOrders → HARD DELETE
        │
        ▼
gone from orders table, history, transactions page
```

Sandbox orders:
- ✗ never appear in revenue, KPIs, timeseries, by-channel, by-network,
  by-bundle, top-agents
- ✗ never debit the agent's wallet
- ✗ never reach the real supplier (Jest Data Plug)
- ✓ DO exercise the full webhook dispatch + retry pipeline so integrations
  can be tested end-to-end

---

## 9. Troubleshooting

| Symptom | Most likely cause | Fix |
| --- | --- | --- |
| `/admin` hangs on preloader | Old build with the `loc.search` concat bug | Rebuild frontend; `RequireAuth.tsx` now serializes search safely |
| "Request Failed" toast on revoke, key actually revokes | `api.ts` throwing on 204 empty body | Update `api.ts` — empty-body 200/204 should return `undefined` |
| Sandbox revenue in admin charts | An analytics query missed `is_sandbox = false` | Add `.andWhere('o.is_sandbox = false')` (or `order.is_sandbox = false` per alias) |
| Webhook simulate returns 400 "Unknown event types" | Event string not in `WebhookEventType` enum | Use one of: `purchase.success`, `purchase.failed`, `wallet.updated` |
| Webhook `signingSecret` field is `undefined` on frontend | Backend returning legacy `secret` field | Service should return via `toPublicSubscription` + spread `signingSecret` |
| `redirect` query param ignored after login | Param wasn't same-origin `/`-prefixed | Expected — only same-origin paths honored to prevent open-redirect abuse |

---

## 10. CI checklist before merge

```bash
# Backend
npx tsc -p tsconfig.build.json --noEmit
npx jest --testPathPatterns="agents|admin|orders|auth"

# Frontend
cd frontend && npx tsc --noEmit
cd frontend && npx vitest run
```

All four commands must exit 0.
