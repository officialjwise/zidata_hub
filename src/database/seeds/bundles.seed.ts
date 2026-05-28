import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { AppDataSource } from '../data-source';

dotenv.config({ path: path.resolve(__dirname, '../../../.env.development') });

interface BundleSeed {
  name: string;
  description: string;
  network: string;
  bundle_type: string;
  amount: string;
  provider_code: string;
  data_volume: string | null;
  validity_days: number | null;
  sort_order: number;
}

/**
 * Idempotent MTN bundle seed.
 * Represents real Ghanaian MTN data and airtime plans.
 * Running multiple times will not create duplicates — checks by provider_code.
 */
const MTN_BUNDLES: BundleSeed[] = [
  // ── Data Bundles ──────────────────────────────────────────────────────────
  {
    name: 'MTN 100MB Data Bundle',
    description: '100MB data valid for 1 day',
    network: 'MTN',
    bundle_type: 'data',
    amount: '0.50',
    provider_code: 'MTN_DATA_100MB_1D',
    data_volume: '100MB',
    validity_days: 1,
    sort_order: 10,
  },
  {
    name: 'MTN 500MB Data Bundle',
    description: '500MB data valid for 7 days',
    network: 'MTN',
    bundle_type: 'data',
    amount: '2.00',
    provider_code: 'MTN_DATA_500MB_7D',
    data_volume: '500MB',
    validity_days: 7,
    sort_order: 20,
  },
  {
    name: 'MTN 1GB Data Bundle',
    description: '1GB data valid for 30 days',
    network: 'MTN',
    bundle_type: 'data',
    amount: '5.00',
    provider_code: 'MTN_DATA_1GB_30D',
    data_volume: '1GB',
    validity_days: 30,
    sort_order: 30,
  },
  {
    name: 'MTN 2GB Data Bundle',
    description: '2GB data valid for 30 days',
    network: 'MTN',
    bundle_type: 'data',
    amount: '10.00',
    provider_code: 'MTN_DATA_2GB_30D',
    data_volume: '2GB',
    validity_days: 30,
    sort_order: 40,
  },
  {
    name: 'MTN 5GB Data Bundle',
    description: '5GB data valid for 30 days',
    network: 'MTN',
    bundle_type: 'data',
    amount: '20.00',
    provider_code: 'MTN_DATA_5GB_30D',
    data_volume: '5GB',
    validity_days: 30,
    sort_order: 50,
  },
  {
    name: 'MTN 10GB Data Bundle',
    description: '10GB data valid for 30 days',
    network: 'MTN',
    bundle_type: 'data',
    amount: '35.00',
    provider_code: 'MTN_DATA_10GB_30D',
    data_volume: '10GB',
    validity_days: 30,
    sort_order: 60,
  },
  // ── Airtime Bundles ───────────────────────────────────────────────────────
  {
    name: 'MTN Airtime GHS 1',
    description: 'GHS 1.00 airtime top-up',
    network: 'MTN',
    bundle_type: 'airtime',
    amount: '1.00',
    provider_code: 'MTN_AIRTIME_1',
    data_volume: null,
    validity_days: null,
    sort_order: 100,
  },
  {
    name: 'MTN Airtime GHS 2',
    description: 'GHS 2.00 airtime top-up',
    network: 'MTN',
    bundle_type: 'airtime',
    amount: '2.00',
    provider_code: 'MTN_AIRTIME_2',
    data_volume: null,
    validity_days: null,
    sort_order: 110,
  },
  {
    name: 'MTN Airtime GHS 5',
    description: 'GHS 5.00 airtime top-up',
    network: 'MTN',
    bundle_type: 'airtime',
    amount: '5.00',
    provider_code: 'MTN_AIRTIME_5',
    data_volume: null,
    validity_days: null,
    sort_order: 120,
  },
  {
    name: 'MTN Airtime GHS 10',
    description: 'GHS 10.00 airtime top-up',
    network: 'MTN',
    bundle_type: 'airtime',
    amount: '10.00',
    provider_code: 'MTN_AIRTIME_10',
    data_volume: null,
    validity_days: null,
    sort_order: 130,
  },
  {
    name: 'MTN Airtime GHS 20',
    description: 'GHS 20.00 airtime top-up',
    network: 'MTN',
    bundle_type: 'airtime',
    amount: '20.00',
    provider_code: 'MTN_AIRTIME_20',
    data_volume: null,
    validity_days: null,
    sort_order: 140,
  },
];

async function seedBundles(): Promise<void> {
  await AppDataSource.initialize();

  let created = 0;
  let skipped = 0;

  for (const bundle of MTN_BUNDLES) {
    const existing = await AppDataSource.query<{ id: string }[]>(
      `SELECT id FROM bundles WHERE provider_code = $1`,
      [bundle.provider_code],
    );

    if (existing.length > 0) {
      skipped++;
      continue;
    }

    await AppDataSource.query(
      `INSERT INTO bundles
         (name, description, network, bundle_type, amount, provider_code,
          data_volume, validity_days, is_active, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9)`,
      [
        bundle.name,
        bundle.description,
        bundle.network,
        bundle.bundle_type,
        bundle.amount,
        bundle.provider_code,
        bundle.data_volume,
        bundle.validity_days,
        bundle.sort_order,
      ],
    );
    created++;
  }

  console.log(`Bundle seed complete: ${created} created, ${skipped} skipped`);
  await AppDataSource.destroy();
}

seedBundles().catch((err: unknown) => {
  console.error(
    'Bundle seed failed:',
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
