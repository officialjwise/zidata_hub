# INSTRUCTIONS.md — Engineering Standards

This file defines the mandatory coding standards, architectural principles, and engineering practices for this project. Every contributor — human or AI — must follow these rules. No exceptions. If you are an AI coding assistant, read this file in full before writing any code.

---

## 1. TypeScript Standards

### Strict Mode

The project uses TypeScript strict mode. This means noImplicitAny, strictNullChecks, strictFunctionTypes, and strictPropertyInitialization are all enabled. Do not use `any` as a type. If you truly cannot type something, use `unknown` and narrow it with type guards. The only acceptable use of `any` is in third-party library type definitions you do not control.

### Naming Conventions

Files use kebab-case: `create-order.dto.ts`, `jwt-auth.guard.ts`, `phone-validator.ts`. Classes use PascalCase: `CreateOrderDto`, `JwtAuthGuard`. Interfaces use PascalCase prefixed with nothing — not `I` prefix: `TelecomProvider`, not `ITelecomProvider`. Methods and variables use camelCase. Constants use UPPER_SNAKE_CASE. Database columns use snake_case: `created_at`, `phone_number`, `reference_code`. Enum values use UPPER_SNAKE_CASE: `PENDING_PAYMENT`, `FULFILLMENT_FAILED`.

### Type Safety

Never cast with `as` to silence type errors. If you need to cast, it means the types are wrong — fix the types. Never use non-null assertion (`!`) unless you have a comment explaining exactly why the value is guaranteed to exist. Prefer discriminated unions over optional fields when a value's presence depends on another field. Use exhaustive switch statements with a `never` check in the default case for enum handling.

### Error Handling

Never catch errors silently. Every catch block must either handle the error meaningfully or re-throw it. Use NestJS's built-in exception classes (BadRequestException, NotFoundException, UnauthorizedException, ForbiddenException, ConflictException, InternalServerErrorException) with descriptive messages. Log errors with context using NestJS Logger — include the service name, method name, and relevant identifiers (order ID, user ID). Never expose internal error details (stack traces, SQL queries, file paths) to API consumers.

### Async/Await

Always use async/await, never raw Promises with .then/.catch. Never fire-and-forget an async operation without error handling — if you intentionally don't await something (like triggering fulfillment after payment), wrap it in a try-catch and log failures. Never use setImmediate or process.nextTick without a corresponding error handler.

---

## 2. NestJS Architecture Principles

### Module Boundaries

Each module owns its domain. The OrdersModule does not directly import the PaymentsModule's repository — it calls PaymentsService through dependency injection. Modules communicate through service interfaces, not by sharing database entities across module boundaries. If module A needs data from module B, module B exposes a service method for it.

### Dependency Injection

Use constructor injection exclusively. Never use property injection with @Inject() on class properties. Never use the ModuleRef to dynamically resolve dependencies — if you need it, your dependency graph is wrong. Avoid circular dependencies by extracting shared logic into a separate module that both depend on.

### Controller Responsibility

Controllers handle HTTP concerns only: parsing request parameters, calling services, and formatting responses. Controllers must not contain business logic, database queries, or conditional logic beyond basic input routing. If a controller method is longer than 10-15 lines, the logic likely belongs in a service.

### Service Responsibility

Services contain all business logic. A service method should do one thing. If a method does multiple things (validate, create, notify), it should orchestrate calls to smaller private methods or other services. Services are where transactions are opened, locks are acquired, and business rules are enforced.

### DTOs and Validation

Every request body, query parameter, and route parameter must be typed with a DTO class. Every DTO field must have class-validator decorators. Use @IsNotEmpty, @IsString, @IsUUID, @IsEmail, @IsEnum, @IsNumber, @Min, @Max, @Length, @Matches as appropriate. Use @IsOptional() for optional fields — never leave a field undecorated. Transform incoming values with class-transformer decorators like @Transform and @Type where needed. Every DTO must have Swagger decorators (@ApiProperty with description, example, and type).

---

## 3. RESTful API Design

### URL Structure

All endpoints are prefixed with /api/v1. Use nouns, not verbs: /orders not /createOrder, /bundles not /getBundles. Use plural nouns for collections: /orders, /users, /bundles. Use the resource ID for single items: /orders/:id or /orders/:referenceCode. Nest resources only one level deep: /users/:id/orders is acceptable, /users/:id/orders/:orderId/payments is too deep — use /payments/:id instead.

### HTTP Methods

GET for retrieval (never modifies state). POST for creating new resources or triggering actions (payment initialization, login). PATCH for partial updates (profile update, bundle toggle). DELETE for resource removal (soft delete only for financial entities). PUT is not used — PATCH with partial updates is clearer and more practical.

### Status Codes

200 for successful retrieval or update. 201 for successful resource creation (with the created resource in the body and a Location header). 204 for successful deletion with no response body. 400 for validation errors or malformed requests. 401 for missing or invalid authentication. 403 for valid authentication but insufficient permissions. 404 for resources that do not exist. 409 for conflicts (duplicate idempotency key, duplicate email on registration). 422 for requests that are syntactically valid but semantically wrong (trying to pay for an already-paid order). 429 for rate limit exceeded. 500 for unexpected server errors (these should be logged and investigated).

### Response Envelope

Every API response follows a consistent structure. Success responses include a success boolean (true), a data field containing the payload, and an optional message. Error responses include success (false), an error object with a machine-readable code (string, like VALIDATION_ERROR, ORDER_NOT_FOUND, DUPLICATE_IDEMPOTENCY_KEY), a human-readable message, and an optional details array for field-level validation errors. The global TransformInterceptor wraps all successful responses automatically. The global HttpExceptionFilter formats all errors.

### Pagination

All list endpoints support pagination via query parameters: page (default 1, minimum 1) and limit (default 20, minimum 1, maximum 100). Responses include a meta object with currentPage, itemsPerPage, totalItems, and totalPages. Use TypeORM's skip and take for pagination — calculate skip as (page - 1) * limit. Never return unpaginated lists of unbounded size.

### Filtering and Sorting

List endpoints accept filter parameters as query strings: /orders?status=fulfilled&network=MTN. Date range filtering uses after and before query parameters in ISO 8601 format. Sorting uses sort (column name) and order (asc or desc) query parameters with sensible defaults (usually created_at desc). Validate that sort columns are whitelisted to prevent SQL injection through ORDER BY.

### Idempotency

All POST endpoints that create resources or trigger side effects must support idempotency. The client sends an Idempotency-Key header (or field in body) with a UUID v4. The server checks Redis first (fast path), then the database UNIQUE constraint (safety net). If the key already exists, return the original response with a 200 status, not 201. This protects against network retries, double-clicks, and mobile reconnection scenarios.

### HATEOAS (Lightweight)

Responses for individual resources include a self link. Collection responses include pagination links (self, next, prev, first, last). This is not full HATEOAS — just enough for clients to navigate without hardcoding URLs. Include these only where they add practical value (order status polling, paginated lists).

### API Versioning

The API is versioned via URL prefix (/api/v1). When breaking changes are needed in the future, create /api/v2 endpoints alongside v1. Never modify v1 behavior once clients depend on it. Non-breaking additions (new optional fields, new endpoints) do not require a version bump.

---

## 4. Database Design Principles

### Schema Design

Normalize to 3NF by default. Denormalize deliberately and document why. The order amount is denormalized from the bundle because bundle prices change over time and historical orders must reflect the price at purchase time — this is an intentional, documented denormalization. The network field on orders is denormalized for query performance to avoid joining to bundles for every status filter — also intentional.

### Data Types

UUIDs for all primary keys (gen_random_uuid()). DECIMAL(10,2) for all money — never float, never integer-pesewas (you will forget to convert somewhere). TIMESTAMPTZ for all timestamps — never TIMESTAMP without timezone. VARCHAR with explicit length limits — never TEXT for fields with known max length (emails, phone numbers, reference codes). TEXT only for genuinely unbounded content (error messages, descriptions). JSONB for semi-structured audit data — never for data you need to query by individual fields. Native PostgreSQL ENUM for status fields — not varchar with CHECK constraints, not application-level string validation.

### Constraints

Every column that should not be null must be NOT NULL. Every column that should be unique must have a UNIQUE constraint. Every foreign key must have an explicit ON DELETE policy (always RESTRICT for this project). Every monetary column must have CHECK(amount > 0). Every status ENUM must be defined at the database level so invalid values are physically impossible to insert. Primary key columns use DEFAULT gen_random_uuid() so the application does not need to generate UUIDs.

### Indexing

Create indexes for every query pattern the application actually executes. Do not create speculative indexes. Each index has a maintenance cost on every INSERT and UPDATE — only pay that cost for queries that actually run. Composite indexes must match the query's column order: an index on (status, created_at) serves queries filtered by status, or by status + created_at, but not by created_at alone. For that, you need a separate index. Unique constraints automatically create indexes — do not create a duplicate index on the same column.

### Transactions

Any operation that modifies more than one table must be in a transaction. Any operation that reads a row and then modifies it based on what it read must use SELECT FOR UPDATE to prevent time-of-check-time-of-use (TOCTOU) race conditions. The transaction isolation level is the PostgreSQL default (Read Committed) unless a specific operation requires Serializable (document why). Keep transactions as short as possible — do not hold a transaction open while making external API calls (like calling Paystack or MTN). The pattern is: validate outside the transaction, acquire locks and modify inside the transaction, trigger side effects after the transaction commits.

### Migrations

All schema changes go through TypeORM migrations. Migrations are versioned, timestamped, and stored in source control. Never use synchronize: true. Never modify a migration that has been committed and run in any environment. If you made a mistake, create a new migration that fixes it. Migrations must be idempotent where possible (use IF NOT EXISTS for creating types, check for column existence before adding). Every migration must have both up and down methods.

---

## 5. Data Structures and Performance

### Time Complexity Awareness

Know the Big-O of every operation you write. Array.find() is O(n) — if you're calling it in a loop, you've created O(n²). Use a Map or Set for lookups instead. Array.includes() is O(n) — for repeated membership checks, use a Set. Never use nested loops over collections from the database without understanding the resulting complexity. If you need to match items between two lists, index one list into a Map/Set first.

### Database Query Performance

Never use SELECT * in production queries. Select only the columns you need. This reduces network transfer, memory usage, and enables covering indexes. Use TypeORM's select option or query builder's select() method. Avoid N+1 queries: if you need related data, use a join or eager load it in a single query, not a loop of individual queries. Paginate everything — never load an entire table into memory. Use query builder for complex queries instead of repository methods with nested relations. Profile slow queries by enabling PostgreSQL's slow query log (log_min_duration_statement = 500ms in development).

### Caching Strategy

Cache only what is read frequently and changes infrequently. The bundle catalog is a perfect cache candidate: read on every page load, changes only when an admin edits it. Order data is a poor cache candidate: changes with every transaction, consistency is critical. Use Redis with explicit TTLs. Never cache without a TTL — stale cache with no expiry is a bug. Invalidate cache explicitly when the underlying data changes (e.g., invalidate the catalog cache when an admin creates or updates a bundle). Use cache-aside pattern: check cache, on miss query DB and populate cache, return data.

### String Operations

Use template literals for string building, not concatenation. For generating reference codes, use a combination of a prefix, date component, and random alphanumeric suffix. Use crypto.randomBytes for randomness, not Math.random. For phone number validation, use a regex that matches Ghanaian formats (0XX XXXX XXX or 233XX XXXX XXX) and normalize to a consistent format before storage.

### Collection Processing

Prefer declarative operations (map, filter, reduce) over imperative loops for transformations. But be aware that chaining multiple array methods creates intermediate arrays — for performance-critical paths with large datasets, use a single reduce or a for loop. For batch database operations (like expiring stale orders), use a single UPDATE with a WHERE clause, not a loop of individual updates.

---

## 6. Security Practices

### Input Validation

Validate every input at the API boundary using class-validator. Validate again at the service layer for business rules. Never trust client input for security-critical decisions (user role, payment amount, order status). Sanitize all string inputs — strip leading/trailing whitespace, normalize Unicode. Validate phone numbers against a strict regex. Validate email format. Validate UUIDs match the UUID v4 format.

### Authentication

Hash passwords with Argon2 (memory-hard, 65MB, 3 iterations, 4 parallelism) — it provides GPU/ASIC resistance superior to bcrypt. Never store plaintext passwords, not even temporarily, not even in logs. Never log JWT tokens. Never include sensitive data in JWT payloads (password hash, phone number, email). The JWT payload should contain only: user ID (sub), role, token ID (jti), issued-at (iat), expiry (exp). Compare passwords using Argon2Service.verify(), which is timing-safe. Never use string equality (===) to compare password hashes.

### Authorization

Check authorization at the guard level (RolesGuard) and again in the service layer. The guard ensures the user has the right role. The service ensures the user has access to the specific resource (e.g., a user can only view their own orders, not other users' orders). Never rely solely on the frontend to enforce authorization — the API must be independently secure.

### Secrets Management

All secrets come from environment variables via NestJS ConfigModule. Never hardcode secrets, API keys, database passwords, or JWT secrets in source code. Never commit .env files to source control (only .env.example with placeholder values). In production, use strong, randomly generated secrets (minimum 32 characters for JWT secrets). Rotate secrets periodically without downtime by supporting multiple active secrets during the rotation window.

### Webhook Security

The Paystack webhook endpoint uses a custom guard that validates the x-paystack-signature header. Compute the HMAC SHA-512 of the raw request body (not the parsed JSON — the raw bytes) using the Paystack secret key. Compare using a timing-safe comparison function (crypto.timingSafeEqual) to prevent timing attacks. Return 200 OK immediately regardless of processing outcome — webhook providers retry on non-2xx responses, and you do not want duplicate processing.

### Rate Limiting

Apply rate limiting at both infrastructure (Nginx) and application (@nestjs/throttler) levels. Different limits for different endpoint groups: authentication endpoints are the most restricted (5/minute per IP), followed by order creation (10/minute per IP), followed by general API access (100/minute per IP). Return 429 Too Many Requests with a Retry-After header when limits are exceeded.

### SQL Injection Prevention

Use TypeORM's parameterized queries exclusively. Never construct SQL strings with concatenation or template literals. If you must use raw SQL (only in migrations), use parameterized queries with $1, $2 placeholders. Whitelist sortable columns to prevent injection through ORDER BY clauses.

---

## 7. Code Quality

### Single Responsibility

Every function does one thing. Every class has one reason to change. If a service method is longer than 30 lines, it is doing too much — extract helper methods. If a module has more than 3-4 services, the domain might need to be split. If a DTO has more than 15 fields, the endpoint might be doing too much.

### DRY (Don't Repeat Yourself) — With Judgment

Extract repeated logic into shared utilities or base classes. But do not over-abstract: if two pieces of code happen to look similar but serve different domains, they should stay separate. Premature abstraction creates coupling that is worse than duplication. The test: would a change to one instance always require the same change to the other? If yes, extract. If no, keep separate.

### Error Messages

Error messages must be actionable for the consumer. "Bad Request" is useless. "Phone number must be a valid Ghanaian number (0XX XXXX XXX or +233XX XXXX XXX)" tells the user exactly what to fix. Include the field name, the constraint that was violated, and the expected format.

### Logging

Use structured JSON logging (NestJS Logger or Pino). Every log entry must include: timestamp, log level, service/context name, message, and relevant identifiers (requestId, orderId, userId). Log at appropriate levels: ERROR for unexpected failures that need investigation, WARN for expected failures (payment declined, invalid input), LOG/INFO for significant state changes (order created, payment verified, fulfillment completed), DEBUG for detailed diagnostic data (disabled in production). Never log sensitive data: passwords, full card numbers, JWT tokens, API keys. Mask phone numbers and emails in logs (show first 3 and last 2 characters).

### Testing

Write unit tests for all service methods, focusing on business logic and edge cases. Write integration tests for critical flows: order creation with idempotency, payment webhook processing with concurrent calls, fulfillment with retry logic. Use a test database (separate from development). Mock external services (Paystack, MTN API) in tests — never call real APIs in automated tests. Test error paths as thoroughly as success paths. Aim for coverage of critical financial paths, not arbitrary percentage targets.

---

## 8. Git Practices

### Commit Messages

Use conventional commits: feat:, fix:, refactor:, chore:, docs:, test:. Keep the subject line under 72 characters. Use the imperative mood: "add order creation endpoint" not "added order creation endpoint". Include the module name: "feat(orders): add idempotency key validation". The body should explain why, not what (the diff shows what).

### Branch Strategy

Main branch is always deployable. Feature branches branch from main and merge back via pull request. Branch names follow: feature/module-name-description, fix/module-name-description, chore/description. No direct commits to main.

---

## 9. Documentation

### Swagger

Every controller method must have @ApiTags (module name), @ApiOperation (summary and description), @ApiResponse for every possible status code (200, 201, 400, 401, 403, 404, 409, 422, 429, 500), and @ApiParam or @ApiQuery for path and query parameters. DTO properties must have @ApiProperty with description, example value, and required status. The Swagger UI is the living documentation for the API — if it is wrong, the implementation is wrong.

### Code Comments

Do not comment what the code does — the code should be self-documenting through clear naming. Comment why the code does something non-obvious. Comment business rules that are not immediately clear from the code. Comment performance considerations and trade-offs. Comment any workaround with a link to the issue it addresses.

---

## 10. Performance Targets

API response time (p95): under 200ms for catalog endpoints, under 500ms for transactional endpoints. Database query time: under 50ms for indexed queries, under 200ms for complex aggregations. Redis operation time: under 5ms. Application memory: under 512MB under normal load. Cold start time: under 5 seconds. These targets should be validated in development and monitored in production.