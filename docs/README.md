# API documentation

This directory is the home of the OpenAPI specification consumed by the
Zudoku documentation site.

## What's in here

- `openapi.json` — auto-generated OpenAPI 3.0 spec for the entire API
  surface (auth, orders, payments, wallet, catalog, agents, admin).
  Produced from `@nestjs/swagger` decorators on the live module graph,
  so the spec exactly matches the running code.

## Why not Swagger UI?

Per product spec (2026-05-17): the platform serves API documentation via
[Zudoku](https://zudoku.dev), not Swagger UI. The backend therefore
**does not mount any `/docs` UI route** — it only emits the OpenAPI JSON.

The Zudoku site itself is a separate static project (typical setup:
sibling repo or directory). Point its `apis` config entry at this file
and ship the bundled HTML to your static host of choice.

## Regenerating the spec

Two paths:

1. **On every `npm run start:dev` boot** — main.ts writes the spec
   automatically in non-prod environments.

2. **Standalone** — useful for CI:

   ```bash
   npm run docs:generate
   ```

   This boots the NestJS module graph headlessly (no HTTP listen),
   serialises the OpenAPI document, writes it to `docs/openapi.json`,
   and exits.

The script needs the same env vars as `npm run start` (DB + Redis
connectivity), because the module graph instantiates services on boot.
In CI, run it after `npm ci && npm run build` against a throwaway DB
or with `synchronize: false` and the prod migration set applied.

## Hooking up Zudoku

Minimal Zudoku config (in the docs site project, not here):

```ts
// zudoku.config.ts
import type { ZudokuConfig } from 'zudoku';

const config: ZudokuConfig = {
  topNavigation: [{ id: 'api', label: 'API Reference' }],
  apis: {
    type: 'file',
    input: '../telecom-fintech/docs/openapi.json',
    navigationId: 'api',
  },
};

export default config;
```

Authentication blocks to add to the Zudoku site:
- `Authorization: Bearer <jwt>` for dashboard / customer endpoints
- `x-api-key: ak_live_…` for agent API endpoints (`/agent/*`)
- `X-Paystack-Signature` for the inbound Paystack webhook (informational
  — not for end-user consumption)
