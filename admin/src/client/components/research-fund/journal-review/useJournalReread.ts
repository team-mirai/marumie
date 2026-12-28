"use client";
import { useState } from "react";
import type {
  JournalMutation,
  JournalTarget,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { rereadScanDocuments } from "@/server/contexts/research-fund/presentation/actions/reread-scan-documents";

export function useJournalReread({ run }: JournalMutation, target: JournalTarget) {
  const [rereading, setRereading] = useState(false);
  const [instruction, setInstruction] = useState("");

  function reread(entries: readonly ReviewEntry[]) {
    run({
      request: () =>
        rereadScanDocuments(target.politicianId, target.bookId, {
          entryIds: entries.map((e) => e.id),
          instruction,
        }),
      notice: ({ documentCount, excludedCount }) => ({
        message: `${documentCount}件の書類を読み直し待ちに追加しました`,
        remaining: {
          count: excludedCount,
          note: `確認済・公開中の仕訳を含む${excludedCount}件の書類は対象外です`,
        },
        description: "スキャン画面の「処理する」で読み直しが進みます",
      }),
      onSuccess: () => {
        setRereading(false);
        setInstruction("");
      },
      clearsChecked: true,
      nextPath: `/politicians/${target.politicianId}/books/${target.bookId}/scan`,
    });
  }

  return { rereading, setRereading, instruction, setInstruction, reread };
}
