import { SyncImportForbiddenError } from "@/server/contexts/shared/domain/models/sync-import-file";

export const SYNC_IMPORT_UNAVAILABLE_REASON =
  "この環境では同期用データの取り込みは利用できません（DATA_SYNC_IMPORT_ENABLED が true の非本番環境でのみ利用できます）";

export interface SyncImportEnvironment {
  dataSyncImportEnabled: string | undefined;
  vercelEnv: string | undefined;
}

// why: Vercel のカスタム環境（staging）の VERCEL_ENV は "preview" になるので、"production" は本番デプロイだけを指す
export function isSyncImportAllowed({
  dataSyncImportEnabled,
  vercelEnv,
}: SyncImportEnvironment): boolean {
  if (vercelEnv === "production") return false;
  return dataSyncImportEnabled === "true";
}

export function assertSyncImportAllowed(environment: SyncImportEnvironment): void {
  if (isSyncImportAllowed(environment)) return;

  throw new SyncImportForbiddenError(SYNC_IMPORT_UNAVAILABLE_REASON);
}
