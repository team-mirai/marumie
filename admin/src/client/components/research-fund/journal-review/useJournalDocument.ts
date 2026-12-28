"use client";
import { toast } from "sonner";
import type {
  JournalMutation,
  JournalTarget,
} from "@/client/components/research-fund/journal-review/useJournalMutation";
import {
  documentFileSizeError,
  uploadResearchFundDocuments,
} from "@/client/lib/research-fund-document-upload";
import type { ReviewEntry } from "@/server/contexts/research-fund/domain/models/journal-review";
import { attachJournalDocument } from "@/server/contexts/research-fund/presentation/actions/attach-journal-document";
import { replaceJournalDocument } from "@/server/contexts/research-fund/presentation/actions/replace-journal-document";

export function useJournalDocument({ run }: JournalMutation, target: JournalTarget) {
  function send(
    entry: ReviewEntry,
    file: File,
    action: typeof attachJournalDocument,
    done: string,
  ) {
    const sizeError = documentFileSizeError([file]);
    if (sizeError) {
      toast.error(sizeError);
      return;
    }
    run({
      request: async () => {
        const uploaded = await uploadResearchFundDocuments(target, [file]);
        if (!uploaded.success) return uploaded;
        return action(
          target.politicianId,
          target.bookId,
          entry.id,
          entry.updatedAt,
          uploaded.uploads[0],
        );
      },
      notice: () => ({ message: done }),
    });
  }

  return {
    attach: (entry: ReviewEntry, file: File) =>
      send(entry, file, attachJournalDocument, "領収書を紐づけました"),
    replace: (entry: ReviewEntry, file: File) =>
      send(entry, file, replaceJournalDocument, "書類を差し替えました"),
  };
}
