import { PricingService } from './pricing.service';

describe('PricingService', () => {
  const service = new PricingService();

  describe('resolvePrice', () => {
    it('returns the bundle amount', () => {
      const price = service.resolvePrice({ amount: '4.00' });
      expect(price).toBe(4);
    });

    it('parses decimals without float drift', () => {
      const price = service.resolvePrice({ amount: '0.10' });
      expect(price).toBeCloseTo(0.1, 5);
    });
  });

  describe('describePrice', () => {
    it('returns price + basePrice mirrors of bundle.amount', () => {
      const desc = service.describePrice({ amount: '5.00' });
      expect(desc).toEqual({ price: 5, basePrice: 5 });
    });
  });
});
