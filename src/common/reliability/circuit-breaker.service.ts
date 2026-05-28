import { Injectable, Logger } from '@nestjs/common';

/**
 * Circuit Breaker Pattern Implementation
 * Prevents cascading failures when external services (like Paystack) are failing
 *
 * States:
 * - CLOSED: Normal operation, requests flow through
 * - OPEN: Service failing, requests fail fast without trying
 * - HALF_OPEN: Testing recovery, allowing limited requests
 */

export enum CircuitState {
  CLOSED = 'CLOSED', // Normal operation
  OPEN = 'OPEN', // Service down, fail fast
  HALF_OPEN = 'HALF_OPEN', // Testing recovery
}

interface CircuitConfig {
  failureThreshold?: number; // Failures before opening (default: 5)
  successThreshold?: number; // Successes before closing (default: 2)
  timeout?: number; // Milliseconds to wait before half-open (default: 60000)
}

export class Circuit {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime: number | null = null;
  private readonly logger: Logger;

  readonly failureThreshold: number;
  readonly successThreshold: number;
  readonly timeout: number;

  constructor(
    public readonly name: string,
    config: CircuitConfig = {},
  ) {
    this.failureThreshold = config.failureThreshold || 5;
    this.successThreshold = config.successThreshold || 2;
    this.timeout = config.timeout || 60000; // 60 seconds
    this.logger = new Logger(`Circuit[${name}]`);
  }

  /**
   * Execute function through circuit breaker
   * @param fn - Function to execute
   * @returns Result of function or throws if circuit is open
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.OPEN) {
      if (this.shouldAttemptReset()) {
        this.transitionTo(CircuitState.HALF_OPEN);
      } else {
        throw new Error(
          `Circuit breaker ${this.name} is OPEN. Service unavailable.`,
        );
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  /**
   * Record successful execution
   */
  private onSuccess(): void {
    this.failureCount = 0;

    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;

      if (this.successCount >= this.successThreshold) {
        this.transitionTo(CircuitState.CLOSED);
      }
    }
  }

  /**
   * Record failed execution
   */
  private onFailure(): void {
    this.lastFailureTime = Date.now();
    this.failureCount++;

    if (
      this.state === CircuitState.CLOSED &&
      this.failureCount >= this.failureThreshold
    ) {
      this.transitionTo(CircuitState.OPEN);
    }

    if (this.state === CircuitState.HALF_OPEN) {
      this.transitionTo(CircuitState.OPEN);
    }
  }

  /**
   * Check if enough time has passed to attempt recovery
   */
  private shouldAttemptReset(): boolean {
    if (!this.lastFailureTime) return true;

    const timeSinceLastFailure = Date.now() - this.lastFailureTime;
    return timeSinceLastFailure >= this.timeout;
  }

  /**
   * Transition to new state
   */
  private transitionTo(newState: CircuitState): void {
    if (newState === this.state) return;

    this.logger.log(`Transitioning from ${this.state} to ${newState}`);

    this.state = newState;

    if (newState === CircuitState.HALF_OPEN) {
      this.successCount = 0;
    }

    if (newState === CircuitState.CLOSED) {
      this.failureCount = 0;
      this.successCount = 0;
    }
  }

  getState(): CircuitState {
    return this.state;
  }

  getMetrics() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime,
    };
  }

  /**
   * Reset circuit to CLOSED state (for testing)
   */
  reset(): void {
    this.transitionTo(CircuitState.CLOSED);
  }
}

/**
 * Circuit Breaker Service
 * Manages multiple circuit breakers for different external services
 */
@Injectable()
export class CircuitBreakerService {
  private circuits: Map<string, Circuit> = new Map();
  private readonly logger = new Logger(CircuitBreakerService.name);

  /**
   * Create or get circuit breaker for a service
   */
  getCircuit(name: string, config?: CircuitConfig): Circuit {
    if (!this.circuits.has(name)) {
      this.circuits.set(name, new Circuit(name, config));
    }

    return this.circuits.get(name)!;
  }

  /**
   * Execute function through circuit breaker
   */
  async execute<T>(
    serviceName: string,
    fn: () => Promise<T>,
    config?: CircuitConfig,
  ): Promise<T> {
    const circuit = this.getCircuit(serviceName, config);

    return circuit.execute(fn);
  }

  /**
   * Get all circuit statuses
   */
  getAllCircuits(): Record<string, any> {
    const status: Record<string, any> = {};

    for (const [name, circuit] of this.circuits) {
      status[name] = circuit.getMetrics();
    }

    return status;
  }

  /**
   * Reset specific circuit (for testing)
   */
  resetCircuit(name: string): void {
    const circuit = this.circuits.get(name);
    if (circuit) {
      circuit.reset();
      this.logger.log(`Circuit ${name} reset to CLOSED`);
    }
  }

  /**
   * Reset all circuits
   */
  resetAll(): void {
    for (const circuit of this.circuits.values()) {
      circuit.reset();
    }

    this.logger.log('All circuits reset to CLOSED');
  }
}
