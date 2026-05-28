import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

/**
 * Argon2 Password Hashing Service
 * Replaces bcrypt with Argon2 for enhanced security
 *
 * Argon2 benefits:
 * - Memory-hard function resistant to GPU/ASIC attacks
 * - Time and space complexity tuning
 * - Built-in salting
 */
@Injectable()
export class Argon2Service {
  private readonly hashOptions = {
    type: argon2.argon2id,
    memoryCost: 65540, // 64 MB - balance between security and performance
    timeCost: 3, // 3 iterations
    parallelism: 4, // 4 parallel threads
    saltLength: 16, // 128-bit salt
  };

  /**
   * Hash a password using Argon2
   * @param password - Plain text password
   * @returns Promise<string> - Encoded hash
   */
  async hash(password: string): Promise<string> {
    if (!password || password.length === 0) {
      throw new Error('Password must not be empty');
    }

    try {
      return await argon2.hash(password, this.hashOptions);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Password hashing failed: ${message}`);
    }
  }

  /**
   * Verify a plaintext password against a hash
   * @param password - Plain text password
   * @param hash - Previously hashed password
   * @returns Promise<boolean> - True if password matches hash
   */
  async verify(password: string, hash: string): Promise<boolean> {
    if (!password || !hash) {
      return false;
    }

    try {
      return await argon2.verify(hash, password);
    } catch {
      // Treat ANY argon2 failure as "no match". argon2 throws when the
      // stored hash is malformed (e.g. the deliberately-invalid placeholder
      // AuthService.login uses for email-enumeration timing protection
      // when a user doesn't exist, or a corrupted row from a botched
      // migration). Re-throwing would surface as a 500 to the caller —
      // `false` is the correct semantic for "could not verify this
      // password against this hash".
      return false;
    }
  }

  /**
   * Check if a hash is valid Argon2 format
   * All passwords must be hashed with Argon2
   * @param hash - Previously hashed password
   * @returns boolean - True if hash is in valid Argon2 format
   */
  isValidArgon2Hash(hash: string): boolean {
    if (!hash) return false;
    // All passwords are hashed with Argon2, check format
    return hash.startsWith('$argon2');
  }
}
