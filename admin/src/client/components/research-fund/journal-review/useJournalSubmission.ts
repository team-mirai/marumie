"use client";
import { useState } from "react";
import type { JournalMutation } from "@/client/components/research-fund/journal-review/useJournalMutation";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import type { LegalCategoryOverrideInput } from "@/server/contexts/research-fund/domain/models/legal-category-override";

export function useJournalSubmission({ mutate, run }: JournalMutation) {
  const [numbering, setNumbering] = useState(false);

  function assignReceiptNumbers() {
    run({
      request: () => mutate({ type: "assign-receipt-numbers" }),
      notice: ({ receiptNumbers: { assigned } = { assigned: 0 } }) => ({
        message:
          assigned > 0
            ? `${assigned}件の書類に領収書等番号を振りました`
            : "番号を振る書類はありませんでした",
      }),
      onSuccess: () => setNumbering(false),
    });
  }

  function setReceiptAbsent(entry: ReviewEntry, receiptAbsent: boolean) {
    run({
      request: () =>
        mutate({
          type: "set-receipt-absent",
          id: entry.id,
          updatedAt: entry.updatedAt,
          receiptAbsent,
        }),
      notice: () => ({ message: receiptAbsent ? "徴難にしました" : "徴難を外しました" }),
    });
  }

  function saveReceiptAbsenceReason(entry: ReviewEntry, reason: string) {
    run({
      request: () =>
        mutate({
          type: "set-receipt-absence-reason",
          id: entry.id,
          updatedAt: entry.updatedAt,
          reason,
        }),
      notice: ({ receiptAbsence }) => ({
        message:
          receiptAbsence?.receiptAbsenceReason == null
            ? "徴し難かった事情を削除しました"
            : "徴し難かった事情を保存しました",
      }),
    });
  }

  function setLegalCategoryOverride(
    entry: ReviewEntry,
    override: LegalCategoryOverrideInput | null,
  ) {
    run({
      request: () =>
        mutate({
          type: "set-legal-category-override",
          id: entry.id,
          updatedAt: entry.updatedAt,
          override,
        }),
      notice: () => ({
        message:
          override === null ? "法定区分の上書きを外しました" : "法定区分の上書きを保存しました",
      }),
    });
  }

  return {
    numbering,
    setNumbering,
    assignReceiptNumbers,
    setReceiptAbsent,
    saveReceiptAbsenceReason,
    setLegalCategoryOverride,
  };
}
