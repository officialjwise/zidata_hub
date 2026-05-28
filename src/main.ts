import * as dotenv from 'dotenv';
// Load .env as defaults; shell env vars win when set explicitly. Lets devs
// point at a different DB/Redis/etc per-run without editing committed config.
// If you're running inside the Docker compose stack and a host-set env var is
// leaking in, unset it in the shell rather than re-enabling override here.
dotenv.config();

import * as fs from 'fs';
import * as path from 'path';
import { NestFactory, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const helmet = require('helmet');
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { globalValidationPipe } from './common/pipes/validation.pipe';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule, {
    // Capture raw body for Paystack HMAC signature verification
    rawBody: true,
    logger: ['error', 'warn', 'log', 'debug', 'verbose'],
  });

  const port = parseInt(process.env['PORT'] ?? '3000', 10);
  const nodeEnv = process.env['NODE_ENV'] ?? 'development';
  const globalPrefix = 'api/v1';

  // Security middleware. CSP stays on in all envs now that Swagger UI is gone —
  // documentation is served by Zudoku as a separate static site consuming
  // docs/openapi.json (generated below).
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(cookieParser());

  // CORS — restrict origins in production. In dev we also allow private LAN
  // IPs (RFC1918) and *.ngrok-free.app tunnels so testing from another PC on
  // the same network or behind ngrok works without re-editing .env each time.
  const explicitOrigins = (
    process.env['CORS_ORIGINS'] ?? 'http://localhost:3000'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isDevEnv = process.env['NODE_ENV'] !== 'production';
  const lanOrNgrok = (origin: string): boolean => {
    try {
      const u = new URL(origin);
      if (/^10\./.test(u.hostname)) return true;
      if (/^192\.168\./.test(u.hostname)) return true;
      if (/^172\.(1[6-9]|2[0-9]|3[01])\./.test(u.hostname)) return true;
      if (u.hostname.endsWith('.ngrok-free.app')) return true;
      if (u.hostname.endsWith('.ngrok.io')) return true;
      if (u.hostname.endsWith('.ngrok.app')) return true;
      return false;
    } catch {
      return false;
    }
  };
  app.enableCors({
    origin: (
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Same-origin / curl / server-side calls send no Origin header — allow.
      if (!origin) return cb(null, true);
      if (explicitOrigins.includes(origin)) return cb(null, true);
      if (isDevEnv && lanOrNgrok(origin)) return cb(null, true);
      cb(new Error(`CORS: origin ${origin} not allowed`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Correlation-ID',
      'X-Refresh-Token',
      'Idempotency-Key',
      'ngrok-skip-browser-warning',
    ],
  });

  // Global API prefix
  app.setGlobalPrefix(globalPrefix, {
    // Health check and webhook endpoints should be under the prefix
    exclude: [],
  });

  // Global validation pipe
  app.useGlobalPipes(globalValidationPipe);

  // Global exception filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global interceptors
  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new TransformInterceptor(reflector),
  );

  // OpenAPI spec generation.
  //
  // We DO NOT mount Swagger UI — per product spec, API documentation is
  // served by Zudoku as a separate static site consuming docs/openapi.json.
  // The @nestjs/swagger decorators on controllers/DTOs still produce a
  // valid OpenAPI 3 document; we just write it to disk instead of rendering
  // a UI in this process.
  //
  // In non-prod, regenerate the spec on each boot so it tracks code changes.
  // In production, the spec is built once during CI and shipped with the
  // Zudoku static site — skip the disk write to keep the prod boot lean.
  if (nodeEnv !== 'production') {
    const openApiConfig = new DocumentBuilder()
      .setTitle('Zidata Hub API')
      .setDescription(
        'Backend API. Supports guest checkout, registered customers, and ' +
          'a super-admin tier. Networks: MTN, Telecel, AirtelTigo.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth('access_token')
      .addServer(`http://localhost:${port}`, 'Local Development')
      .addTag('health', 'Service health check')
      .addTag('auth', 'Authentication — register, login, logout, refresh, MFA')
      .addTag('users', 'User profile management')
      .addTag('catalog', 'Bundle catalog — public read access')
      .addTag('orders', 'Order creation and status tracking')
      .addTag('payments', 'Paystack payment initialization and webhook')
      .addTag('wallet', 'Wallet balance and ledger (customer refund credit)')
      .addTag('admin', 'Super-admin endpoints')
      .build();

    const document = SwaggerModule.createDocument(app, openApiConfig);

    const outDir = path.resolve(process.cwd(), 'docs');
    const outFile = path.join(outDir, 'openapi.json');
    try {
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(outFile, JSON.stringify(document, null, 2));
      logger.log(`OpenAPI spec written to ${outFile}`);
    } catch (err) {
      logger.warn(
        `Could not write OpenAPI spec: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  await app.listen(port);

  logger.log(`Application running on http://localhost:${port}/${globalPrefix}`);
  logger.log(`Environment: ${nodeEnv}`);
}

bootstrap().catch((err: unknown) => {
  console.error(
    'Bootstrap failed:',
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
