import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it } from "vitest";
import { RolesGuard } from "./roles.guard";
import { assertTenantAccess, isPlatformAdmin, StudioRole } from "./studio-roles";

function createMockContext(
  user: unknown,
  roles?: StudioRole[],
  isPublic = false,
): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
    _roles: roles,
    _isPublic: isPublic,
  } as unknown as ExecutionContext;
}

describe("RolesGuard & tenant access", () => {
  it("allows admin roles and blocks developer on admin-only routes", () => {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === "studio_roles") return [StudioRole.SUPER_ADMIN, StudioRole.ADMIN];
        return false;
      },
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(createMockContext({ sub: "u1", role: "super_admin" }))).toBe(true);
    expect(guard.canActivate(createMockContext({ m2m: true }))).toBe(true);
    expect(() => guard.canActivate(createMockContext({ sub: "u2", role: "developer" }))).toThrow(
      ForbiddenException,
    );
  });

  it("enforces tenant isolation for non-admin users", () => {
    expect(isPlatformAdmin({ sub: "u1", role: "admin" })).toBe(true);
    expect(isPlatformAdmin({ sub: "u2", role: "developer" })).toBe(false);

    expect(() =>
      assertTenantAccess({ sub: "u2", role: "developer", tenant_id: "t-1" }, "t-1", "app"),
    ).not.toThrow();

    expect(() =>
      assertTenantAccess({ sub: "u2", role: "developer", tenant_id: "t-1" }, "t-2", "app"),
    ).toThrow(ForbiddenException);
  });
});
