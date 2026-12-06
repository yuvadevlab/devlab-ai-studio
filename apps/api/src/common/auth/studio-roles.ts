import { ForbiddenException } from "@nestjs/common";
import {
  DevLabAuthRole as StudioRole,
  extractAuthRoles as extractRoles,
  extractAuthTenantId as extractTenantId,
  hasTenantAccess,
  isM2mCaller as isM2mUser,
  isPlatformAdminUser as isPlatformAdmin,
  type DevLabRequestUser as StudioRequestUser,
} from "@yuva-devlab/auth-server";

export {
  StudioRole,
  extractRoles,
  extractTenantId,
  hasTenantAccess,
  isM2mUser,
  isPlatformAdmin,
  type StudioRequestUser,
};

/**
 * Enforces tenant ownership for non-admin callers accessing a tenant-scoped resource.
 */
export function assertTenantAccess(
  user: StudioRequestUser | undefined,
  resourceTenantId: string | null | undefined,
  resourceLabel: string,
): void {
  if (!hasTenantAccess(user, resourceTenantId)) {
    throw new ForbiddenException(`Access denied for ${resourceLabel}`);
  }
}
