# Zidata Hub — project notes

Slim NestJS backend. Customer + super-admin only.

## Roles

- `guest`
- `customer`
- `super_admin`

There is no `agent` role and no automated supplier fulfillment in this build.

## Modules

`auth`, `users`, `catalog`, `orders`, `payments`, `wallet`, `notifications`,
`audit`, `admin`.

## Order lifecycle

`PENDING_PAYMENT → PAID` is the terminal success path. Other terminal states:
`REFUNDED`, `CANCELLED`, `EXPIRED`. No fulfillment / provisioning step.

## Wallet

Customer-only. Refund credit only — no funding/deposits. Ledger is append-only.

## Notifications

Email-only via SMTP. No SMS.

## Database

Single squashed migration at `src/database/migrations/1700000000000-InitialSchema.ts`.
