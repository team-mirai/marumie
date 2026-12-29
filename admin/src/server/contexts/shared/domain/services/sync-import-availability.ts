import { SyncImportForbiddenError } from "@/server/contexts/shared/domain/models/sync-import-file";

export interface SyncImportEnvironment {
  dataSyncImportEnabled: string | undefined;
  vercelEnv: string | undefined;
}

// why: Vercel のカスタム環境（staging）の VERCEL_ENV は "preview" になるので、"production" は本番デプロイだけを指す
export function syncImportUnavailableReason({
  dataSyncImportEnabled,
  vercelEnv,
}: SyncImportEnvironment): string | null {
  if (vercelEnv === "production")
    return "本番環境では取り込めません。取り込みは開発・ステージング環境で行います。";
  if (dataSyncImportEnabled !== "true")
    return "この環境では取り込めません。取り込みは、DATA_SYNC_IMPORT_ENABLED を true にした開発・ステージング環境で行います。";
  return null;
}

export function assertSyncImportAllowed(environment: SyncImportEnvironment): void {
  const reason = syncImportUnavailableReason(environment);
  if (reason !== null) throw new SyncImportForbiddenError(reason);
}
