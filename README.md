# Zidata Hub

NestJS backend for a slim data-bundle reseller / checkout platform. Customer
+ super-admin tiers only. No agents, no automated supplier fulfillment, no SMS.

## Stack

- NestJS 11 (TypeScript, Express adapter)
- PostgreSQL + TypeORM 0.3 (versioned migrations)
- Redis (cache + Bull queue for outbound email)
- Paystack (payments + webhook)
- Google OAuth + RS256 JWT
- Nodemailer (templated transactional email — welcome, password reset, MFA OTP)

## Modules

| Module | Responsibility |
|---|---|
| `auth` | register / login / refresh / logout / Google OAuth / forgot+reset password / MFA email OTP |
| `users` | profile + saved recipients (phone-number bookmarks) |
| `catalog` | public bundle listing |
| `orders` | guest checkout, customer create / list / cancel / pay-from-wallet, receipt HTML |
| `payments` | Paystack initialize + webhook (flips order to PAID) |
| `wallet` | balance + ledger for customers (refund credit only, no deposits) |
| `notifications` | email-only template renderer + SMTP sender |
| `audit` | append-only audit log |
| `admin` | super-admin surface — orders, refunds, bundles, users, analytics, treasury, settings, pricing matrix |

## Roles

- `guest` — no account; can place a one-shot order and pay via Paystack
- `customer` — registered end-user
- `super_admin` — internal staff

## Order lifecycle

`PENDING_PAYMENT → PAID` is the success path. Terminal states are `PAID`,
`REFUNDED`, `CANCELLED`, `EXPIRED`. There is no fulfillment/provisioning
step — orders end at `PAID`.

## Environment

See `.env.example` for the full list. Highlights:

| Key | Notes |
|---|---|
| `DB_HOST/PORT/USERNAME/PASSWORD/DATABASE` | PostgreSQL connection |
| `REDIS_HOST/PORT/PASSWORD` | Redis (cache + Bull queue) |
| `JWT_PRIVATE_KEY_PATH` / `JWT_PUBLIC_KEY_PATH` | RS256 keypair (PEM) |
| `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` / `PAYSTACK_WEBHOOK_SECRET` | Paystack credentials |
| `PAYSTACK_CALLBACK_URL` | Frontend return URL after Paystack hosted checkout |
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | Google OAuth |
| `SMTP_HOST/PORT/USER/PASS/FROM` | SMTP relay for transactional email |
| `MFA_OTP_EXPIRY_SECONDS` | MFA OTP TTL (default 300s) |
| `DEV_OTP_LOG_FALLBACK` | Print MFA OTPs to the server log in non-prod when SMTP is unreachable |

## Commands

```bash
npm install
npm run migration:run      # apply migrations
npm run seed               # create the super-admin user
npm run start:dev          # dev server with reload
npm run build              # compile TypeScript
npm run lint               # eslint --fix
npm test                   # unit tests
```

## Background work

A single Bull queue (`notifications`) handles outbound email so request
handlers never block on SMTP latency. No fulfillment / supplier polling
crons exist in this build.
