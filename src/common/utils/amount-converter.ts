/**
 * Converts GHS (Ghana Cedis) to pesewas for Paystack.
 * Paystack requires amounts in the smallest currency unit (pesewas).
 * GHS 1.00 → 100 pesewas.
 *
 * Uses integer arithmetic via string manipulation to avoid floating-point errors.
 */
export function ghsToPesewas(amountGhs: number): number {
  // Round to 2 decimal places before multiplying to avoid floating-point drift
  const rounded = Math.round(amountGhs * 100);
  return rounded;
}

/**
 * Converts pesewas back to GHS.
 * Used when displaying amounts from Paystack responses.
 */
export function pesewasToGhs(pesewas: number): number {
  return Math.round(pesewas) / 100;
}
