import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Logger } from "@yuva-devlab/logger";
import type { CreateConsumerAppInput, UpdateConsumerAppInput } from "@devlab-ai-studio/validation";
import {
  assertTenantAccess,
  extractTenantId,
  isPlatformAdmin,
  type StudioRequestUser,
} from "../../common/auth/studio-roles";
import { loadApiConfig } from "../../config/api-config";
import { CryptoService } from "../../common/crypto/crypto.service";
import { AppsRepository } from "./apps.repository";

@Injectable()
export class AppsService {
  private readonly logger = new Logger(AppsService.name);

  constructor(
    private readonly repository: AppsRepository,
    private readonly crypto: CryptoService,
  ) {}

  async listApps(user?: StudioRequestUser, authHeader?: string) {
    this.logger.info("[listApps] Listing registered consumer apps");
    if (isPlatformAdmin(user)) {
      const apps = await this.repository.findAll();
      if (apps.length === 0 && authHeader) {
        const synced = await this.pullAppsFromPortal(authHeader, user);
        if (synced > 0) return this.repository.findAll();
      }
      return apps;
    }
    const tenantId = extractTenantId(user);
    if (!tenantId) {
      return [];
    }
    const apps = await this.repository.findAll(tenantId);
    const allowedApps =
      user && "apps" in user && Array.isArray(user.apps)
        ? (user.apps as readonly string[])
        : undefined;
    const filterByAllowedApps = (items: typeof apps) => {
      if (!allowedApps || allowedApps.includes("*")) return items;
      return items.filter((item) => allowedApps.includes(item.slug));
    };

    if (apps.length === 0 && authHeader) {
      const synced = await this.pullAppsFromPortal(authHeader, user);
      if (synced > 0) return filterByAllowedApps(await this.repository.findAll(tenantId));
    }
    return filterByAllowedApps(apps);
  }

  async pullAppsFromPortal(authHeader: string, user?: StudioRequestUser): Promise<number> {
    const portalUrl = loadApiConfig().portalApiUrl.replace(/\/+$/, "");
    if (!portalUrl) return 0;

    try {
      const response = await fetch(`${portalUrl}/api/v1/apps`, {
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) {
        this.logger.warn(`[pullAppsFromPortal] Portal returned HTTP ${response.status}`);
        return 0;
      }
      const payload = (await response.json()) as
        | Array<{
            appId?: string;
            slug?: string;
            name?: string;
            isActive?: boolean;
            tenantId?: string | null;
          }>
        | {
            data?: Array<{
              appId?: string;
              slug?: string;
              name?: string;
              isActive?: boolean;
              tenantId?: string | null;
            }>;
          };
      const portalApps = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload.data
          : [];

      let synced = 0;
      const fallbackOwner =
        user && "email" in user && typeof user.email === "string"
          ? user.email
          : "portal-sync@yuvadevlab.com";
      const fallbackTenantId = extractTenantId(user) ?? null;

      for (const item of portalApps) {
        const slug = (item.slug || item.appId || "").trim();
        if (!slug) continue;
        await this.syncFromPortal({
          slug,
          name: item.name?.trim() || slug,
          ownerEmail: fallbackOwner,
          isActive: item.isActive ?? true,
          tenantId: item.tenantId !== undefined ? item.tenantId : fallbackTenantId,
        });
        synced += 1;
      }

      this.logger.info(`[pullAppsFromPortal] Synced ${synced} app(s) from Portal`);
      return synced;
    } catch (err) {
      this.logger.warn(`[pullAppsFromPortal] Failed to pull apps: ${(err as Error).message}`);
      return 0;
    }
  }

  async createApp(input: CreateConsumerAppInput, user?: StudioRequestUser) {
    this.logger.info(`[createApp] Registering consumer app "${input.slug}"`);
    const tenantId = extractTenantId(user) ?? null;
    if (!isPlatformAdmin(user) && !tenantId) {
      throw new ForbiddenException("Tenant context is required to register a consumer app");
    }

    const existing = await this.repository.findBySlug(input.slug);
    if (existing) {
      throw new ConflictException(`Consumer app "${input.slug}" already exists`);
    }

    const { rawKey, keyHash } = this.crypto.generateAppKey();
    const app = await this.repository.createApp({
      slug: input.slug,
      name: input.name,
      ownerEmail: input.ownerEmail,
      appKeyHash: keyHash,
      mcpEndpointUrl: input.mcpEndpointUrl,
      monthlyBudgetUsd: input.monthlyBudgetUsd,
      tenantId,
    });

    return {
      app,
      appKey: rawKey,
    };
  }

  async updateApp(slug: string, input: UpdateConsumerAppInput, user?: StudioRequestUser) {
    const existing = await this.repository.findBySlug(slug);
    if (!existing) throw new NotFoundException(`Consumer app "${slug}" not found`);
    assertTenantAccess(user, existing.tenantId, `consumer app "${slug}"`);

    this.logger.info(`[updateApp] Updating consumer app "${slug}"`);
    return this.repository.updateBySlug(slug, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.ownerEmail !== undefined ? { ownerEmail: input.ownerEmail } : {}),
      ...(input.mcpEndpointUrl !== undefined ? { mcpEndpointUrl: input.mcpEndpointUrl } : {}),
      ...(input.monthlyBudgetUsd !== undefined ? { monthlyBudgetUsd: input.monthlyBudgetUsd } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
  }

  async deleteApp(slug: string, user?: StudioRequestUser) {
    const existing = await this.repository.findBySlug(slug);
    if (!existing) throw new NotFoundException(`Consumer app "${slug}" not found`);
    assertTenantAccess(user, existing.tenantId, `consumer app "${slug}"`);

    this.logger.info(`[deleteApp] Deleting consumer app "${slug}"`);
    return this.repository.deleteBySlug(slug);
  }

  async rotateAppKey(slug: string, user?: StudioRequestUser) {
    const existing = await this.repository.findBySlug(slug);
    if (!existing) throw new NotFoundException(`Consumer app "${slug}" not found`);
    assertTenantAccess(user, existing.tenantId, `consumer app "${slug}"`);

    this.logger.info(`[rotateAppKey] Rotating gateway key for "${slug}"`);
    const { rawKey, keyHash } = this.crypto.generateAppKey();
    const app = await this.repository.updateBySlug(slug, { appKeyHash: keyHash });
    return { app, appKey: rawKey };
  }

  async verifyAppKey(rawKey: string) {
    const keyHash = this.crypto.hashAppKey(rawKey);
    const app = await this.repository.findByKeyHash(keyHash);
    if (!app || !app.isActive) {
      throw new UnauthorizedException("Invalid or inactive consumer app key");
    }
    return app;
  }

  async syncFromPortal(input: {
    slug: string;
    name: string;
    ownerEmail: string;
    isActive?: boolean;
    tenantId?: string | null;
  }) {
    this.logger.info(`[syncFromPortal] Syncing consumer app "${input.slug}" from Portal`);
    const existing = await this.repository.findBySlug(input.slug);
    if (existing) {
      const app = await this.repository.updateBySlug(input.slug, {
        name: input.name,
        ownerEmail: input.ownerEmail,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.tenantId !== undefined ? { tenantId: input.tenantId } : {}),
      });
      return { app, created: false };
    }

    const { rawKey, keyHash } = this.crypto.generateAppKey();
    const app = await this.repository.createApp({
      slug: input.slug,
      name: input.name,
      ownerEmail: input.ownerEmail,
      appKeyHash: keyHash,
      monthlyBudgetUsd: 25,
      tenantId: input.tenantId ?? null,
    });
    return { app, appKey: rawKey, created: true };
  }
}
