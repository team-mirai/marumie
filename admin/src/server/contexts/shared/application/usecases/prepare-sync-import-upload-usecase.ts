import "server-only";

import {
  SyncImportValidationError,
  selectStaleSyncImportStorageKeys,
  validateSyncImportFileSize,
} from "@/server/contexts/shared/domain/models/sync-import-file";
import type {
  ISyncImportFileStorage,
  SyncImportUploadTarget,
} from "@/server/contexts/shared/domain/repositories/sync-import-file-storage.interface";
import {
  assertSyncImportAllowed,
  type SyncImportEnvironment,
} from "@/server/contexts/shared/domain/services/sync-import-availability";

interface PrepareSyncImportUploadInput {
  fileSize: number;
  environment: SyncImportEnvironment;
}

// why: Vercel の関数はリクエスト本文が 4.5MB までで、実運用のファイル（数十 MB）は通せない。
// ブラウザから Storage に直接置かせ、確認・取り込みにはキーだけを渡す
export class PrepareSyncImportUploadUsecase {
  constructor(
    private readonly fileStorage: ISyncImportFileStorage,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: PrepareSyncImportUploadInput): Promise<SyncImportUploadTarget> {
    assertSyncImportAllowed(input.environment);

    const sizeError = validateSyncImportFileSize(input.fileSize);
    if (sizeError) throw new SyncImportValidationError(sizeError);

    await this.removeStaleFiles();

    return this.fileStorage.createUploadTarget();
  }

  private async removeStaleFiles(): Promise<void> {
    try {
      const staleKeys = selectStaleSyncImportStorageKeys(await this.fileStorage.list(), this.now());
      await this.fileStorage.removeMany(staleKeys);
    } catch (error) {
      console.error("Sync import stale file cleanup error:", error);
    }
  }
}
