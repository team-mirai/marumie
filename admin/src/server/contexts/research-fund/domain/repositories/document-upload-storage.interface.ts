import type { ResearchFundResult } from "@/server/contexts/research-fund/domain/types/validation";

export interface DocumentUploadTarget {
  uploadKey: string;
  uploadUrl: string;
}

// why: Vercel の関数はリクエスト本文の上限が 4.5MB なので、ブラウザから Storage へ直接送る（#1824）
export interface DocumentUploadStorage {
  createUploadTarget(prefix: string): Promise<DocumentUploadTarget>;
  claimUpload(uploadKey: string): Promise<ResearchFundResult<string>>;
}
