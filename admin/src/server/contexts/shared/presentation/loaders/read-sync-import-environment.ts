import "server-only";

import {
  type SyncImportEnvironment,
  syncImportUnavailableReason,
} from "@/server/contexts/shared/domain/services/sync-import-availability";

export function readSyncImportEnvironment(): SyncImportEnvironment {
  return {
    dataSyncImportEnabled: process.env.DATA_SYNC_IMPORT_ENABLED,
    vercelEnv: process.env.VERCEL_ENV,
  };
}

export function readSyncImportUnavailableReason(): string | null {
  return syncImportUnavailableReason(readSyncImportEnvironment());
}
