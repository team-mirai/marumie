import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SupabaseSyncImportFileStorage } from "@/server/contexts/shared/infrastructure/storage/supabase-sync-import-file-storage";

const DEFAULT_BUCKET = "sync-imports";

function syncImportBucket(): string {
  return process.env.DATA_SYNC_IMPORT_BUCKET?.trim() || DEFAULT_BUCKET;
}

export function buildSyncImportFileStorage(): SupabaseSyncImportFileStorage {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("同期用JSONのストレージが未設定です");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return new SupabaseSyncImportFileStorage(client, syncImportBucket());
}
