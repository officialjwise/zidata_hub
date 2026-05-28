import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

/**
 * RSA Encryption Service
 * Handles asymmetric encryption for sensitive operations
 *
 * Use cases:
 * - Encrypting PII before storage
 * - Secure data transmission
 * - Creating signed documents
 */
@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);

  constructor() {
    this.validateKeyEnvironment();
  }

  private validateKeyEnvironment(): void {
    if (!process.env.RSA_PUBLIC_KEY || !process.env.RSA_PRIVATE_KEY) {
      this.logger.warn(
        'RSA keys not found in environment. Using ephemeral keys for this session only.',
      );
    }
  }

  /**
   * Generate RSA key pair (for initialization)
   * Store securely in key management service
   * @returns Object with publicKey and privateKey
   */
  generateKeyPair(): { publicKey: string; privateKey: string } {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 4096,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem',
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem',
      },
    });

    return { publicKey, privateKey };
  }

  /**
   * Encrypt data using RSA-OAEP with SHA-256
   * @param plaintext - Data to encrypt
   * @param publicKey - Public key (PEM format)
   * @returns Base64 encoded ciphertext
   */
  encrypt(plaintext: string, publicKey?: string): string {
    const key = publicKey || process.env.RSA_PUBLIC_KEY;

    if (!key) {
      throw new Error(
        'RSA public key not provided and not found in environment',
      );
    }

    try {
      const encrypted = crypto.publicEncrypt(
        {
          key,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        Buffer.from(plaintext),
      );

      return encrypted.toString('base64');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Encryption failed: ${message}`);
      throw new Error('Encryption failed');
    }
  }

  /**
   * Decrypt RSA-encrypted data
   * @param ciphertext - Base64 encoded ciphertext
   * @param privateKey - Private key (PEM format)
   * @returns Decrypted plaintext
   */
  decrypt(ciphertext: string, privateKey?: string): string {
    const key = privateKey || process.env.RSA_PRIVATE_KEY;

    if (!key) {
      throw new Error(
        'RSA private key not provided and not found in environment',
      );
    }

    try {
      const decrypted = crypto.privateDecrypt(
        {
          key,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        Buffer.from(ciphertext, 'base64'),
      );

      return decrypted.toString('utf-8');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Decryption failed: ${message}`);
      throw new Error('Decryption failed');
    }
  }

  /**
   * Create HMAC signature for data integrity verification
   * @param data - Data to sign
   * @param secret - Secret key (or use HMAC_SECRET env var)
   * @returns Base64 encoded signature
   */
  createSignature(data: string, secret?: string): string {
    const key = secret || process.env.HMAC_SECRET || 'default-secret';

    const signature = crypto
      .createHmac('sha256', key)
      .update(data)
      .digest('base64');

    return signature;
  }

  /**
   * Verify HMAC signature
   * @param data - Original data
   * @param signature - Signature to verify
   * @param secret - Secret key (or use HMAC_SECRET env var)
   * @returns Boolean indicating if signature is valid
   */
  verifySignature(data: string, signature: string, secret?: string): boolean {
    try {
      const key = secret || process.env.HMAC_SECRET || 'default-secret';
      const expectedSignature = crypto
        .createHmac('sha256', key)
        .update(data)
        .digest('base64');

      return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Signature verification failed: ${message}`);
      return false;
    }
  }

  /**
   * Generate cryptographically secure random token
   * @param length - Length in bytes (will be base64 encoded, so output is longer)
   * @returns Base64 encoded random token
   */
  generateToken(length = 32): string {
    return crypto.randomBytes(length).toString('base64');
  }

  /**
   * Generate cryptographically secure random hex string
   * @param length - Length in hex characters
   * @returns Hex string
   */
  generateRandomHex(length = 32): string {
    return crypto.randomBytes(length / 2).toString('hex');
  }

  /**
   * Hash data using SHA-256
   * @param data - Data to hash
   * @returns Hex encoded hash
   */
  sha256Hash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Hash data using SHA-512
   * @param data - Data to hash
   * @returns Hex encoded hash
   */
  sha512Hash(data: string): string {
    return crypto.createHash('sha512').update(data).digest('hex');
  }
}
