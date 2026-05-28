/**
 * Platform roles.
 *
 * - GUEST        pre-auth/no account; can place a one-shot order and pay via Paystack, nothing else.
 * - CUSTOMER     registered end-user. Wallet exists for refund credits only.
 * - SUPER_ADMIN  internal staff with full platform access.
 *
 * Role hierarchy used by RolesGuard:
 *   SUPER_ADMIN > CUSTOMER > GUEST
 */
export enum UserRole {
  GUEST = 'guest',
  CUSTOMER = 'customer',
  SUPER_ADMIN = 'super_admin',
}

export const ROLE_PRIVILEGE: Record<UserRole, number> = {
  [UserRole.GUEST]: 0,
  [UserRole.CUSTOMER]: 10,
  [UserRole.SUPER_ADMIN]: 100,
};
