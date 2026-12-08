import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { HttpHeader, StudioApiRoute } from "@devlab-ai-studio/shared-types";
import {
  createConsumerAppSchema,
  updateConsumerAppSchema,
  verifyAppKeySchema,
  type CreateConsumerAppInput,
  type UpdateConsumerAppInput,
  type VerifyAppKeyInput,
} from "@devlab-ai-studio/validation";
import { CurrentStudioUser } from "../../common/auth/current-user.decorator";
import { M2mOnlyGuard } from "../../common/auth/m2m-only.guard";
import { Roles } from "../../common/auth/roles.decorator";
import { StudioRole, type StudioRequestUser } from "../../common/auth/studio-roles";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AppsService } from "./apps.service";

@ApiTags(StudioApiRoute.APPS)
@Controller(StudioApiRoute.APPS)
export class AppsController {
  constructor(private readonly appsService: AppsService) {}

  @Get()
  @ApiOperation({
    summary: "List registered consumer apps (scoped to caller tenant for non-admins)",
  })
  listApps(
    @CurrentStudioUser() user?: StudioRequestUser,
    @Headers(HttpHeader.AUTHORIZATION_LOWER) authHeader?: string,
  ) {
    return this.appsService.listApps(user, authHeader);
  }

  @Post(StudioApiRoute.APPS_SYNC_PORTAL)
  @Roles(StudioRole.SUPER_ADMIN, StudioRole.ADMIN, StudioRole.DEVELOPER, StudioRole.OPERATOR)
  @ApiOperation({ summary: "Pull and sync registered apps from DevLab Portal" })
  async syncFromPortalCatalog(
    @CurrentStudioUser() user?: StudioRequestUser,
    @Headers(HttpHeader.AUTHORIZATION_LOWER) authHeader?: string,
  ) {
    const syncedCount = authHeader
      ? await this.appsService.pullAppsFromPortal(authHeader, user)
      : 0;
    const apps = await this.appsService.listApps(user);
    return { syncedCount, apps };
  }

  @Post()
  @Roles(StudioRole.SUPER_ADMIN, StudioRole.ADMIN, StudioRole.DEVELOPER, StudioRole.OPERATOR)
  @ApiOperation({ summary: "Register a new consumer app and issue a one-time API key" })
  createApp(
    @Body(new ZodValidationPipe(createConsumerAppSchema)) body: CreateConsumerAppInput,
    @CurrentStudioUser() user?: StudioRequestUser,
  ) {
    return this.appsService.createApp(body, user);
  }

  @Patch(":slug")
  @Roles(StudioRole.SUPER_ADMIN, StudioRole.ADMIN, StudioRole.DEVELOPER, StudioRole.OPERATOR)
  @ApiOperation({ summary: "Update consumer app settings, budget, or active status" })
  updateApp(
    @Param("slug") slug: string,
    @Body(new ZodValidationPipe(updateConsumerAppSchema)) body: UpdateConsumerAppInput,
    @CurrentStudioUser() user?: StudioRequestUser,
  ) {
    return this.appsService.updateApp(slug, body, user);
  }

  @Delete(":slug")
  @Roles(StudioRole.SUPER_ADMIN, StudioRole.ADMIN, StudioRole.DEVELOPER, StudioRole.OPERATOR)
  @ApiOperation({ summary: "Delete a registered consumer app" })
  deleteApp(@Param("slug") slug: string, @CurrentStudioUser() user?: StudioRequestUser) {
    return this.appsService.deleteApp(slug, user);
  }

  @Post(`:slug/${StudioApiRoute.APPS_ROTATE_KEY}`)
  @Roles(StudioRole.SUPER_ADMIN, StudioRole.ADMIN, StudioRole.DEVELOPER, StudioRole.OPERATOR)
  @ApiOperation({ summary: "Rotate gateway API key for a consumer app" })
  rotateAppKey(@Param("slug") slug: string, @CurrentStudioUser() user?: StudioRequestUser) {
    return this.appsService.rotateAppKey(slug, user);
  }

  @Post(StudioApiRoute.APPS_VERIFY_KEY)
  @UseGuards(M2mOnlyGuard)
  @ApiOperation({ summary: "Verify a consumer app gateway key and return app metadata" })
  verifyAppKey(@Body(new ZodValidationPipe(verifyAppKeySchema)) body: VerifyAppKeyInput) {
    return this.appsService.verifyAppKey(body.appKey);
  }

  @Post(StudioApiRoute.APPS_SYNC)
  @Roles(StudioRole.SUPER_ADMIN, StudioRole.ADMIN)
  @ApiOperation({ summary: "Idempotently sync a RegisteredApp from DevLab Portal" })
  syncApp(
    @Body()
    body: {
      slug: string;
      name: string;
      ownerEmail: string;
      isActive?: boolean;
      tenantId?: string | null;
    },
  ) {
    return this.appsService.syncFromPortal(body);
  }
}
