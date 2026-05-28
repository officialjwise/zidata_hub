import * as crypto from 'crypto';

/**
 * Generates a unique transaction reference code in the format TXN-XXXXXXXXXX.
 * Uses cryptographically secure random bytes — never Math.random().
 */
export function generateTransactionReference(): string {
  const suffix = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `TXN-${suffix}`;
}
