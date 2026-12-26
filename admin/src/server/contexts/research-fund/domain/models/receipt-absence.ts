import {
  invalidResearchFundResult,
  RF_ERROR_CODES,
  type ResearchFundResult,
} from "@/server/contexts/research-fund/domain/types/validation";

export const RECEIPT_ABSENCE_REASON_MAX_LENGTH = 500;

interface ReceiptAbsenceEntry {
  readonly source: "scan" | "manual" | "grant";
  readonly documentId: string | null;
  readonly receiptAbsent: boolean;
  readonly receiptAbsenceReason: string | null;
}

export function normalizeReceiptAbsenceReason(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function validateReceiptAbsenceReason(value: string): ResearchFundResult<string | null> {
  const reason = normalizeReceiptAbsenceReason(value);
  if (reason !== null && reason.length > RECEIPT_ABSENCE_REASON_MAX_LENGTH) {
    return invalidResearchFundResult(
      "receiptAbsenceReason",
      RF_ERROR_CODES.INVALID_RECEIPT_ABSENCE_REASON,
      `徴し難かった事情は${RECEIPT_ABSENCE_REASON_MAX_LENGTH}文字以内で入力してください`,
    );
  }
  return { status: "valid", value: reason };
}

export function canMarkReceiptAbsent(entry: Pick<ReceiptAbsenceEntry, "source">) {
  return entry.source !== "grant";
}

export function canHaveReceiptAbsenceReason(
  entry: Pick<ReceiptAbsenceEntry, "source" | "receiptAbsent">,
) {
  return canMarkReceiptAbsent(entry) && entry.receiptAbsent;
}

export function isReceiptMissing(
  entry: Pick<ReceiptAbsenceEntry, "source" | "documentId" | "receiptAbsent">,
) {
  return canMarkReceiptAbsent(entry) && entry.documentId === null && !entry.receiptAbsent;
}

export function isReceiptAbsenceReasonMissing(entry: ReceiptAbsenceEntry) {
  return canHaveReceiptAbsenceReason(entry) && entry.receiptAbsenceReason === null;
}
