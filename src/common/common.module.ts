import { Module, Global } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { ConfigService } from '@nestjs/config';
import { Argon2Service } from './security/argon2.hash';
import { EncryptionService } from './security/encryption.service';
import { InputSanitizationService } from './security/input-sanitization.service';
import { IdempotencyService } from './security/idempotency.service';
import { CircuitBreakerService } from './reliability/circuit-breaker.service';
import { RetryService } from './reliability/retry.service';
import { StructuredLoggingService } from './logging/structured-logging.service';

/**
 * Global Common Module
 * Provides cross-cutting concerns: security, reliability, logging
 *
 * Available Services:
 * - Argon2Service: Password hashing with memory-hard algorithm
 * - EncryptionService: RSA encryption and HMAC signing
 * - InputSanitizationService: Input validation and injection prevention
 * - IdempotencyService: RFC 7231 compliant deduplication
 * - CircuitBreakerService: Cascading failure prevention
 * - RetryService: Exponential backoff with jitter
 * - StructuredLoggingService: JSON structured logging with PII masking
 */
@Global()
@Module({
  imports: [
    CacheModule.register({
      isGlobal: true,
      ttl: 60 * 5, // 5 minutes default
      max: 10000, // Max 10000 entries
    }),
  ],
  providers: [
    Argon2Service,
    EncryptionService,
    InputSanitizationService,
    IdempotencyService,
    CircuitBreakerService,
    RetryService,
    StructuredLoggingService,
  ],
  exports: [
    CacheModule,
    Argon2Service,
    EncryptionService,
    InputSanitizationService,
    IdempotencyService,
    CircuitBreakerService,
    RetryService,
    StructuredLoggingService,
  ],
})
export class CommonModule {}
