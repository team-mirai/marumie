"use client";
import { JournalOperationDialog } from "@/client/components/research-fund/journal-review/JournalOperationDialog";
import type { useJournalSubmission } from "@/client/components/research-fund/journal-review/useJournalSubmission";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { awaitsReceiptNumber } from "@/server/contexts/research-fund/domain/models/receipt-number";

export function JournalReceiptNumberDialog({
  submission,
  entries,
  pending,
}: {
  submission: ReturnType<typeof useJournalSubmission>;
  entries: readonly ReviewEntry[];
  pending: boolean;
}) {
  const unnumberedDocumentCount = new Set(
    entries.flatMap((e) => (awaitsReceiptNumber(e) ? [e.documentId] : [])),
  ).size;
  return (
    <JournalOperationDialog
      open={submission.numbering}
      onOpenChange={submission.setNumbering}
      pending={pending}
      title="領収書等番号を振りますか？"
      description={
        <>
          公開中の仕訳が紐づく未採番の書類（
          <span className="font-latin">{unnumberedDocumentCount}</span>
          件）に、仕訳の日付の早い順で番号を振ります。
          すでに振った番号は変わらず、新しい番号は帳簿内の最大の番号の続きから振ります。
          振った番号は後から変更できません。
        </>
      }
      confirmLabel="番号を振る"
      onConfirm={submission.assignReceiptNumbers}
    />
  );
}
