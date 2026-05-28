import { registerAs } from '@nestjs/config';

export default registerAs('redis', () => ({
  host: process.env['REDIS_HOST'] ?? 'localhost',
  port: parseInt(process.env['REDIS_PORT'] ?? '6379', 10),
  password: process.env['REDIS_PASSWORD'] ?? undefined,
  ttl: {
    catalogCache: 300, // 5 minutes — bundle catalog
    idempotencyKey: 86400, // 24 hours — order idempotency
    jwtBlacklist: 3600, // 1 hour — matches access token lifetime
    fulfillmentLock: 300, // 5 minutes — prevents double provisioning
  },
}));
