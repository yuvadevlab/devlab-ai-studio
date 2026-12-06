import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { extractAuthRoles, isM2mCaller, type DevLabRequestUser } from "@yuva-devlab/auth-server";
import { IS_PUBLIC_KEY } from "./public.decorator";
import { ROLES_KEY } from "./roles.decorator";
import type { StudioRole } from "./studio-roles";

/**
 * Enforces `@Roles(...)` metadata on authenticated Studio Control Plane routes
 * using `@yuva-devlab/auth-server` RBAC helpers.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const requiredRoles = this.reflector.getAllAndOverride<StudioRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: DevLabRequestUser }>();
    const user = request.user;
    if (isM2mCaller(user)) {
      return true;
    }

    const callerRoles = extractAuthRoles(user);
    const hasAccess = requiredRoles.some((role) => callerRoles.includes(role));
    if (!hasAccess) {
      throw new ForbiddenException("Insufficient permissions for this Studio resource");
    }

    return true;
  }
}
