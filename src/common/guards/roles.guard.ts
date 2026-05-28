import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { ROLE_PRIVILEGE, UserRole } from '../constants/user-role.enum';
import { JwtPayload } from '../decorators/current-user.decorator';

/**
 * RolesGuard supports hierarchical access: a higher-privilege role
 * automatically satisfies a lower-privilege requirement.
 * Example: an endpoint declaring @Roles(UserRole.AGENT) is also accessible
 * to SUPER_ADMIN. Hierarchy is applied because the super admin
 * legitimately needs visibility into all lower-tier operations.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user: JwtPayload }>();
    const user = request.user;

    if (!user || !user.role) {
      throw new ForbiddenException('Access denied');
    }

    const actorPrivilege = ROLE_PRIVILEGE[user.role as UserRole] ?? -1;
    const minRequiredPrivilege = Math.min(
      ...requiredRoles.map(
        (r) => ROLE_PRIVILEGE[r] ?? Number.POSITIVE_INFINITY,
      ),
    );

    if (actorPrivilege < minRequiredPrivilege) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
