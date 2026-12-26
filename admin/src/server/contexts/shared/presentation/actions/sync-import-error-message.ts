import "server-only";

import {
  SyncImportForbiddenError,
  SyncImportStorageError,
  SyncImportTimeoutError,
  SyncImportValidationError,
} from "@/server/contexts/shared/domain/models/sync-import-file";

export function toSyncImportErrorMessage(error: unknown, context: string): string {
  if (
    error instanceof SyncImportForbiddenError ||
    error instanceof SyncImportValidationError ||
    error instanceof SyncImportStorageError ||
    error instanceof SyncImportTimeoutError
  ) {
    return error.message;
  }

  console.error(`${context}:`, error);
  return "サーバー内部エラーが発生しました";
}
