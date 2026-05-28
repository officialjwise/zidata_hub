import { Injectable } from '@nestjs/common';

/**
 * Input Validation & Sanitization Service
 * Prevents SQL injection, XSS, SSRF, and other injection attacks
 */
@Injectable()
export class InputSanitizationService {
  /**
   * Sanitize string input to prevent XSS
   * Removes or escapes potentially dangerous characters
   * @param input - Raw input string
   * @returns Sanitized string
   */
  sanitizeString(input: string): string {
    if (!input || typeof input !== 'string') return '';

    const escapeMap: Record<string, string> = {
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#x27;',
      '`': '&#x60;',
    };

    return input.trim().replace(/[<>"'`]/g, (char) => escapeMap[char] || char);
  }

  /**
   * Validate and sanitize email
   * @param email - Email address to validate
   * @returns Sanitized lowercase email or null if invalid
   */
  sanitizeEmail(email: string): string | null {
    if (!email || typeof email !== 'string') return null;

    const sanitized = email.trim().toLowerCase();

    // RFC 5322 simplified email regex
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    return emailRegex.test(sanitized) ? sanitized : null;
  }

  /**
   * Validate and sanitize phone number
   * Supports E.164 international format: +1234567890
   * @param phone - Phone number to validate
   * @returns Sanitized phone or null if invalid
   */
  sanitizePhone(phone: string): string | null {
    if (!phone || typeof phone !== 'string') return null;

    // Remove all non-digit characters except leading +
    const sanitized = phone.replace(/[^\d+]/g, '');

    // Check if it matches E.164 format (+ followed by 7-15 digits)
    const phoneRegex = /^\+\d{7,15}$/;

    return phoneRegex.test(sanitized) ? sanitized : null;
  }

  /**
   * Validate and sanitize numeric input
   * @param value - Value to validate
   * @param min - Minimum allowed value
   * @param max - Maximum allowed value
   * @returns Sanitized number or null if invalid
   */
  sanitizeNumber(
    value: any,
    min = 0,
    max = Number.MAX_SAFE_INTEGER,
  ): number | null {
    const num = Number(value);

    if (!Number.isFinite(num) || num < min || num > max) {
      return null;
    }

    return num;
  }

  /**
   * Validate and sanitize currency amount
   * Ensures non-negative and reasonable precision (2 decimal places)
   * @param amount - Amount in smallest currency unit (e.g., cents)
   * @returns Sanitized amount or null if invalid
   */
  sanitizeCurrencyAmount(amount: any): number | null {
    const num = this.sanitizeNumber(amount, 0, Number.MAX_SAFE_INTEGER);

    if (num === null || !Number.isInteger(num)) {
      return null;
    }

    return num;
  }

  /**
   * Sanitize URL to prevent SSRF attacks
   * Only allows http and https protocols
   * @param url - URL to validate
   * @returns Sanitized URL or null if invalid
   */
  sanitizeUrl(url: string): string | null {
    if (!url || typeof url !== 'string') return null;

    try {
      const parsed = new URL(url);

      // Only allow http and https
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return null;
      }

      // Prevent access to private IP ranges
      const hostname = parsed.hostname;
      const privateRanges = [
        '127.0.0.1',
        'localhost',
        '0.0.0.0',
        '::1', // IPv6 loopback
        /^192\.168\./,
        /^10\./,
        /^172\.(1[6-9]|2[0-9]|3[01])\./,
      ];

      for (const range of privateRanges) {
        if (typeof range === 'string' && hostname === range) {
          return null;
        }
        if (range instanceof RegExp && range.test(hostname)) {
          return null;
        }
      }

      return parsed.toString();
    } catch {
      return null;
    }
  }

  /**
   * Canonicalize input before validation
   * Converts to standard form to prevent bypasses
   * @param input - Input to canonicalize
   * @returns Canonicalized input
   */
  canonicalize(input: string): string {
    if (!input || typeof input !== 'string') return '';

    // Normalize Unicode (NFD = decomposed form)
    let canonicalized = input.normalize('NFD');

    // Remove leading/trailing whitespace
    canonicalized = canonicalized.trim();

    // Collapse multiple spaces to single space
    canonicalized = canonicalized.replace(/\s+/g, ' ');

    // Convert to lowercase for case-insensitive operations
    canonicalized = canonicalized.toLowerCase();

    return canonicalized;
  }

  /**
   * Validate against SQL injection patterns
   * @param input - Input to check
   * @returns Boolean indicating if input contains suspicious patterns
   */
  checkSQLInjectionPatterns(input: string): boolean {
    if (!input || typeof input !== 'string') return false;

    const sqlPatterns = [
      /('|")(\s+or\s+|;)/gi, // OR conditions or statement terminators
      /(\bselect\b|\binsert\b|\bupdate\b|\bdelete\b|\bdrop\b)/gi, // SQL keywords
      /(-{2}|\/\*|\*\/|;)/g, // SQL comments and terminators
      /(\bunion\b|\bfrom\b|\bwhere\b|\band\b|\bor\b)/gi, // Common SQL keywords
    ];

    return sqlPatterns.some((pattern) => pattern.test(input));
  }

  /**
   * Sanitize object (recursively clean all string values)
   * @param obj - Object to sanitize
   * @returns Sanitized object
   */
  sanitizeObject<T extends Record<string, any>>(obj: T): T {
    const sanitized: any = {};

    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        sanitized[key] = this.sanitizeString(value);
      } else if (value && typeof value === 'object') {
        sanitized[key] = this.sanitizeObject(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Validate UUID format
   * @param uuid - UUID to validate
   * @returns Boolean indicating if UUID is valid
   */
  isValidUUID(uuid: string): boolean {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  }

  /**
   * Validate reference key format (typically alphanumeric-hyphen)
   * @param reference - Reference to validate
   * @returns Boolean indicating if reference is valid
   */
  isValidReference(reference: string): boolean {
    const refRegex = /^[A-Z0-9]([A-Z0-9-]{0,98}[A-Z0-9])?$/;
    return refRegex.test(reference);
  }
}
