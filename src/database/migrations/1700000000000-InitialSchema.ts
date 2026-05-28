import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Squashed initial schema for the slim Zidata Hub backend.
 *
 * Creates every kept table in one transaction. Drops agent / fulfillment /
 * supplier / SMS / sandbox concepts entirely — they were never part of this
 * codebase's lineage. All monetary columns are DECIMAL — never float. All
 * primary keys use gen_random_uuid(). Foreign keys use ON DELETE RESTRICT
 * for anything financial.
 */
export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // ─── ENUM types ───────────────────────────────────────────────────────────
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE user_role_enum AS ENUM ('guest', 'customer', 'super_admin');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE network_enum AS ENUM ('MTN', 'TELECEL', 'AIRTELTIGO');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE bundle_type_enum AS ENUM ('data');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE order_status_enum AS ENUM (
          'pending_payment', 'paid', 'cancelled', 'refunded', 'expired'
        );
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE order_channel_enum AS ENUM ('guest', 'customer');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE payment_status_enum AS ENUM ('pending', 'success', 'failed', 'refunded');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE ledger_direction_enum AS ENUM ('credit', 'debit');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE ledger_category_enum AS ENUM ('purchase', 'refund', 'adjustment');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE refund_status_enum AS ENUM ('pending', 'succeeded', 'failed');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `);

    // ─── updated_at trigger function ──────────────────────────────────────────
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION set_updated_at()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // ─── users ────────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id"             UUID            NOT NULL DEFAULT gen_random_uuid(),
        "email"          VARCHAR(255)    NOT NULL,
        "password_hash"  VARCHAR(255),
        "name"           VARCHAR(100)    NOT NULL,
        "phone_number"   VARCHAR(20),
        "role"           user_role_enum  NOT NULL DEFAULT 'customer',
        "is_active"      BOOLEAN         NOT NULL DEFAULT TRUE,
        "email_verified" BOOLEAN         NOT NULL DEFAULT FALSE,
        "mfa_enabled"    BOOLEAN         NOT NULL DEFAULT FALSE,
        "oauth_provider" VARCHAR(50),
        "oauth_subject"  VARCHAR(255),
        "deleted_at"     TIMESTAMPTZ,
        "created_at"     TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
        "updated_at"     TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
        CONSTRAINT "pk_users" PRIMARY KEY ("id"),
        CONSTRAINT "uq_users_email" UNIQUE ("email")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_email" ON "users" ("email");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_phone_number" ON "users" ("phone_number");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_oauth_provider_subject" ON "users" ("oauth_provider", "oauth_subject");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_deleted_at" ON "users" ("deleted_at");`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_users_updated_at"
      BEFORE UPDATE ON "users"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── saved_recipients ─────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "saved_recipients" (
        "id"            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"       UUID         NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "label"         VARCHAR(100),
        "phone_number"  VARCHAR(20)  NOT NULL,
        "network"       network_enum,
        "last_used_at"  TIMESTAMPTZ,
        "use_count"     INT          NOT NULL DEFAULT 0,
        "deleted_at"    TIMESTAMPTZ,
        "created_at"    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        "updated_at"    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_saved_recipients_user_phone"
        ON "saved_recipients"("user_id", "phone_number")
        WHERE "deleted_at" IS NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_saved_recipients_user_last_used"
        ON "saved_recipients"("user_id", "last_used_at" DESC NULLS LAST)
        WHERE "deleted_at" IS NULL;
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_saved_recipients_updated_at"
      BEFORE UPDATE ON "saved_recipients"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── bundles ──────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "bundles" (
        "id"            UUID               NOT NULL DEFAULT gen_random_uuid(),
        "public_id"     VARCHAR(64)        NOT NULL,
        "name"          VARCHAR(150)       NOT NULL,
        "description"   TEXT,
        "network"       network_enum       NOT NULL,
        "bundle_type"   bundle_type_enum   NOT NULL,
        "amount"        DECIMAL(10,2)      NOT NULL CHECK (amount > 0),
        "provider_code" VARCHAR(100),
        "data_volume"   VARCHAR(50),
        "validity_days" INT,
        "is_active"     BOOLEAN            NOT NULL DEFAULT TRUE,
        "sort_order"    INT                NOT NULL DEFAULT 0,
        "deleted_at"    TIMESTAMPTZ,
        "created_at"    TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
        "updated_at"    TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
        CONSTRAINT "pk_bundles" PRIMARY KEY ("id"),
        CONSTRAINT "uq_bundles_public_id" UNIQUE ("public_id")
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_bundles_catalog"
        ON "bundles" ("network", "is_active", "sort_order");
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_bundles_deleted_at" ON "bundles" ("deleted_at");`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_bundles_updated_at"
      BEFORE UPDATE ON "bundles"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── orders ───────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "orders" (
        "id"              UUID                NOT NULL DEFAULT gen_random_uuid(),
        "reference_code"  VARCHAR(20)         NOT NULL,
        "idempotency_key" VARCHAR(36)         NOT NULL,
        "user_id"         UUID,
        "bundle_id"       UUID                NOT NULL,
        "amount"          DECIMAL(10,2)       NOT NULL CHECK (amount > 0),
        "network"         network_enum        NOT NULL,
        "bundle_type"     bundle_type_enum    NOT NULL,
        "phone_number"    VARCHAR(20)         NOT NULL,
        "email"           VARCHAR(255),
        "status"          order_status_enum   NOT NULL DEFAULT 'pending_payment',
        "channel"         order_channel_enum  NOT NULL DEFAULT 'customer',
        "deleted_at"      TIMESTAMPTZ,
        "created_at"      TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
        "updated_at"      TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
        CONSTRAINT "pk_orders" PRIMARY KEY ("id"),
        CONSTRAINT "uq_orders_reference_code"  UNIQUE ("reference_code"),
        CONSTRAINT "uq_orders_idempotency_key" UNIQUE ("idempotency_key"),
        CONSTRAINT "fk_orders_user_id"
          FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "fk_orders_bundle_id"
          FOREIGN KEY ("bundle_id") REFERENCES "bundles"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_orders_user_created" ON "orders" ("user_id", "created_at" DESC);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_orders_status_created" ON "orders" ("status", "created_at");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_orders_phone_created" ON "orders" ("phone_number", "created_at" DESC);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_orders_deleted_at" ON "orders" ("deleted_at");`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_orders_updated_at"
      BEFORE UPDATE ON "orders"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── payments ─────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "payments" (
        "id"                  UUID                NOT NULL DEFAULT gen_random_uuid(),
        "order_id"            UUID                NOT NULL,
        "paystack_reference"  VARCHAR(100)        NOT NULL,
        "amount"              DECIMAL(10,2)       NOT NULL CHECK (amount > 0),
        "status"              payment_status_enum NOT NULL DEFAULT 'pending',
        "raw_response"        JSONB,
        "paid_at"             TIMESTAMPTZ,
        "created_at"          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
        "updated_at"          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
        CONSTRAINT "pk_payments" PRIMARY KEY ("id"),
        CONSTRAINT "uq_payments_order_id" UNIQUE ("order_id"),
        CONSTRAINT "uq_payments_paystack_reference" UNIQUE ("paystack_reference"),
        CONSTRAINT "fk_payments_order_id"
          FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_payments_status_created" ON "payments" ("status", "created_at");`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_payments_updated_at"
      BEFORE UPDATE ON "payments"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── wallets ──────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "wallets" (
        "id"         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id"    UUID            NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
        "balance"    DECIMAL(15,2)   NOT NULL DEFAULT 0.00,
        "currency"   VARCHAR(3)      NOT NULL DEFAULT 'GHS',
        "created_at" TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
        "updated_at" TIMESTAMPTZ     NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_wallets_user_id" ON "wallets" ("user_id");`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_wallets_updated_at"
      BEFORE UPDATE ON "wallets"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── wallet_ledger ────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "wallet_ledger" (
        "id"              UUID                  PRIMARY KEY DEFAULT gen_random_uuid(),
        "wallet_id"       UUID                  NOT NULL REFERENCES "wallets"("id") ON DELETE RESTRICT,
        "direction"       ledger_direction_enum NOT NULL,
        "amount"          DECIMAL(15,2)         NOT NULL CHECK (amount > 0),
        "balance_after"   DECIMAL(15,2)         NOT NULL CHECK (balance_after >= 0),
        "category"        ledger_category_enum  NOT NULL,
        "reference_type"  VARCHAR(50),
        "reference_id"    UUID,
        "idempotency_key" VARCHAR(80),
        "description"     VARCHAR(255),
        "actor_id"        UUID,
        "actor_type"      VARCHAR(20),
        "metadata"        JSONB,
        "created_at"      TIMESTAMPTZ           NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_wallet_ledger_wallet_created" ON "wallet_ledger"("wallet_id", "created_at" DESC);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_wallet_ledger_reference" ON "wallet_ledger"("reference_type", "reference_id");`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_wallet_ledger_idempotency" ON "wallet_ledger"("idempotency_key") WHERE "idempotency_key" IS NOT NULL;`,
    );
    // Append-only enforcement at the database level.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION wallet_ledger_block_mutations()
      RETURNS TRIGGER AS $$
      BEGIN
        RAISE EXCEPTION 'wallet_ledger is append-only: % not allowed', TG_OP;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_wallet_ledger_no_update"
      BEFORE UPDATE OR DELETE ON "wallet_ledger"
      FOR EACH ROW EXECUTE FUNCTION wallet_ledger_block_mutations();
    `);

    // ─── refunds ──────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "refunds" (
        "id"              UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id"        UUID                NOT NULL UNIQUE REFERENCES "orders"("id") ON DELETE RESTRICT,
        "user_id"         UUID                NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "amount"          DECIMAL(10,2)       NOT NULL CHECK (amount > 0),
        "status"          refund_status_enum  NOT NULL DEFAULT 'pending',
        "reason"          VARCHAR(255)        NOT NULL,
        "ledger_entry_id" UUID                REFERENCES "wallet_ledger"("id") ON DELETE RESTRICT,
        "initiated_by"    UUID,
        "metadata"        JSONB,
        "failure_reason"  TEXT,
        "completed_at"    TIMESTAMPTZ,
        "created_at"      TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
        "updated_at"      TIMESTAMPTZ         NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_refunds_status_created" ON "refunds"("status", "created_at");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_refunds_user" ON "refunds"("user_id", "created_at" DESC);`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "trg_refunds_updated_at"
      BEFORE UPDATE ON "refunds"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── audit_logs (append-only at the application layer) ───────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id"          UUID          NOT NULL DEFAULT gen_random_uuid(),
        "entity_type" VARCHAR(100)  NOT NULL,
        "entity_id"   UUID          NOT NULL,
        "action"      VARCHAR(100)  NOT NULL,
        "actor_id"    UUID,
        "actor_type"  VARCHAR(20)   NOT NULL DEFAULT 'system',
        "metadata"    JSONB,
        "ip_address"  VARCHAR(45),
        "created_at"  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        CONSTRAINT "pk_audit_logs" PRIMARY KEY ("id")
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_audit_entity" ON "audit_logs" ("entity_type", "entity_id");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_audit_actor" ON "audit_logs" ("actor_id", "created_at");`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_audit_action" ON "audit_logs" ("action", "created_at");`,
    );

    // ─── system_settings ──────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "system_settings" (
        "id"          UUID          NOT NULL DEFAULT gen_random_uuid(),
        "key"         VARCHAR(100)  NOT NULL,
        "value"       TEXT          NOT NULL,
        "description" TEXT,
        "is_public"   BOOLEAN       NOT NULL DEFAULT FALSE,
        "created_at"  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        "updated_at"  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
        CONSTRAINT "pk_system_settings" PRIMARY KEY ("id"),
        CONSTRAINT "uq_system_settings_key" UNIQUE ("key")
      );
    `);
    await queryRunner.query(`
      CREATE TRIGGER "trg_system_settings_updated_at"
      BEFORE UPDATE ON "system_settings"
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    // ─── Seed: default settings ───────────────────────────────────────────────
    await queryRunner.query(`
      INSERT INTO "system_settings" ("key", "value", "description", "is_public")
      VALUES
        ('otp.max_attempts', '5', 'Maximum OTP attempts before lockout', false),
        ('order.pending_expiry_minutes', '30', 'Minutes before pending_payment orders expire', false),
        ('catalog.cache_ttl_seconds', '300', 'Catalog cache TTL in seconds', false),
        ('platform.support_email', 'support@example.com', 'Public support email', true)
      ON CONFLICT ("key") DO NOTHING;
    `);

    // Retail per-GB defaults, one per network.
    const pricingDefaults: Array<[string, string, string]> = [
      ['MTN', '5.00', 'MTN'],
      ['TELECEL', '4.50', 'Telecel (Vodafone Ghana)'],
      ['AIRTELTIGO', '4.90', 'AirtelTigo'],
    ];
    for (const [network, retail, label] of pricingDefaults) {
      await queryRunner.query(
        `INSERT INTO "system_settings" ("key", "value", "description", "is_public")
         VALUES ($1, $2, $3, false)
         ON CONFLICT ("key") DO NOTHING;`,
        [
          `pricing.retail_unit_per_gb.${network}`,
          retail,
          `Retail per-GB unit price (GHS) for ${label}.`,
        ],
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "system_settings" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "audit_logs" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "refunds" CASCADE;`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "trg_wallet_ledger_no_update" ON "wallet_ledger";`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS wallet_ledger_block_mutations();`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "wallet_ledger" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "wallets" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payments" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "orders" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "bundles" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "saved_recipients" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users" CASCADE;`);

    await queryRunner.query(
      `DROP FUNCTION IF EXISTS set_updated_at() CASCADE;`,
    );

    await queryRunner.query(`DROP TYPE IF EXISTS refund_status_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS ledger_category_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS ledger_direction_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS payment_status_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS order_channel_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS order_status_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS bundle_type_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS network_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS user_role_enum;`);
  }
}
