import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { StudioRequestUser } from "./studio-roles";

/**
 * Extracts the authenticated Studio user (JWT claims or M2M marker) from the request.
 */
export const CurrentStudioUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): StudioRequestUser | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: StudioRequestUser }>();
    return request.user;
  },
);
