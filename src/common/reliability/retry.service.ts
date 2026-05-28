import { Injectable, Logger } from '@nestjs/common';

/**
 * Retry Policy with Exponential Backoff and Jitter
 * Handles transient failures gracefully
 */

export interface RetryOptions {
  maxAttempts?: number; // Default: 3
  initialDelayMs?: number; // Default: 100
  maxDelayMs?: number; // Default: 10000
  multiplier?: number; // Default: 2 (exponential)
  jitter?: boolean; // Default: true (adds randomness)
  timeoutMs?: number; // Default: infinity
}

export class RetryPolicy {
  private readonly maxAttempts: number;
  private readonly initialDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly multiplier: number;
  private readonly jitter: boolean;
  private readonly timeoutMs: number;
  private readonly logger = new Logger('RetryPolicy');

  constructor(options: RetryOptions = {}) {
    this.maxAttempts = options.maxAttempts || 3;
    this.initialDelayMs = options.initialDelayMs || 100;
    this.maxDelayMs = options.maxDelayMs || 10000;
    this.multiplier = options.multiplier || 2;
    this.jitter = options.jitter !== false;
    this.timeoutMs = options.timeoutMs || Infinity;
  }

  /**
   * Execute function with retry logic
   */
  async execute<T>(fn: () => Promise<T>, fnName = 'operation'): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      try {
        return await this.executeWithTimeout(fn);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        if (attempt === this.maxAttempts) {
          const message =
            error instanceof Error ? error.message : String(error);
          this.logger.error(
            `${fnName} failed after ${this.maxAttempts} attempts`,
            message,
          );
          throw error;
        }

        const delay = this.calculateDelay(attempt);
        this.logger.warn(
          `${fnName} failed (attempt ${attempt}/${this.maxAttempts}), ` +
            `retrying in ${delay}ms`,
        );

        await this.sleep(delay);
      }
    }

    throw lastError || new Error('Retry exhausted without error');
  }

  /**
   * Execute function with timeout
   */
  private executeWithTimeout<T>(fn: () => Promise<T>): Promise<T> {
    if (this.timeoutMs === Infinity) {
      return fn();
    }

    return Promise.race([
      fn(),
      new Promise<T>((_, reject) =>
        setTimeout(
          () =>
            reject(new Error(`Operation timed out after ${this.timeoutMs}ms`)),
          this.timeoutMs,
        ),
      ),
    ]);
  }

  /**
   * Calculate delay for attempt with exponential backoff and jitter
   */
  private calculateDelay(attempt: number): number {
    // Exponential backoff: initialDelay * (multiplier ^ (attempt - 1))
    const exponentialDelay =
      this.initialDelayMs * Math.pow(this.multiplier, attempt - 1);

    // Cap at maxDelay
    const cappedDelay = Math.min(exponentialDelay, this.maxDelayMs);

    // Add jitter: random value between 0 and delay
    if (this.jitter) {
      const jitterAmount = Math.random() * cappedDelay;
      return cappedDelay + jitterAmount;
    }

    return cappedDelay;
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Retry Service
 * Provides retry policies for different scenarios
 */
@Injectable()
export class RetryService {
  private readonly logger = new Logger(RetryService.name);

  /**
   * Get standard retry policy for external API calls
   * Fast retries suitable for transient network errors
   */
  getApiRetryPolicy(): RetryPolicy {
    return new RetryPolicy({
      maxAttempts: 3,
      initialDelayMs: 100,
      maxDelayMs: 3000,
      multiplier: 2,
      jitter: true,
      timeoutMs: 30000, // 30 second timeout
    });
  }

  /**
   * Get aggressive retry policy for critical operations
   * More attempts with longer delays
   */
  getCriticalRetryPolicy(): RetryPolicy {
    return new RetryPolicy({
      maxAttempts: 5,
      initialDelayMs: 200,
      maxDelayMs: 10000,
      multiplier: 2,
      jitter: true,
      timeoutMs: 60000, // 60 second timeout
    });
  }

  /**
   * Get database retry policy
   * Quick retries for connection pool exhaustion
   */
  getDatabaseRetryPolicy(): RetryPolicy {
    return new RetryPolicy({
      maxAttempts: 3,
      initialDelayMs: 50,
      maxDelayMs: 1000,
      multiplier: 2,
      jitter: true,
      timeoutMs: 10000, // 10 second timeout
    });
  }

  /**
   * Get payment retry policy
   * Conservative retries for payment operations
   */
  getPaymentRetryPolicy(): RetryPolicy {
    return new RetryPolicy({
      maxAttempts: 3,
      initialDelayMs: 500,
      maxDelayMs: 5000,
      multiplier: 1.5, // Slower backoff
      jitter: true,
      timeoutMs: 45000, // 45 second timeout
    });
  }

  /**
   * Execute with default retry policy
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    fnName = 'operation',
  ): Promise<T> {
    const policy = this.getApiRetryPolicy();
    return policy.execute(fn, fnName);
  }

  /**
   * Execute payment operation with appropriate retry logic
   */
  async executePaymentWithRetry<T>(
    fn: () => Promise<T>,
    fnName = 'payment_operation',
  ): Promise<T> {
    const policy = this.getPaymentRetryPolicy();
    return policy.execute(fn, fnName);
  }

  /**
   * Execute critical operation with enhanced retries
   */
  async executeCriticalWithRetry<T>(
    fn: () => Promise<T>,
    fnName = 'critical_operation',
  ): Promise<T> {
    const policy = this.getCriticalRetryPolicy();
    return policy.execute(fn, fnName);
  }
}
