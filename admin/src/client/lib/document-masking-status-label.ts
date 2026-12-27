import type { DocumentMaskingStatus } from "@/server/contexts/research-fund/domain/models/document-masking";

export const DOCUMENT_MASKING_STATUS_LABELS: Record<DocumentMaskingStatus, string> = {
  pending: "未作成",
  running: "作成中",
  succeeded: "作成済み",
  failed: "失敗",
};
