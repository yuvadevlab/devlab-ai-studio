/**
 * @file apps/web/src/lib/auth-roles.ts
 * @description Role-based access helpers and Studio capability hook delegated to `@yuva-devlab/auth-client`.
 * @module @devlab-ai-studio/web/lib/auth-roles
 */

import { DevLabUserRole, usePermissionCheck } from "@yuva-devlab/auth-client";

export {
  DevLabUserRole as StudioUserRole,
  canManageWorkspaceResources as canManageAppsAndProfiles,
  extractUserRoles,
  hasAppAccess,
  isPlatformAdmin,
  type RoleAwareUser,
} from "@yuva-devlab/auth-client";

/** Roles allowed to create/modify consumer apps and AI profiles. */
export const STUDIO_WRITE_ROLES = [
  DevLabUserRole.SUPER_ADMIN,
  DevLabUserRole.ADMIN,
  DevLabUserRole.DEVELOPER,
  DevLabUserRole.OPERATOR,
] as const;

/** Roles allowed to manage platform-level providers and model catalog entries. */
export const STUDIO_PLATFORM_ADMIN_ROLES = [
  DevLabUserRole.SUPER_ADMIN,
  DevLabUserRole.ADMIN,
] as const;

/**
 * Capability flags for the active DevLab AI Studio user.
 */
export interface StudioAccessState {
  canWriteStudio: boolean;
  canManagePlatform: boolean;
  isReadOnly: boolean;
  isLoading: boolean;
}

/**
 * Resolves Studio RBAC capabilities from the active DevLab auth session.
 */
export function useStudioAccess(): StudioAccessState {
  const writeCheck = usePermissionCheck({ roles: STUDIO_WRITE_ROLES });
  const adminCheck = usePermissionCheck({ roles: STUDIO_PLATFORM_ADMIN_ROLES });

  return {
    canWriteStudio: writeCheck.allowed,
    canManagePlatform: adminCheck.allowed,
    isReadOnly: !writeCheck.allowed,
    isLoading: writeCheck.isLoading || adminCheck.isLoading,
  };
}
