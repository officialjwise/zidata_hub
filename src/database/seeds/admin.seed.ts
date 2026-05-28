import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { argon2id, hash as argon2Hash } from 'argon2';
import { AppDataSource } from '../data-source';

dotenv.config({ path: path.resolve(__dirname, '../../../.env.development') });

/**
 * Idempotent admin seed.
 * Running multiple times will not create duplicates — uses upsert on email.
 */
async function seedAdmin(): Promise<void> {
  await AppDataSource.initialize();

  const email = process.env['ADMIN_EMAIL'] ?? 'danielamoakokodua698@gmail.com';
  const password = process.env['ADMIN_PASSWORD'] ?? 'Amoako@21';
  const name = process.env['ADMIN_NAME'] ?? 'Super Admin';
  const phone = process.env['ADMIN_PHONE'] ?? '+233592551373';

  const existing = await AppDataSource.query<{ id: string }[]>(
    `SELECT id FROM users WHERE email = $1`,
    [email],
  );

  if (existing.length > 0) {
    console.log(`Admin user already exists: ${email}`);
    await AppDataSource.destroy();
    return;
  }

  // Hash password using Argon2id (65MB memory, 3 iterations, 4 parallelism)
  const passwordHash = await argon2Hash(password, {
    type: argon2id,
    memoryCost: 65540, // 65MB
    timeCost: 3, // 3 iterations
    parallelism: 4,
    saltLength: 16,
  });

  await AppDataSource.query(
    `INSERT INTO users (email, password_hash, name, phone_number, role, is_active)
     VALUES ($1, $2, $3, $4, 'super_admin', true)`,
    [email, passwordHash, name, phone],
  );

  console.log(`Admin user created: ${email} | Phone: ${phone}`);
  await AppDataSource.destroy();
}

seedAdmin().catch((err: unknown) => {
  console.error(
    'Admin seed failed:',
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
