import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables before DataSource initialization. Prefer
// `.env.development` if present, otherwise fall back to `.env`. dotenv
// won't override variables already set, so the first call wins per key.
dotenv.config({ path: path.resolve(__dirname, '../../.env.development') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/**
 * TypeORM DataSource used exclusively by the TypeORM CLI for migrations.
 * This is NOT the DataSource used at runtime — the NestJS app uses TypeOrmModule
 * with the database config factory in src/config/database.config.ts.
 *
 * Usage:
 *   npx typeorm migration:generate src/database/migrations/<name> -d src/database/data-source.ts
 *   npx typeorm migration:run -d src/database/data-source.ts
 *   npx typeorm migration:revert -d src/database/data-source.ts
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env['DB_HOST'] ?? 'localhost',
  port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
  username: process.env['DB_USERNAME'] ?? 'postgres',
  password: process.env['DB_PASSWORD'] ?? 'postgres',
  database: process.env['DB_DATABASE'] ?? 'zidata_hub',
  synchronize: false,
  logging: true,
  entities: [path.resolve(__dirname, '../**/*.entity{.ts,.js}')],
  migrations: [path.resolve(__dirname, './migrations/*{.ts,.js}')],
  migrationsTableName: 'typeorm_migrations',
  // Run each migration in its own transaction so the few that explicitly
  // opt out (e.g. AddPlatformRoleEnumValues, which must commit each
  // ADD VALUE individually because Postgres forbids using a new enum
  // value in the same tx that created it) don't trip TypeORM's "all" guard.
  migrationsTransactionMode: 'each',
});
