import { Injectable } from '@nestjs/common';
import { Bundle } from './entities/bundle.entity';

/**
 * Centralised price resolver. Every code path that needs "what is the price
 * of THIS bundle" must call `resolvePrice()` instead of reading `bundle.amount`
 * directly, so future promo pricing / per-region pricing can be slotted in
 * here without scattering conditionals across the codebase.
 *
 * Current rule:
 *   - Everyone pays bundle.amount.
 */
@Injectable()
export class PricingService {
  resolvePrice(bundle: Pick<Bundle, 'amount'>): number {
    return parseFloat(bundle.amount);
  }

  describePrice(bundle: Pick<Bundle, 'amount'>): {
    price: number;
    basePrice: number;
  } {
    const basePrice = parseFloat(bundle.amount);
    return { price: basePrice, basePrice };
  }
}
