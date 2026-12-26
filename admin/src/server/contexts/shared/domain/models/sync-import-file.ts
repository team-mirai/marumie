export class SyncImportValidationError extends Error {}

export class SyncImportForbiddenError extends Error {}

export class SyncImportTimeoutError extends Error {}

export class SyncImportStorageError extends Error {}

// why: ファイルは Storage に直接置くので、上限は supabase/config.toml の sync-imports バケットの上限に揃える。
// 取り込み時は Vercel の関数のメモリ（2GB）にファイル全体を読み込むので、それに収まる大きさに留める
export const SYNC_IMPORT_MAX_FILE_BYTES = 200 * 1024 * 1024;

export const SYNC_IMPORT_MAX_FILE_SIZE_LABEL = "200MB";

export function validateSyncImportFileSize(fileSize: number): string | null {
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return "ファイルが空です";
  }
  if (fileSize > SYNC_IMPORT_MAX_FILE_BYTES) {
    const megabytes = (fileSize / 1024 / 1024).toFixed(1);
    return `ファイルが大きすぎます（${megabytes}MB）。取り込めるのは ${SYNC_IMPORT_MAX_FILE_SIZE_LABEL} までです`;
  }
  return null;
}

const SYNC_IMPORT_STORAGE_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/;

export function isSyncImportStorageKey(value: string): boolean {
  return SYNC_IMPORT_STORAGE_KEY_PATTERN.test(value);
}

const SYNC_IMPORT_STALE_FILE_AGE_MS = 24 * 60 * 60 * 1000;

export interface SyncImportStoredFile {
  storageKey: string;
  createdAt: Date;
}

export function selectStaleSyncImportStorageKeys(
  files: readonly SyncImportStoredFile[],
  now: Date,
): string[] {
  const cutoff = now.getTime() - SYNC_IMPORT_STALE_FILE_AGE_MS;
  return files
    .filter((file) => isSyncImportStorageKey(file.storageKey))
    .filter((file) => file.createdAt.getTime() <= cutoff)
    .map((file) => file.storageKey);
}
