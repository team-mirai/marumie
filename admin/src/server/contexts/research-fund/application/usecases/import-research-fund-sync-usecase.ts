import "server-only";

import {
  matchesResearchFundSyncConfirmation,
  type ResearchFundSyncImportResult,
} from "@/server/contexts/research-fund/domain/models/research-fund-sync-import";
import type { IResearchFundSyncImportRepository } from "@/server/contexts/research-fund/domain/repositories/research-fund-sync-import-repository.interface";
import { loadResearchFundSyncImportFile } from "@/server/contexts/research-fund/application/services/load-research-fund-sync-import-file";
import { invalidateWebappCache } from "@/server/contexts/shared/application/services/invalidate-webapp-cache";
import { SyncImportValidationError } from "@/server/contexts/shared/domain/models/sync-import-file";
import type { ISyncImportFileStorage } from "@/server/contexts/shared/domain/repositories/sync-import-file-storage.interface";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";
import {
  assertSyncImportAllowed,
  type SyncImportEnvironment,
} from "@/server/contexts/shared/domain/services/sync-import-availability";

interface ImportResearchFundSyncInput {
  storageKey: string;
  confirmation: string;
  environment: SyncImportEnvironment;
}

export class ImportResearchFundSyncUsecase {
  constructor(
    private readonly repository: IResearchFundSyncImportRepository,
    private readonly cacheInvalidator: ICacheInvalidator,
    private readonly fileStorage: ISyncImportFileStorage,
  ) {}

  async execute(input: ImportResearchFundSyncInput): Promise<ResearchFundSyncImportResult> {
    assertSyncImportAllowed(input.environment);

    const file = await loadResearchFundSyncImportFile(
      this.repository,
      this.fileStorage,
      input.storageKey,
    );

    const slugs = file.politicians.map((politician) => politician.profile.slug);
    if (!matchesResearchFundSyncConfirmation(input.confirmation, slugs)) {
      throw new SyncImportValidationError(
        `入力された slug がファイルの議員 slug（${slugs.join(", ")}）と一致しません`,
      );
    }

    const politicians = await this.repository.replaceResearchFundSyncData(file);

    const cacheInvalidationError = await invalidateWebappCache(this.cacheInvalidator);

    try {
      await this.fileStorage.remove(input.storageKey);
    } catch (error) {
      console.error("Research fund sync import file cleanup error:", error);
    }

    return { politicians, cacheInvalidationError };
  }
}
