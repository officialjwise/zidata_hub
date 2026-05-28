/**
 * Recursively scrub any keys that look like authentication credentials from
 * an object — defence in depth before storing or logging upstream responses.
 *
 * Conservative match: any key containing 'auth', 'api-key', 'api_key',
 * 'apikey', 'api-secret', 'api_secret', 'apisecret', 'token', 'password',
 * 'secret', 'bearer', 'cookie' (case-insensitive). The value is replaced
 * with the literal string '[REDACTED]'.
 *
 * Returns a NEW object — does not mutate the input.
 */
const SENSITIVE_KEY_PATTERN =
  /(auth(?:orization)?|api[-_]?key|api[-_]?secret|token|password|secret|bearer|cookie)/i;

const REDACTED = '[REDACTED]';

export function redactSensitiveKeys(input: unknown): unknown {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((v) => redactSensitiveKeys(v));
  }
  if (typeof input !== 'object') return input;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = REDACTED;
    } else if (typeof value === 'object' && value !== null) {
      out[key] = redactSensitiveKeys(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}
