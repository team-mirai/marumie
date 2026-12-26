import "server-only";
import {
  acceptJournalEntries,
  type JournalTarget,
} from "@/server/contexts/research-fund/application/services/journal-review-targets";
import { JournalOperation } from "@/server/contexts/research-fund/domain/models/journal-operation";
import type { JournalReviewRepository } from "@/server/contexts/research-fund/domain/repositories/journal-review-repository.interface";

export class RevertJournalEntriesToDraftUsecase {
  constructor(private repository: JournalReviewRepository) {}
  async execute(bookId: string, targets: readonly JournalTarget[]) {
    const { accepted: reverting } = await acceptJournalEntries(
      this.repository,
      bookId,
      targets,
      JournalOperation.revertToDraft,
      {
        action: "下書きに戻す",
        cannot: "下書きに戻せない",
        notDone: "下書きに戻しませんでした",
      },
    );
    await this.repository.revertManyToDraft(bookId, reverting);
    return { reverted: reverting.length };
  }
}
