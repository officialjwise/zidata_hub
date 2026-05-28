/**
 * Supported telecom networks (Ghana).
 *
 * Three operators live in the database enum: MTN, TELECEL, AIRTELTIGO.
 *
 * Naming note: TELECEL is the legal operator in Ghana since Vodafone Ghana
 * was acquired and rebranded as Telecel in April 2023. JestDataPlug's API
 * still returns "Vodafone" in some payloads — those map to TELECEL here.
 */
export enum Network {
  MTN = 'MTN',
  TELECEL = 'TELECEL',
  AIRTELTIGO = 'AIRTELTIGO',
}
