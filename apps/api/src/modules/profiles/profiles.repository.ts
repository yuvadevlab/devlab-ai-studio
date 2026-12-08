import { Injectable } from "@nestjs/common";
import type {
  CreateProfileVersionInput,
  UpdateProfileVersionInput,
} from "@devlab-ai-studio/validation";
import { PrismaService } from "../../common/prisma/prisma.service";

@Injectable()
export class ProfilesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAppBySlug(slug: string) {
    return this.prisma.client.consumerApp.findUnique({ where: { slug } });
  }

  findProfilesByAppId(appId: string) {
    const safeModelInclude = {
      include: {
        provider: {
          select: {
            id: true,
            slug: true,
            name: true,
            baseUrl: true,
            keyMask: true,
            isActive: true,
            archivedAt: true,
          },
        },
      },
    };
    return this.prisma.client.aiProfile.findMany({
      where: { appId },
      include: {
        versions: {
          orderBy: { version: "desc" },
          take: 50,
          include: {
            primaryModel: safeModelInclude,
            fastModel: safeModelInclude,
            qualityModel: safeModelInclude,
          },
        },
      },
      orderBy: { slug: "asc" },
    });
  }

  findProfileWithVersions(appId: string, slug: string) {
    return this.prisma.client.aiProfile.findUnique({
      where: { appId_slug: { appId, slug } },
      include: {
        versions: {
          orderBy: { version: "desc" },
          include: {
            primaryModel: { include: { provider: true } },
            fastModel: { include: { provider: true } },
            qualityModel: { include: { provider: true } },
          },
        },
      },
    });
  }

  async createProfileVersion(appId: string, input: CreateProfileVersionInput) {
    return this.prisma.client.$transaction(async (tx) => {
      let profile = await tx.aiProfile.findUnique({
        where: { appId_slug: { appId, slug: input.slug } },
        include: { versions: { orderBy: { version: "desc" }, take: 1 } },
      });

      if (!profile) {
        profile = await tx.aiProfile.create({
          data: { appId, slug: input.slug, name: input.name },
          include: { versions: true },
        });
      }

      const nextVersion = (profile.versions[0]?.version ?? 0) + 1;
      const createdVersion = await tx.aiProfileVersion.create({
        data: {
          profileId: profile.id,
          version: nextVersion,
          primaryModelId: input.primaryModelId,
          fastModelId: input.fastModelId,
          qualityModelId: input.qualityModelId,
          fallbackModelIds: input.fallbackModelIds,
          starterPrompts: (input.starterPrompts ?? []) as unknown as object,
          ...(input.responseStyle !== undefined
            ? { responseStyle: input.responseStyle as unknown as object }
            : {}),
          creativityPreset: input.creativityPreset,
          temperature: input.temperature,
          maxTurns: input.maxTurns,
          maxTokens: input.maxTokens,
          featureFlags: input.featureFlags,
          enabledToolNamespaces: input.enabledToolNamespaces,
          systemPrompt: input.systemPrompt,
        },
      });

      if (input.publish) {
        await tx.aiProfile.update({
          where: { id: profile.id },
          data: { name: input.name, publishedVersionId: createdVersion.id },
        });
      } else if (profile.name !== input.name) {
        await tx.aiProfile.update({
          where: { id: profile.id },
          data: { name: input.name },
        });
      }

      return { profileId: profile.id, version: createdVersion };
    });
  }

  async updateProfileVersion(
    profileId: string,
    versionId: string,
    input: UpdateProfileVersionInput,
  ) {
    return this.prisma.client.$transaction(async (tx) => {
      const updatedVersion = await tx.aiProfileVersion.update({
        where: { id: versionId },
        data: {
          ...(input.primaryModelId !== undefined ? { primaryModelId: input.primaryModelId } : {}),
          ...(input.fastModelId !== undefined ? { fastModelId: input.fastModelId } : {}),
          ...(input.qualityModelId !== undefined ? { qualityModelId: input.qualityModelId } : {}),
          ...(input.fallbackModelIds !== undefined
            ? { fallbackModelIds: input.fallbackModelIds }
            : {}),
          ...(input.starterPrompts !== undefined
            ? { starterPrompts: input.starterPrompts as unknown as object }
            : {}),
          ...(input.responseStyle !== undefined
            ? { responseStyle: input.responseStyle as unknown as object }
            : {}),
          ...(input.creativityPreset !== undefined
            ? { creativityPreset: input.creativityPreset }
            : {}),
          ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
          ...(input.maxTurns !== undefined ? { maxTurns: input.maxTurns } : {}),
          ...(input.maxTokens !== undefined ? { maxTokens: input.maxTokens } : {}),
          ...(input.featureFlags !== undefined ? { featureFlags: input.featureFlags } : {}),
          ...(input.enabledToolNamespaces !== undefined
            ? { enabledToolNamespaces: input.enabledToolNamespaces }
            : {}),
          ...(input.systemPrompt !== undefined ? { systemPrompt: input.systemPrompt } : {}),
        },
      });

      if (input.name !== undefined || input.publish) {
        await tx.aiProfile.update({
          where: { id: profileId },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.publish ? { publishedVersionId: updatedVersion.id } : {}),
          },
        });
      }

      return { profileId, version: updatedVersion };
    });
  }

  publishVersion(profileId: string, versionId: string) {
    return this.prisma.client.aiProfile.update({
      where: { id: profileId },
      data: { publishedVersionId: versionId },
    });
  }

  findModelsByIds(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.client.modelCatalog.findMany({
      where: { id: { in: ids }, isActive: true },
      include: { provider: true },
    });
  }
}
