import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Logger } from "@yuva-devlab/logger";
import type {
  UpdateProviderInput,
  UpsertModelInput,
  UpsertProviderInput,
} from "@devlab-ai-studio/validation";
import { isPlatformAdmin, type StudioRequestUser } from "../../common/auth/studio-roles";
import { CryptoService } from "../../common/crypto/crypto.service";
import { ProvidersRepository } from "./providers.repository";

@Injectable()
export class ProvidersService {
  private readonly logger = new Logger(ProvidersService.name);

  constructor(
    private readonly repository: ProvidersRepository,
    private readonly crypto: CryptoService,
  ) {}

  async listProviders(user?: StudioRequestUser) {
    this.logger.info("[listProviders] Fetching configured LLM providers");
    const providers = await this.repository.findAllProviders();
    if (isPlatformAdmin(user)) {
      return providers;
    }
    return providers
      .filter((provider) => provider.isActive)
      .map((provider) => ({ ...provider, keyMask: null }));
  }

  upsertProvider(input: UpsertProviderInput) {
    this.logger.info(`[upsertProvider] Upserting provider "${input.slug}"`);
    return this.repository.upsertProvider({
      slug: input.slug,
      name: input.name,
      baseUrl: input.baseUrl,
      isActive: input.isActive,
      ...(input.apiKey
        ? {
            encryptedApiKey: this.crypto.encryptSecret(input.apiKey),
            keyMask: this.crypto.maskApiKey(input.apiKey),
          }
        : {}),
    });
  }

  async updateProvider(slug: string, input: UpdateProviderInput) {
    const existing = await this.repository.findProviderBySlug(slug);
    if (!existing) throw new NotFoundException(`Provider "${slug}" not found`);

    this.logger.info(`[updateProvider] Updating provider "${slug}"`);
    return this.repository.updateProviderBySlug(slug, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.baseUrl !== undefined ? { baseUrl: input.baseUrl } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.apiKey
        ? {
            encryptedApiKey: this.crypto.encryptSecret(input.apiKey),
            keyMask: this.crypto.maskApiKey(input.apiKey),
          }
        : {}),
    });
  }

  async deleteProvider(slug: string) {
    const existing = await this.repository.findProviderBySlug(slug);
    if (!existing || existing.archivedAt) {
      throw new NotFoundException(`Provider "${slug}" not found`);
    }

    const activeUsage = await this.repository.findActiveProfileUsingProvider(existing.id);
    if (activeUsage) {
      throw new BadRequestException(
        `Cannot delete provider "${slug}" because its models are actively used by profile "${activeUsage.profileName}" (v${activeUsage.version}). Please reassign the profile first.`,
      );
    }

    const hasHistory = await this.repository.hasHistoricalReferencesForProvider(existing.id);
    if (hasHistory) {
      this.logger.info(`[deleteProvider] Archiving provider "${slug}" (historical refs kept)`);
      const archived = await this.repository.archiveProviderBySlug(slug, existing.id);
      return { ...archived, archived: true };
    }

    this.logger.info(`[deleteProvider] Hard-deleting unused provider "${slug}"`);
    const deleted = await this.repository.deleteProviderBySlug(slug);
    return { ...deleted, archived: false };
  }

  listModels() {
    this.logger.info("[listModels] Fetching active model catalog");
    return this.repository.findActiveModels();
  }

  upsertModel(input: UpsertModelInput) {
    this.logger.info(`[upsertModel] Upserting model "${input.modelId}"`);
    return this.repository.upsertModel(input);
  }

  async deleteModel(id: string) {
    const existing = await this.repository.findModelById(id);
    if (!existing || existing.archivedAt) {
      throw new NotFoundException(`Model "${id}" not found`);
    }

    const activeUsage = await this.repository.findActiveProfileUsingModel(id);
    if (activeUsage) {
      throw new BadRequestException(
        `Cannot delete model "${existing.displayName}" because it is actively used by profile "${activeUsage.profileName}" (v${activeUsage.version}). Please reassign the profile first.`,
      );
    }

    const hasHistory = await this.repository.hasHistoricalReferencesForModel(id);
    if (hasHistory) {
      this.logger.info(
        `[deleteModel] Archiving model "${existing.modelId}" (historical refs kept)`,
      );
      const archived = await this.repository.archiveModelById(id);
      return { ...archived, archived: true };
    }

    this.logger.info(`[deleteModel] Hard-deleting unused model "${existing.modelId}"`);
    const deleted = await this.repository.deleteModelById(id);
    return { ...deleted, archived: false };
  }
}
