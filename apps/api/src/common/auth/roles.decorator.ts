import { SetMetadata } from "@nestjs/common";
import type { StudioRole } from "./studio-roles";

export const ROLES_KEY = "studio_roles";

/**
 * Restricts a controller or handler to callers holding at least one of the listed roles.
 */
export const Roles = (...roles: StudioRole[]) => SetMetadata(ROLES_KEY, roles);
