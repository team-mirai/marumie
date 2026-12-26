import type { SyncImportStoredFile } from "@/server/contexts/shared/domain/models/sync-import-file";

export interface SyncImportUploadTarget {
  storageKey: string;
  uploadUrl: string;
}

export interface ISyncImportFileStorage {
  createUploadTarget(): Promise<SyncImportUploadTarget>;
  readText(storageKey: string): Promise<string>;
  remove(storageKey: string): Promise<void>;
  list(): Promise<SyncImportStoredFile[]>;
  removeMany(storageKeys: readonly string[]): Promise<void>;
}
