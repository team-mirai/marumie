import type { PublishedExpense } from "@/server/contexts/research-fund/domain/models/published-research-fund";

// why: 領収書を出さずに公開する方針（2026-09-29）になり、表示・配信の部品を残したまま止めている。再開するときは true に戻す
export const RESEARCH_FUND_RECEIPTS_PUBLISHED: boolean = false;

type ReceiptFields = Pick<PublishedExpense, "hasReceipt" | "receiptReady" | "receiptMime">;

export function discloseReceipt<T extends ReceiptFields>(
  expense: T,
  receiptsPublished: boolean,
): T {
  if (receiptsPublished) return expense;
  return { ...expense, hasReceipt: false, receiptReady: false, receiptMime: null };
}

export interface ReceiptDocument {
  maskingStatus: "pending" | "running" | "succeeded" | "failed";
  maskedKey: string | null;
  maskingConfirmedAt: Date | null;
}

export const ReceiptDisclosure = {
  documentSelect: { maskingStatus: true, maskedKey: true, maskingConfirmedAt: true },

  disclosedKeyOf(document: ReceiptDocument | null): string | null {
    if (document === null || document.maskingStatus !== "succeeded") return null;
    if (document.maskingConfirmedAt === null) return null;
    return document.maskedKey;
  },
} as const;
