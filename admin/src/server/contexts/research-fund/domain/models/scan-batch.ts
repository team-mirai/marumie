import { DocumentFormat } from "@/server/contexts/research-fund/domain/models/document-format";
import { documentUploadSizeError } from "@/server/contexts/research-fund/domain/models/document-upload";
import type { DuplicateDocuments } from "@/server/contexts/research-fund/domain/models/duplicate-document";
import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export const SCAN_BATCH_MAX_DOCUMENTS = 30;

export type ScanJobStatus = "queued" | "running" | "succeeded" | "failed";

export interface ScanJobView {
  id: string;
  documentId: string;
  status: ScanJobStatus;
  originalFilename: string;
  mime: string;
  summary: string | null;
  error: string | null;
}

export interface ScanBatchView {
  id: string;
  createdAt: string;
  jobs: ScanJobView[];
}

export interface ScanBatchProgress {
  total: number;
  succeeded: number;
  failed: number;
  percent: number;
}

export interface ScanOverview {
  batches: (ScanBatchView & { progress: ScanBatchProgress })[];
  activePromptVersion: number | null;
  model: string;
  duplicates: DuplicateDocuments;
}

export class ScanBatchError extends Error {}

export function requireActivePrompt<T>(prompt: T | null): T {
  if (!prompt)
    throw new ScanBatchError(
      "読み取りプロンプトが未保存です。「読み取りプロンプト」から保存してください",
    );
  return prompt;
}

export function summarizeScanBatch(jobs: ScanJobView[]): ScanBatchProgress {
  const succeeded = jobs.filter((job) => job.status === "succeeded").length;
  const failed = jobs.filter((job) => job.status === "failed").length;
  return {
    total: jobs.length,
    succeeded,
    failed,
    percent: jobs.length === 0 ? 0 : Math.round(((succeeded + failed) / jobs.length) * 100),
  };
}

export function validateScanBatchCount(count: number): ResearchFundResult<undefined> {
  if (count === 0) {
    return invalidResearchFundResult(
      "documents",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      "書類を1枚以上選んでください",
    );
  }
  if (count > SCAN_BATCH_MAX_DOCUMENTS) {
    return invalidResearchFundResult(
      "documents",
      RF_ERROR_CODES.INVALID_DOCUMENT,
      `1回にアップロードできるのは${SCAN_BATCH_MAX_DOCUMENTS}枚までです`,
    );
  }
  return { status: "valid", value: undefined };
}

export function validateScanUpload(
  documents: { mime: string; size: number }[],
): ResearchFundResult<undefined> {
  const count = validateScanBatchCount(documents.length);
  if (count.status === "invalid") return count;
  const unsupported = documents
    .map((document) => DocumentFormat.unsupportedReason(document.mime, "upload"))
    .find((reason) => reason !== null);
  if (unsupported)
    return invalidResearchFundResult("documents", RF_ERROR_CODES.INVALID_DOCUMENT, unsupported);
  for (const document of documents) {
    const sizeError = documentUploadSizeError(document.size);
    if (sizeError)
      return invalidResearchFundResult("documents", RF_ERROR_CODES.INVALID_DOCUMENT, sizeError);
  }
  return { status: "valid", value: undefined };
}
