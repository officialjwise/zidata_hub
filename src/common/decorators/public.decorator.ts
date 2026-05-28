import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Mark a route as public — bypasses the global JwtAuthGuard.
 * Use on routes that must be accessible without authentication
 * (catalog browsing, order creation, payment initialization, webhooks).
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
