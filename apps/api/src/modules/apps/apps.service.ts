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
import { CryptoService } from "../../common/crypto/crypto.service";
import { AppsRepository } from "./apps.repository";

@Injectable()
export class AppsService {
  private readonly logger = new Logger(AppsService.name);

  constructor(
    private readonly repository: AppsRepository,
    private readonly crypto: CryptoService,
  ) {}

  listApps(user?: StudioRequestUser) {
    this.logger.info("[listApps] Listing registered consumer apps");
    if (isPlatformAdmin(user)) {
      return this.repository.findAll();
    }
    const tenantId = extractTenantId(user);
    if (!tenantId) {
      return [];
    }
    return this.repository.findAll(tenantId);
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
