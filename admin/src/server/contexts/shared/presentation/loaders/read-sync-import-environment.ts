import "server-only";

import {
  isSyncImportAllowed,
  type SyncImportEnvironment,
} from "@/server/contexts/shared/domain/services/sync-import-availability";

export function readSyncImportEnvironment(): SyncImportEnvironment {
  return {
    dataSyncImportEnabled: process.env.DATA_SYNC_IMPORT_ENABLED,
    vercelEnv: process.env.VERCEL_ENV,
  };
}

export function isSyncImportAvailable(): boolean {
  return isSyncImportAllowed(readSyncImportEnvironment());
}
