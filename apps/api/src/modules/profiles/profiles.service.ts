import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Logger } from "@yuva-devlab/logger";
import {
  AppAiPolicySchema,
  resolveEffectivePolicy,
  type AppAiPolicyOverrides,
  type CreateProfileVersionInput,
  type PublishProfileVersionInput,
  type ResolvedModelTarget,
  type ResolvedProfileResponse,
  type UpdateProfileVersionInput,
} from "@devlab-ai-studio/validation";
import { assertTenantAccess, type StudioRequestUser } from "../../common/auth/studio-roles";
import { CryptoService } from "../../common/crypto/crypto.service";
import { ProfilesRepository } from "./profiles.repository";

@Injectable()
export class ProfilesService {
  private readonly logger = new Logger(ProfilesService.name);

  constructor(
    private readonly repository: ProfilesRepository,
    private readonly crypto: CryptoService,
  ) {}

  private async resolveAuthorizedApp(appSlug: string, user?: StudioRequestUser) {
    const app = await this.repository.findAppBySlug(appSlug);
    if (!app) throw new NotFoundException(`Consumer app "${appSlug}" not found`);
    assertTenantAccess(user, app.tenantId, `consumer app "${appSlug}"`);
    return app;
  }

  async listProfiles(appSlug: string, user?: StudioRequestUser) {
    this.logger.info(`[listProfiles] Listing profiles for app "${appSlug}"`);
    const app = await this.resolveAuthorizedApp(appSlug, user);
    return this.repository.findProfilesByAppId(app.id);
  }

  async createProfileVersion(
    appSlug: string,
    input: CreateProfileVersionInput,
    user?: StudioRequestUser,
  ) {
    this.logger.info(`[createProfileVersion] Creating version for "${appSlug}/${input.slug}"`);
    const app = await this.resolveAuthorizedApp(appSlug, user);
    return this.repository.createProfileVersion(app.id, input);
  }

  async updateProfileVersion(
    appSlug: string,
    profileSlug: string,
    versionId: string,
    input: UpdateProfileVersionInput,
    user?: StudioRequestUser,
  ) {
    this.logger.info(
      `[updateProfileVersion] Updating "${appSlug}/${profileSlug}" version ${versionId}`,
    );
    const app = await this.resolveAuthorizedApp(appSlug, user);

    const profile = await this.repository.findProfileWithVersions(app.id, profileSlug);
    if (!profile) {
      throw new NotFoundException(`Profile "${profileSlug}" not found for app "${appSlug}"`);
    }

    const exists = profile.versions.some((v) => v.id === versionId);
    if (!exists) {
      throw new BadRequestException(`Version "${versionId}" does not belong to "${profileSlug}"`);
    }

    if (profile.publishedVersionId === versionId) {
      throw new BadRequestException(
        "Published versions are immutable. Save changes as a new draft version instead.",
      );
    }

    return this.repository.updateProfileVersion(profile.id, versionId, input);
  }

  async publishVersion(
    appSlug: string,
    profileSlug: string,
    input: PublishProfileVersionInput,
    user?: StudioRequestUser,
  ) {
    this.logger.info(
      `[publishVersion] Publishing "${appSlug}/${profileSlug}" -> ${input.versionId}`,
    );
    const app = await this.resolveAuthorizedApp(appSlug, user);

    const profile = await this.repository.findProfileWithVersions(app.id, profileSlug);
    if (!profile) {
      throw new NotFoundException(`Profile "${profileSlug}" not found for app "${appSlug}"`);
    }

    const targetVersion = profile.versions.find((v) => v.id === input.versionId);
    if (!targetVersion) {
      throw new BadRequestException(
        `Version "${input.versionId}" does not belong to "${profileSlug}"`,
      );
    }

    const referencedSlots = [
      targetVersion.primaryModel,
      targetVersion.fastModel,
      targetVersion.qualityModel,
    ].filter((model): model is NonNullable<typeof model> => Boolean(model));

    for (const model of referencedSlots) {
      if (model.archivedAt || !model.isActive || model.provider.archivedAt) {
        throw new BadRequestException(
          `Cannot publish v${targetVersion.version} because model "${model.displayName}" (${model.provider.slug}) has been archived. Create a new version with an active model.`,
        );
      }
    }

    return this.repository.publishVersion(profile.id, input.versionId);
  }

  async getStarterPrompts(
    appSlug: string,
    profileSlug: string,
    user?: StudioRequestUser,
  ): Promise<{ starterPrompts: ResolvedProfileResponse["starterPrompts"] }> {
    const app = await this.resolveAuthorizedApp(appSlug, user);

    const profile = await this.repository.findProfileWithVersions(app.id, profileSlug);
    if (!profile || profile.versions.length === 0) {
      throw new NotFoundException(`Profile "${profileSlug}" not found for app "${appSlug}"`);
    }

    const activeVersion =
      profile.versions.find((v) => v.id === profile.publishedVersionId) ?? profile.versions[0];

    return {
      starterPrompts: (Array.isArray(activeVersion.starterPrompts)
        ? activeVersion.starterPrompts
        : []) as unknown as ResolvedProfileResponse["starterPrompts"],
    };
  }

  async resolveProfile(
    appSlug: string,
    profileSlug: string,
    overrides?: AppAiPolicyOverrides,
    user?: StudioRequestUser,
  ): Promise<ResolvedProfileResponse> {
    this.logger.info(`[resolveProfile] Resolving "${appSlug}/${profileSlug}"`);
    const app = await this.resolveAuthorizedApp(appSlug, user);

    const profile = await this.repository.findProfileWithVersions(app.id, profileSlug);
    if (!profile || profile.versions.length === 0) {
      throw new NotFoundException(`Profile "${profileSlug}" not found for app "${appSlug}"`);
    }

    const activeVersion =
      profile.versions.find((v) => v.id === profile.publishedVersionId) ?? profile.versions[0];

    const basePolicy = AppAiPolicySchema.parse({
      appId: app.slug,
      profileSlug: profile.slug,
      profileVersion: activeVersion.version,
      creativityPreset: activeVersion.creativityPreset,
      temperature: activeVersion.temperature,
      maxTurns: activeVersion.maxTurns,
      maxTokens: activeVersion.maxTokens,
      enabledToolNamespaces: activeVersion.enabledToolNamespaces,
      features: activeVersion.featureFlags,
    });

    const fallbackRecords = await this.repository.findModelsByIds(activeVersion.fallbackModelIds);
    const fallbackById = new Map(fallbackRecords.map((model) => [model.id, model]));
    const orderedFallbacks = activeVersion.fallbackModelIds
      .map((id) => fallbackById.get(id))
      .filter((model): model is NonNullable<typeof model> => Boolean(model));

    const toModelTarget = (model: typeof activeVersion.primaryModel): ResolvedModelTarget => ({
      id: model.id,
      providerId: model.provider.id,
      provider: model.provider.slug,
      modelId: model.modelId,
      baseUrl: model.provider.baseUrl,
      apiKey: this.decryptProviderKey(model.provider.encryptedApiKey),
      inputCostPer1M: Number(model.inputCostPer1M),
      outputCostPer1M: Number(model.outputCostPer1M),
      contextWindow: model.contextWindow,
    });

    const primaryTarget = toModelTarget(activeVersion.primaryModel);
    const fastTarget = activeVersion.fastModel
      ? toModelTarget(activeVersion.fastModel)
      : primaryTarget;
    const qualityTarget = activeVersion.qualityModel
      ? toModelTarget(activeVersion.qualityModel)
      : primaryTarget;

    return {
      appId: app.id,
      profileId: profile.id,
      mcpEndpointUrl: app.mcpEndpointUrl ?? null,
      systemPrompt: activeVersion.systemPrompt,
      responseStyle: (activeVersion.responseStyle ??
        null) as ResolvedProfileResponse["responseStyle"],
      starterPrompts: (Array.isArray(activeVersion.starterPrompts)
        ? activeVersion.starterPrompts
        : []) as unknown as ResolvedProfileResponse["starterPrompts"],
      policy: resolveEffectivePolicy(basePolicy, overrides),
      primaryModel: primaryTarget,
      fastModel: fastTarget,
      qualityModel: qualityTarget,
      fallbackModels: orderedFallbacks.map(toModelTarget),
      fallbackModelIds: activeVersion.fallbackModelIds,
    };
  }

  private decryptProviderKey(encryptedApiKey: string | null): string | undefined {
    if (!encryptedApiKey) return undefined;
    try {
      return this.crypto.decryptSecret(encryptedApiKey);
    } catch (error) {
      this.logger.warn(
        `[decryptProviderKey] Failed to decrypt provider key: ${(error as Error).message}`,
      );
      return undefined;
    }
  }
}
