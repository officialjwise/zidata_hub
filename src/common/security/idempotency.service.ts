import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { v4 as uuidv4 } from 'uuid';

/**
 * Idempotency Key Service
 * Prevents duplicate processing of payments and critical operations
 *
 * RFC 7231 inspired implementation for idempotent requests
 *
 * Usage:
 * 1. Client generates unique idempotency key (UUID recommended)
 * 2. Send with request header: Idempotency-Key: <uuid>
 * 3. Server caches response with this key
 * 4. Duplicate request with same key returns cached response
 */
@Injectable()
export class IdempotencyService {
  private readonly IDEMPOTENCY_TTL = 24 * 60 * 60 * 1000; // 24 hours in ms

  constructor(@Inject(CACHE_MANAGER) private cacheManager: Cache) {}

  /**
   * Generate a new idempotency key
   * @returns UUID v4 string
   */
  generateKey(): string {
    return uuidv4();
  }

  /**
   * Store idempotency result
   * Called after successful operation to cache response
   * @param key - Idempotency key
   * @param result - Operation result to cache
   * @param ttl - Time to live in milliseconds (default 24h)
   */
  async storeResult(
    key: string,
    result: any,
    ttl = this.IDEMPOTENCY_TTL,
  ): Promise<void> {
    if (!key) throw new Error('Idempotency key is required');

    try {
      await this.cacheManager.set(
        `idempotency:${key}`,
        JSON.stringify(result),
        ttl,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to store idempotency result: ${message}`);
    }
  }

  /**
   * Retrieve cached idempotency result
   * @param key - Idempotency key
   * @returns Cached result or null if not found/expired
   */
  async getResult(key: string): Promise<any | null> {
    if (!key) return null;

    try {
      const cached = await this.cacheManager.get<string>(`idempotency:${key}`);

      return cached ? JSON.parse(cached) : null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Check if request is a duplicate (has cached result)
   * @param key - Idempotency key
   * @returns Cached result if exists, null otherwise
   */
  async getDuplicateResult(key: string): Promise<any | null> {
    return this.getResult(key);
  }

  /**
   * Clear idempotency cache (for testing or manual cleanup)
   * @param key - Idempotency key to clear
   */
  async clearResult(key: string): Promise<void> {
    try {
      await this.cacheManager.del(`idempotency:${key}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to clear idempotency result: ${message}`);
    }
  }

  /**
   * Validate idempotency key format
   * @param key - Key to validate
   * @returns Boolean indicating if key format is valid
   */
  isValidKey(key: string): boolean {
    if (!key || typeof key !== 'string') return false;

    // Must be UUID or alphanumeric-hyphen format
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const alphanumericRegex = /^[a-zA-Z0-9_-]{8,128}$/;

    return uuidRegex.test(key) || alphanumericRegex.test(key);
  }
}
