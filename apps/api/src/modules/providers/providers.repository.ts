import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";

export interface UpsertProviderData {
  slug: string;
  name: string;
  baseUrl: string;
  encryptedApiKey?: string;
  keyMask?: string;
  isActive: boolean;
}

export interface UpsertModelData {
  providerId: string;
  modelId: string;
  displayName: string;
  capabilities: Record<string, boolean>;
  contextWindow: number;
  inputCostPer1M: number;
  outputCostPer1M: number;
  isActive: boolean;
  isDeprecated: boolean;
}

@Injectable()
export class ProvidersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllProviders() {
    return this.prisma.client.provider.findMany({
      where: { archivedAt: null },
      select: {
        id: true,
        slug: true,
        name: true,
        baseUrl: true,
        keyMask: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            models: { where: { archivedAt: null } },
          },
        },
      },
      orderBy: { name: "asc" },
    });
  }

  findProviderBySlug(slug: string) {
    return this.prisma.client.provider.findUnique({ where: { slug } });
  }

  updateProviderBySlug(
    slug: string,
    data: {
      name?: string;
      baseUrl?: string;
      encryptedApiKey?: string;
      keyMask?: string;
      isActive?: boolean;
    },
  ) {
    return this.prisma.client.provider.update({
      where: { slug },
      data,
      select: {
        id: true,
        slug: true,
        name: true,
        baseUrl: true,
        keyMask: true,
        isActive: true,
        updatedAt: true,
        _count: {
          select: { models: true },
        },
      },
    });
  }

  async archiveProviderBySlug(slug: string, providerId: string) {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.modelCatalog.updateMany({
        where: { providerId, archivedAt: null },
        data: { isActive: false, archivedAt: new Date() },
      });
      return tx.provider.update({
        where: { slug },
        data: {
          isActive: false,
          archivedAt: new Date(),
          encryptedApiKey: null,
          keyMask: null,
        },
        select: { id: true, slug: true, name: true },
      });
    });
  }

  deleteProviderBySlug(slug: string) {
    return this.prisma.client.provider.delete({
      where: { slug },
      select: { id: true, slug: true, name: true },
    });
  }

  upsertProvider(data: UpsertProviderData) {
    return this.prisma.client.provider.upsert({
      where: { slug: data.slug },
      create: data,
      update: {
        name: data.name,
        baseUrl: data.baseUrl,
        isActive: data.isActive,
        archivedAt: null,
        ...(data.encryptedApiKey ? { encryptedApiKey: data.encryptedApiKey } : {}),
        ...(data.keyMask ? { keyMask: data.keyMask } : {}),
      },
      select: {
        id: true,
        slug: true,
        name: true,
        baseUrl: true,
        keyMask: true,
        isActive: true,
        updatedAt: true,
      },
    });
  }

  findActiveModels() {
    return this.prisma.client.modelCatalog.findMany({
      where: { isActive: true, archivedAt: null, provider: { archivedAt: null } },
      include: {
        provider: {
          select: { id: true, slug: true, name: true },
        },
      },
      orderBy: { displayName: "asc" },
    });
  }

  upsertModel(data: UpsertModelData) {
    return this.prisma.client.modelCatalog.upsert({
      where: { providerId_modelId: { providerId: data.providerId, modelId: data.modelId } },
      create: data,
      update: {
        displayName: data.displayName,
        capabilities: data.capabilities,
        contextWindow: data.contextWindow,
        inputCostPer1M: data.inputCostPer1M,
        outputCostPer1M: data.outputCostPer1M,
        isActive: data.isActive,
        isDeprecated: data.isDeprecated,
        archivedAt: null,
      },
    });
  }

  findModelById(id: string) {
    return this.prisma.client.modelCatalog.findUnique({ where: { id } });
  }

  archiveModelById(id: string) {
    return this.prisma.client.modelCatalog.update({
      where: { id },
      data: { isActive: false, archivedAt: new Date() },
      select: { id: true, modelId: true, displayName: true },
    });
  }

  deleteModelById(id: string) {
    return this.prisma.client.modelCatalog.delete({
      where: { id },
      select: { id: true, modelId: true, displayName: true },
    });
  }

  async findActiveProfileUsingProvider(providerId: string) {
    const models = await this.prisma.client.modelCatalog.findMany({
      where: { providerId },
      select: { id: true },
    });
    if (models.length === 0) return null;
    const modelIds = new Set(models.map((m) => m.id));
    return this.findActiveProfileMatchingModels(modelIds);
  }

  findActiveProfileUsingModel(modelId: string) {
    return this.findActiveProfileMatchingModels(new Set([modelId]));
  }

  async hasHistoricalReferencesForProvider(providerId: string): Promise<boolean> {
    const attemptCount = await this.prisma.client.llmAttempt.count({ where: { providerId } });
    if (attemptCount > 0) return true;

    const models = await this.prisma.client.modelCatalog.findMany({
      where: { providerId },
      select: { id: true },
    });
    if (models.length === 0) return false;
    const modelIds = models.map((m) => m.id);
    const versionCount = await this.prisma.client.aiProfileVersion.count({
      where: {
        OR: [
          { primaryModelId: { in: modelIds } },
          { fastModelId: { in: modelIds } },
          { qualityModelId: { in: modelIds } },
          { fallbackModelIds: { hasSome: modelIds } },
        ],
      },
    });
    return versionCount > 0;
  }

  async hasHistoricalReferencesForModel(modelId: string): Promise<boolean> {
    const [attemptCount, versionCount] = await Promise.all([
      this.prisma.client.llmAttempt.count({ where: { modelId } }),
      this.prisma.client.aiProfileVersion.count({
        where: {
          OR: [
            { primaryModelId: modelId },
            { fastModelId: modelId },
            { qualityModelId: modelId },
            { fallbackModelIds: { has: modelId } },
          ],
        },
      }),
    ]);
    return attemptCount > 0 || versionCount > 0;
  }

  private async findActiveProfileMatchingModels(modelIds: Set<string>) {
    const profiles = await this.prisma.client.aiProfile.findMany({
      include: {
        versions: {
          orderBy: { version: "desc" },
          select: {
            id: true,
            version: true,
            primaryModelId: true,
            fastModelId: true,
            qualityModelId: true,
            fallbackModelIds: true,
          },
        },
      },
    });

    for (const profile of profiles) {
      const active =
        profile.versions.find((v) => v.id === profile.publishedVersionId) ?? profile.versions[0];
      if (!active) continue;
      const usesModel =
        modelIds.has(active.primaryModelId) ||
        Boolean(active.fastModelId && modelIds.has(active.fastModelId)) ||
        Boolean(active.qualityModelId && modelIds.has(active.qualityModelId)) ||
        active.fallbackModelIds.some((id) => modelIds.has(id));
      if (usesModel) {
        return { profileName: profile.name, profileSlug: profile.slug, version: active.version };
      }
    }
    return null;
  }
}
