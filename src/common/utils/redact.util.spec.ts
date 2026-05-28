import { redactSensitiveKeys } from './redact.util';

describe('redactSensitiveKeys', () => {
  it('replaces values of any key matching the sensitive pattern', () => {
    const input = {
      message: 'ok',
      authorization: 'Bearer eyJxxx',
      'x-api-key': 'plaintext-key',
      'X-API-SECRET': 'plaintext-secret',
      api_secret: 'snake-case-secret',
      apikey: 'no-separator',
      password: 'hunter2',
      bearer: 'token-here',
      cookie: 'session=abc',
      token: 'jwt-here',
      safeField: 'public-value',
    };
    const out = redactSensitiveKeys(input) as Record<string, unknown>;
    expect(out.message).toBe('ok');
    expect(out.safeField).toBe('public-value');
    expect(out.authorization).toBe('[REDACTED]');
    expect(out['x-api-key']).toBe('[REDACTED]');
    expect(out['X-API-SECRET']).toBe('[REDACTED]');
    expect(out.api_secret).toBe('[REDACTED]');
    expect(out.apikey).toBe('[REDACTED]');
    expect(out.password).toBe('[REDACTED]');
    expect(out.bearer).toBe('[REDACTED]');
    expect(out.cookie).toBe('[REDACTED]');
    expect(out.token).toBe('[REDACTED]');
  });

  it('recurses into nested objects', () => {
    const input = {
      request: {
        headers: {
          'X-API-KEY': 'leak',
          'content-type': 'application/json',
        },
      },
      response: { status: 200 },
    };
    const out = redactSensitiveKeys(input) as {
      request: { headers: Record<string, string> };
    };
    expect(out.request.headers['X-API-KEY']).toBe('[REDACTED]');
    expect(out.request.headers['content-type']).toBe('application/json');
  });

  it('recurses into arrays', () => {
    const input = {
      attempts: [
        { headers: { 'X-API-KEY': 'a' } },
        { headers: { 'X-API-KEY': 'b' } },
      ],
    };
    const out = redactSensitiveKeys(input) as {
      attempts: Array<{ headers: Record<string, string> }>;
    };
    expect(out.attempts[0].headers['X-API-KEY']).toBe('[REDACTED]');
    expect(out.attempts[1].headers['X-API-KEY']).toBe('[REDACTED]');
  });

  it('does not mutate the input', () => {
    const input = { password: 'secret', other: 'ok' };
    const out = redactSensitiveKeys(input) as Record<string, unknown>;
    expect(input.password).toBe('secret'); // input untouched
    expect(out.password).toBe('[REDACTED]');
  });

  it('returns primitives unchanged', () => {
    expect(redactSensitiveKeys(null)).toBeNull();
    expect(redactSensitiveKeys(undefined)).toBeUndefined();
    expect(redactSensitiveKeys('hello')).toBe('hello');
    expect(redactSensitiveKeys(42)).toBe(42);
  });
});
