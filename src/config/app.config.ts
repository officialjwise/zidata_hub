import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  nodeEnv: process.env['NODE_ENV'] ?? 'development',
  port: parseInt(process.env['PORT'] ?? '3000', 10),
  globalPrefix: process.env['GLOBAL_PREFIX'] ?? 'api/v1',
  corsOrigins: (process.env['CORS_ORIGINS'] ?? 'http://localhost:3000').split(
    ',',
  ),
  frontendUrl: process.env['FRONTEND_URL'] ?? 'http://localhost:3000',
}));
