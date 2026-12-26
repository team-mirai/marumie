import "server-only";
import {
  acceptJournalEntries,
  type JournalTarget,
} from "@/server/contexts/research-fund/application/services/journal-review-targets";
import {
  allExcludedRejection,
  JournalOperation,
} from "@/server/contexts/research-fund/domain/models/journal-operation";
import { JournalReviewError } from "@/server/contexts/research-fund/domain/models/journal-review";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";

export class ApproveJournalEntriesUsecase {
  constructor(private repository: JournalReviewRepository) {}
  async execute(bookId: string, targets: readonly JournalTarget[]) {
    const { accepted, excluded } = await acceptJournalEntries(
      this.repository,
      bookId,
      targets,
      JournalOperation.approve,
      {
        action: "確認済にする",
        cannot: "確認済にできない",
        notDone: "確認済にしませんでした",
      },
    );
    if (accepted.length === 0)
      throw new JournalReviewError(allExcludedRejection(excluded, "確認済にできる"));
    await this.repository.approveMany(bookId, accepted);
    return { approved: accepted.length, skipped: excluded.length };
  }
}
