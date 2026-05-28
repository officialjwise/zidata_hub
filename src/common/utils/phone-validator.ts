/**
 * Validates and normalises Ghanaian phone numbers.
 * Accepted formats: 0XXXXXXXXX (10 digits) or +233XXXXXXXXX / 233XXXXXXXXX (12/13 chars).
 * Returns the number in local format (0XXXXXXXXX) or null if invalid.
 */
export function validateGhanaianPhone(phone: string): string | null {
  const cleaned = phone.replace(/[\s\-().]/g, '');

  // Local format: 0XX XXXX XXX → 10 digits starting with 0
  const localPattern = /^0[2-9]\d{8}$/;

  // International format: +233 or 233 followed by 9 digits
  const intlPattern = /^(?:\+233|233)([2-9]\d{8})$/;

  if (localPattern.test(cleaned)) {
    return cleaned;
  }

  const intlMatch = intlPattern.exec(cleaned);
  if (intlMatch) {
    // Normalise to local format
    return `0${intlMatch[1]}`;
  }

  return null;
}

export function isValidGhanaianPhone(phone: string): boolean {
  return validateGhanaianPhone(phone) !== null;
}
