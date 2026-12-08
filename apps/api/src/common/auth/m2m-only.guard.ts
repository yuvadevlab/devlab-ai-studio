import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import type { StudioRequestUser } from "./studio-roles";

/**
 * Restricts internal Control Plane endpoints (such as `/resolve`, `/verify-key`,
 * and `/telemetry/ingest`) exclusively to authenticated M2M callers (`dlk_*`).
 */
@Injectable()
export class M2mOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: StudioRequestUser }>();
    const user = request.user;
    if (!user || !("m2m" in user) || user.m2m !== true) {
      throw new ForbiddenException("Endpoint restricted to authenticated M2M service callers");
    }
    return true;
  }
}
