import "server-only";

import {
  type OrganizationSyncImportResult,
  SyncImportOrganizationNotFoundError,
} from "@/server/contexts/data-import/domain/models/organization-sync-import";
import { SyncImportValidationError } from "@/server/contexts/shared/domain/models/sync-import-file";
import type { IOrganizationSyncImportRepository } from "@/server/contexts/data-import/domain/repositories/organization-sync-import-repository.interface";
import type { ISyncImportFileStorage } from "@/server/contexts/shared/domain/repositories/sync-import-file-storage.interface";
import { parseOrganizationSyncImportFile } from "@/server/contexts/data-import/domain/services/organization-sync-import-parser";
import {
  assertSyncImportAllowed,
  type SyncImportEnvironment,
} from "@/server/contexts/shared/domain/services/sync-import-availability";
import { readSyncImportFileText } from "@/server/contexts/shared/application/services/read-sync-import-file-text";
import type { ICacheInvalidator } from "@/server/contexts/shared/domain/services/cache-invalidator.interface";

interface ImportOrganizationSyncInput {
  storageKey: string;
  confirmationSlug: string;
  environment: SyncImportEnvironment;
}

export class ImportOrganizationSyncUsecase {
  constructor(
    private readonly repository: IOrganizationSyncImportRepository,
    private readonly cacheInvalidator: ICacheInvalidator,
    private readonly fileStorage: ISyncImportFileStorage,
  ) {}

  async execute(input: ImportOrganizationSyncInput): Promise<OrganizationSyncImportResult> {
    assertSyncImportAllowed(input.environment);

    const file = parseOrganizationSyncImportFile(
      await readSyncImportFileText(this.fileStorage, input.storageKey),
    );

    if (input.confirmationSlug.trim() !== file.meta.organizationSlug) {
      throw new SyncImportValidationError(
        `入力された slug がファイルの政治団体 slug "${file.meta.organizationSlug}" と一致しません`,
      );
    }

    const organization = await this.repository.findOrganizationBySlug(file.meta.organizationSlug);
    if (!organization) {
      throw new SyncImportOrganizationNotFoundError(
        `ファイルの政治団体 slug "${file.meta.organizationSlug}" に一致する政治団体がこの環境にありません`,
      );
    }

    const result = await this.repository.replaceOrganizationSyncData({
      politicalOrganizationId: organization.id,
      file,
    });

    let cacheInvalidationError: string | null = null;
    try {
      await this.cacheInvalidator.invalidateWebappCache();
    } catch (error) {
      cacheInvalidationError = error instanceof Error ? error.message : String(error);
    }

    try {
      await this.fileStorage.remove(input.storageKey);
    } catch (error) {
      console.error("Sync import file cleanup error:", error);
    }

    return {
      organizationSlug: file.meta.organizationSlug,
      ...result,
      cacheInvalidationError,
    };
  }
}
