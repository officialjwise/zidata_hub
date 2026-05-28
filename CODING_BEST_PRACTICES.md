# Telecom Fintech Backend – Industry Standard Coding, DSA & RESTful API Best Practices

**Purpose**: This document defines the non-negotiable standards for the entire codebase. Every file generated must comply 100%.

## 1. General Coding Standards
- Follow Clean Architecture principles inside the modular monolith.
- SOLID, DRY, KISS, YAGNI.
- Descriptive naming: `createOrderWithIdempotencyCheck`, never `create`.
- No `any` type — strict TypeScript only.
- All functions must be async where I/O occurs.
- Maximum 80 characters per line, proper formatting (Prettier + ESLint enforced).
- Comments only for complex business logic or non-obvious decisions.

## 2. RESTful API Design Principles (Strict)
- Resources are nouns in plural form (`/orders`, `/bundles`, never `/create-order`).
- Use correct HTTP verbs: GET (read), POST (create), PATCH (partial update), PUT (full replace), DELETE.
- Versioning in URL: `/api/v1/...`
- Consistent response envelope: `{ success: boolean, data: any, message?: string }`
- Pagination: always return `{ page, limit, total, data }` for list endpoints.
- Filtering/sorting via query params (`?network=MTN&type=data&sort=amount:desc`).
- Status codes: 200 (OK), 201 (Created), 400 (Bad Request), 401/403 (Auth), 404 (Not Found), 409 (Conflict), 429 (Rate Limit), 500 (Server Error).
- No business actions in URL (use POST /orders with payload).
- HATEOAS not required, but include self/related links where useful.
- Rate limiting on all endpoints (`@nestjs/throttler`).

## 3. Performance & DSA Practices (Critical for Fintech Scale)
- **Caching**: Use Redis for all read-heavy data (bundles, user profile). TTL 5–60 min. Invalidate on write.
- **Distributed Locking**: Redis SET NX EX for fulfillment, idempotency checks.
- **Idempotency**: Redis key + DB unique constraint fallback. 24h TTL.
- **Database Performance**:
  - Composite indexes on every filter + sort combination used in queries.
  - SELECT only required columns (never `*` in services).
  - Use query builder + relations carefully to avoid N+1.
  - Row-level locking (`pessimistic_write`) for money-related updates.
  - Native PostgreSQL ENUMs and TIMESTAMPTZ.
- **Async & Background Jobs**: Long-running operations (fulfillment, notifications) must be fire-and-forget or queued.
- **DSA Choices**:
  - O(1) lookups: Redis hash/set for provider registry and idempotency.
  - Batch operations where possible.
  - Avoid nested loops in hot paths.
  - Exponential backoff + jitter for retries.
- **Memory & Resource**: Never leak connections. Use connection pooling (TypeORM + ioredis).

## 4. Security Best Practices (Fintech Mandatory)
- All sensitive routes protected by JWT guard + role guard.
- Webhook guard validates HMAC-SHA512 signature.
- Never log full request bodies or secrets.
- Passwords hashed with Argon2 (memory-hard, GPU-resistant algorithm).
- CORS strictly defined.
- Helmet middleware + cookie-parser (httpOnly, secure, sameSite).
- Input validation on every DTO (class-validator).
- No hardcoded secrets — ConfigModule only.
- Audit log every state-changing action.

## 5. Error Handling & Logging
- Global HttpExceptionFilter for consistent error format.
- Never swallow errors — log with correlation ID and context.
- Structured logging (NestJS Logger + correlation-id middleware).
- Production: hide stack traces.

## 6. Database & ORM Rules
- Migrations only (no synchronize).
- updated_at trigger in every migration.
- Decimal for money.
- RESTRICT on foreign keys.
- Transactions for all financial updates.

## 7. Code Quality & Maintainability
- Dependency injection everywhere.
- Feature modules are self-contained.
- DTOs for every request/response.
- Swagger documentation on every endpoint.
- No circular dependencies.
- Seed data for development.

## 8. Testing Mindset (Prepare for future)
- Every service method must be unit-testable.
- Integration tests for controllers + DB.
- E2E for critical flows (order → payment → fulfillment).

**Compliance**: Any file that violates these rules must be rejected and rewritten. These practices ensure reliability, security, auditability, and performance at fintech scale.