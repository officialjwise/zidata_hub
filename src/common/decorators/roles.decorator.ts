import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../constants/user-role.enum';

export const ROLES_KEY = 'roles';

/**
 * Restrict a route to users with the specified role(s).
 * Works in conjunction with RolesGuard.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
