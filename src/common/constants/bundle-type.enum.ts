/**
 * Bundle product types.
 *
 * Per product spec (2026-05-17): the platform sells DATA bundles only.
 * Airtime was previously supported but is intentionally removed —
 * the PostgreSQL enum may still contain the legacy `airtime` value
 * for backwards compatibility with historical rows; new code must not
 * produce or accept it.
 */
export enum BundleType {
  DATA = 'data',
}
