import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export default registerAs(
  'database',
  (): TypeOrmModuleOptions => ({
    type: 'postgres',
    host: process.env['DB_HOST'] ?? 'localhost',
    port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
    username: process.env['DB_USERNAME'] ?? 'postgres',
    password: process.env['DB_PASSWORD'] ?? 'postgres',
    database: process.env['DB_DATABASE'] ?? 'telecom_fintech',
    // synchronize: false — ALL schema changes go through versioned migrations
    synchronize: false,
    logging:
      process.env['NODE_ENV'] === 'development'
        ? ['error', 'warn'] // Reduce logging overhead — disable query logging in all envs
        : ['error'],
    entities: [__dirname + '/../**/*.entity{.ts,.js}'],
    migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
    migrationsRun: false,
    ssl:
      process.env['DB_SSL'] === 'true'
        ? { rejectUnauthorized: false }
        : undefined,
    extra: {
      // Connection pool sizing for production with 1000+ concurrent users
      // Calculate: (connections_needed = concurrent_requests * avg_query_time_sec / min_pool_wait_time)
      // With 1000 concurrent users, 50ms avg query time: ~100 connections needed
      // But set slightly lower to force connection reuse (50-100) and queue management
      max: 100,
      min: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      // Statement cache size — improves prepared statement reuse
      statement_cache_size: 20,
      // Enable TCP keep-alive to detect stale connections early
      tcp_keep_alives: true,
      tcp_keep_alives_idle: 30,
      tcp_keep_alives_interval: 10,
      tcp_keep_alives_count: 5,
    },
  }),
);
