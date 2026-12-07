/**
 * @file apps/web/src/lib/auth-roles.ts
 * @description Role-based access helpers delegated to `@yuva-devlab/auth-client`.
 * @module @devlab-ai-studio/web/lib/auth-roles
 */

export {
  DevLabUserRole as StudioUserRole,
  canManageWorkspaceResources as canManageAppsAndProfiles,
  extractUserRoles,
  hasAppAccess,
  isPlatformAdmin,
  type RoleAwareUser,
} from "@yuva-devlab/auth-client";
