import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SupabaseDocumentStorage } from "@/server/contexts/research-fund/infrastructure/storage/supabase-document-storage";

const DEFAULT_BUCKET = "private-receipts";

function documentBucket(): string {
  return process.env.RESEARCH_FUND_DOCUMENT_BUCKET?.trim() || DEFAULT_BUCKET;
}

export function buildDocumentStorage(): SupabaseDocumentStorage {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("領収書ストレージが未設定です");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return new SupabaseDocumentStorage(client, documentBucket());
}
