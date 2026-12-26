import "server-only";

import {
  isSyncImportStorageKey,
  SyncImportValidationError,
} from "@/server/contexts/shared/domain/models/sync-import-file";
import type { ISyncImportFileStorage } from "@/server/contexts/shared/domain/repositories/sync-import-file-storage.interface";

export async function readSyncImportFileText(
  fileStorage: ISyncImportFileStorage,
  storageKey: string,
): Promise<string> {
  if (!isSyncImportStorageKey(storageKey)) {
    throw new SyncImportValidationError("アップロードしたファイルの指定が不正です");
  }
  return fileStorage.readText(storageKey);
}
